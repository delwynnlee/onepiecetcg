import { power, counterValue, blocker, restedDon } from './engine.mjs';

// Both levels choose from the same legal moves as the human. Ties use move order
// so that a seed and the human's choices are enough to replay a match.
function best(moves, score) {
  let pick, high = -Infinity;
  for (const move of moves) {
    const value = score(move);
    if (value > high) { pick = move; high = value; }
  }
  return pick;
}

const value = c => c.pow / 1000 + (blocker(c) ? 2 : 0);
const protectedKaido = (p, u) => u.id === 'ST09-004' && u.don && p.life.length <= 2;

// Count each card just once, even if Shockwave has several possible targets.
// Use Repel first because it refreshes a DON!! after payment.
function defense(moves, hand, ready, need, targetValue) {
  const options = new Map();
  for (const m of moves) {
    const prev = options.get(m.hand);
    if (!prev || targetValue(m) > targetValue(prev)) options.set(m.hand, m);
  }
  const boost = m => counterValue(hand[m.hand]);
  const counters = [...options.values()];
  // If one card suffices, conserve stronger Counters.
  const single = best(counters.filter(m => boost(m) >= need), m => targetValue(m) - boost(m) / 1000);
  if (single) return [single];
  const ranked = m => hand[m.hand].id === 'ST02-016' ? 10 : boost(m) / 1000 + targetValue(m);
  counters.sort((a, b) => ranked(b) - ranked(a));
  const plan = [];
  for (const m of counters) {
    const c = hand[m.hand];
    if (c.k === 'E') {
      if (c.cost > ready) continue;
      ready -= c.cost - (c.id === 'ST02-016' ? 1 : 0);
    }
    plan.push(m);
    need -= boost(m);
    if (need <= 0) return plan;
  }
  return []; // Cannot save this target. Keep the cards.
}

export function choose(g, cards, moves, hard) {
  if (moves.length === 1) return moves[0];
  const side = g.actor, me = g.players[side], foe = g.players[1 - side];
  const hand = me.hand.map(id => cards[id]);
  const own = i => cards[me.units[i].id], enemy = i => cards[foe.units[i].id];
  const mine = i => power(g, cards, side, i), theirs = i => power(g, cards, 1 - side, i);
  const of = type => moves.filter(m => m.type === type);
  const removal = m => m.to == null || m.side === side ? 0 : value(enemy(m.to));

  if (g.phase === 'mulligan') {
    const early = hand.some(c => c.k === 'C' && c.cost <= 3);
    return of(early ? 'keep' : 'mulligan')[0];
  }
  if (g.phase === 'replace') return best(moves, m => -value(own(m.from)));
  if (g.phase === 'trigger') {
    const trigger = best(of('trigger'), m => {
      if (g.trigger === 'ST01-014') return hard && me.ready ? -Infinity : Number(m.to === 0);
      if ((g.trigger === 'ST06-014' && !m.to) || (g.trigger === 'ST04-015' && me.don === 10)) return -Infinity;
      if (m.side === side) return -Infinity;
      return removal(m);
    });
    return trigger || of('take')[0];
  }

  if (g.battle) {
    const { from, to } = g.battle;
    const need = theirs(from) - mine(to) + 1000;
    const pass = of('pass')[0];
    if (need <= 0 || protectedKaido(me, me.units[to])) return pass;
    const lethal = !to && !me.life.length;
    if (g.phase === 'block') {
      const block = best(of('block'), m => (mine(m.from) > theirs(from) ? 20 : 0) - value(own(m.from)));
      if (!block) return pass;
      const survives = mine(block.from) > theirs(from);
      const trade = to ? value(own(to)) > value(own(block.from)) : me.life.length <= 2 || need >= 5000;
      return lethal || survives || trade ? block : pass;
    }
    const plan = defense(of('counter'), hand, me.ready, need, removal);
    const protect = to ? value(own(to)) >= 4 : me.life.length < 3 || hard && hand.length > 4;
    const budget = hard && me.life.length <= 1 && !to ? 2 : 1;
    return plan.length && (lethal || protect && plan.length <= budget) ? plan[0] : pass;
  }

  const end = of('end')[0], attacks = of('attack');
  const swings = [...new Set(attacks.map(m => m.from))];
  const threats = swings.filter(i => mine(i) >= theirs(0) || (mine(i) >= 4000 && me.ready));
  const finish = hard && threats.length > foe.life.length;
  const defend = hard && !finish && me.life.length <= 3;
  const spare = defend ? hand.find(c => c.fx?.startsWith('[Counter]') && c.cost <= me.ready)?.cost || 0 : 0;
  const ready = me.ready - spare;
  // One DON!! can turn a near miss into another attack on the Leader.
  const short = swings.filter(i => !blocker(own(i)) && mine(i) === theirs(0) - 1000).length;
  const attackReserve = hard ? Math.min(short, ready) : 0;
  const leader = own(0).id;
  const leaders = of('leader');
  const blocked = foe.units.some((u, i) => !u.rested && blocker(enemy(i)));
  const double = hard && !me.used && leader === 'ST02-001' && swings.includes(0) &&
    ready >= 3 && hand.length && foe.life.length <= 2;
  const stage = of('stage');
  if (stage.length && stage[0].to == null) return stage[0];
  const attachments = of('attach');
  if (hard && ready && leader === 'ST09-001' && !me.units[0].don && me.life.length <= 2)
    return attachments.find(m => m.to === 0);
  if (g.turn > 2 && !double) {
    const sanji = attachments.find(m => {
      const u = me.units[m.to];
      return u.id === 'ST01-004' && u.played === g.turn && u.don < 2 && u.don + ready >= 2;
    });
    if (sanji) return sanji;
  }
  if (leader === 'ST02-001' && leaders.length && (!hard || finish || me.hand.length > 1 || foe.life.length <= 1))
    return best(leaders, m => -(hand[m.hand].ctr || 0) - hand[m.hand].cost);

  // Build a board first. Hard reserves a Counter Event in danger and favors
  // immediate attackers or removal over developing when the game can end.
  const play = best(of('play'), m => {
    const c = hand[m.hand];
    if (m.side === side || (c.cost > ready - attackReserve && !blocker(c) && c.k !== 'E')) return -Infinity;
    if (finish || double) {
      if (m.to != null && blocker(enemy(m.to))) return 20;
      if (double || !(c.fx?.startsWith('[Rush]') || c.id === 'ST01-004' && ready >= 4)) return -Infinity;
    }
    if (c.k === 'S') return me.stage || me.don >= 8 && c.id === 'ST04-017' ? -Infinity : 5;
    if (c.k === 'E') {
      if (c.id === 'ST04-014') return me.don < 9 ? 3 : -Infinity;
      return removal(m) ? 3 + removal(m) : -Infinity;
    }
    if (me.units.length === 6 && !me.units.slice(1).some(u => value(cards[u.id]) < value(c))) return -Infinity;
    return value(c) + removal(m) + (defend && blocker(c) ? 5 : 0);
  });
  if (play) return play;
  if (leader === 'ST03-001' && leaders.length && (me.don >= 8 || finish)) {
    const bounce = best(leaders, m => removal(m) || -Infinity);
    if (bounce && (removal(bounce) >= 5 || blocker(enemy(bounce.to)))) return bounce;
  }
  if (leader === 'ST04-001' && leaders.length &&
      ((me.don === 10 && restedDon(me) >= 5) || foe.life.length === 1)) return leaders[0];

  // Spread DON!! to enable more attacks and keep a Blocker active.
  const free = [...stage, ...(leader === 'ST01-001' ? leaders : [])];
  const attack = best(attacks, m => {
    const { from, to } = m;
    if (to && protectedKaido(foe, foe.units[to])) return -Infinity;
    if (hard && !finish && blocker(own(from)) && own(from).id !== 'ST02-013') return -Infinity;
    const gap = (mine(from) - theirs(to)) / 1000;
    if (gap + ready + free.filter(b => b.to === from).length < 0) return -Infinity;
    const target = !to ? (finish ? 20 : 7) : hard ? value(enemy(to)) : 0;
    const rush = blocked && own(from).id === 'ST01-012' ? 4 : 0;
    const black = leader === 'ST08-001' && !from ? -1 : 0;
    return target + Math.min(2, gap) + rush + black + (double && !from ? 20 : 0);
  });
  if (!attack) return end;
  const { from, to } = attack;
  const boost = free.find(m => m.to === from);
  if (boost) return boost;
  const attach = attachments.find(m => m.to === from);
  const remaining = ready - (double ? 3 : 0) - (mine(from) >= theirs(to) ? attackReserve : 0);
  if (attach && remaining > 0 && (swings.length === 1 || double || mine(from) < theirs(to) + 2000)) return attach;
  return mine(from) >= theirs(to) ? attack : end;
}
