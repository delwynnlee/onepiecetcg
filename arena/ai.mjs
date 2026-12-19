import { onAttack, drawOnPlay, searchOnPlay } from './abilities.mjs';
import { power, counterValue, blocker, restedDon, fieldCost, attackOptions, drawsOnAttack, doubleAttack } from './engine.mjs';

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

// Scores are utilities for one turn. Keep decision-making deterministic so an
// alternate line starts against the same opponent, including the same tactics.
const balanced = { pressure: 7, control: 1, guard: 1, economy: 1, boost: 1 };
const styles = {
  raider:   { ...balanced, pressure: 12, control: .55, guard: .45, boost: 1.2 },
  admiral:  { ...balanced, pressure: 5, control: 1.9 },
  merchant: { ...balanced, economy: 2.4, boost: .7 },
  fortress: { ...balanced, pressure: 5, guard: 2.3, control: 1.25 },
  duelist:  { ...balanced, pressure: 9, boost: 2.2, guard: .9 },
};

function strategy(rival, me, foe) {
  if (rival !== 'emperor') return Object.hasOwn(styles, rival) ? styles[rival] : balanced;
  // Adapt to the public board. Neither the opponent's cards nor any hidden
  // deck or Life values are used to estimate what their next turn looks like.
  if (!foe.life.length || foe.life.length === 1 && foe.hand.length < 3) return styles.duelist;
  if (me.life.length < 2 && foe.units.length > me.units.length) return styles.fortress;
  if (foe.units.length >= me.units.length + 2) return styles.admiral;
  if (me.hand.length + 1 < foe.hand.length) return styles.merchant;
  return me.units.length > foe.units.length ? styles.raider : balanced;
}

// Solve the turn's shared DON!! budget. A group contains mutually exclusive
// ways of using one attacker, hand card or Leader ability. Each may be omitted.
// Only the highest priority step of a winning plan is executed. The next
// decision re-plans around actual blocks, draws, attack effects and removals.
function allocate(ready, groups, end) {
  const plans = Array(ready + 1).fill({ score: 0, priority: -1, move: end });
  for (const group of groups) {
    for (let n = ready; n >= 0; n--) {
      let chosen = plans[n];
      for (const option of group) {
        if (option.cost > n) continue;
        const rest = plans[n - option.cost];
        const score = rest.score + option.score;
        if (score <= chosen.score) continue;
        const { priority, move } = option.priority > rest.priority ? option : rest;
        chosen = { score, priority, move };
      }
      plans[n] = chosen;
    }
  }
  return plans[ready].move;
}

export function choose(g, cards, moves, hard, rival) {
  if (moves.length <= 1) return moves[0];
  const side = g.actor, me = g.players[side], foe = g.players[1 - side];
  const hand = me.hand.map(id => cards[id]);
  const own = i => cards[me.units[i].id], enemy = i => cards[foe.units[i].id];
  const mine = i => power(g, cards, side, i), theirs = i => power(g, cards, 1 - side, i);
  const of = type => moves.filter(m => m.type === type);
  const removal = m => m.to == null || m.side === side ? 0 : value(enemy(m.to));
  const style = strategy(rival, me, foe);
  if (rival === 'emperor') hard = true;

  if (g.phase === 'mulligan') {
    const early = hand.some(c => c.k === 'C' && c.cost <= 3);
    return of(early ? 'keep' : 'mulligan')[0];
  }
  if (g.phase === 'replace') return best(moves, m => -value(own(m.from)));
  if (g.phase === 'search') {
    // The engine exposes only this actor's current look at the top cards.
    return best(of('search'), m => {
      const c = cards[g.search.look[m.pick]];
      const playable = c.cost <= me.ready ? 2 : 0;
      const protect = (me.life.length <= 2 ? 2 : 1) * style.guard;
      if (counterValue(c)) return playable + counterValue(c) / 1000 * protect + (c.pow || 0) / 2000;
      return playable + (c.pow || 0) / 1000 + (blocker(c) ? 2 * protect : 0);
    }) || of('pass')[0];
  }
  if (g.phase === 'trigger') {
    const trigger = best(of('trigger'), m => {
      if (g.trigger === 'ST01-014') return hard && me.ready ? -Infinity : Number(m.to === 0);
      if ((g.trigger === 'ST06-014' && !m.to) || (g.trigger === 'ST04-015' && me.don === 10)) return -Infinity;
      if (m.side === side) return -Infinity;
      return removal(m);
    });
    return trigger || of('take')[0];
  }
  if (g.phase === 'onAttack') {
    const { from, to } = g.battle;
    const id = own(from).id;
    const effect = best(of('effect'), m => {
      if (m.kind === 'draw') return me.deck.length > 2 && (me.hand.length < 4 || style.economy > 1) ? 6 : -Infinity;
      if (id === 'OP07-079' && me.deck.length <= 2) return -Infinity;
      if (id === 'ST21-012' || m.kind === 'give' || m.kind === 'boost') {
        // First secure the current hit. If it's already landing, try to
        // convert another attacker from a miss to a tie before adding excess.
        const amount = m.count || 1;
        if (m.to === from) return amount + (mine(from) < theirs(to) ? 12 : 2);
        if (me.units[m.to].rested || me.units[m.to].played === g.turn) return -Infinity;
        const gap = theirs(0) - mine(m.to);
        return amount + (gap > 0 && gap <= amount * 1000 ? 8 : 0);
      }
      if (m.side === side) return -Infinity;
      const target = foe.units[m.to];
      const cost = fieldCost(cards, target);
      if (id === 'ST06-005' || id === 'OP02-105' || m.kind === 'lowerCost') {
        const amount = onAttack[id]?.amount ?? (id === 'ST06-005' ? 4 : 3);
        const inRange = cost > 2 && cost <= amount + 2 && hand.some(c =>
          (c.id === 'ST08-015' || c.id === 'EB01-049') && c.cost <= me.ready);
        const garp = cost > 0 && cost <= amount && me.units.some(u => u.id === 'OP02-115' && !u.rested);
        if (id === 'OP07-079' && !inRange && !garp) return -Infinity;
        return removal(m) + (inRange || garp ? 10 : 0);
      }
      if (m.to === to && mine(from) >= theirs(to)) return -Infinity;
      return removal(m) + (blocker(enemy(m.to)) && !target.rested ? 10 : 0);
    });
    return effect || of('pass')[0];
  }

  if (g.battle) {
    const { from, to } = g.battle;
    const need = theirs(from) - mine(to) + 1000;
    const pass = of('pass')[0];
    if (need <= 0 || protectedKaido(me, me.units[to])) return pass;
    const lethal = !to && !me.life.length;
    const heavy = !to && doubleAttack(foe.units[from]) && me.life.length >= 2;
    if (g.phase === 'block') {
      const block = best(of('block'), m => (mine(m.from) > theirs(from) ? 20 : 0) - value(own(m.from)));
      if (!block) return pass;
      const survives = mine(block.from) > theirs(from);
      // Don't sacrifice the only blocker on a cheap hit if a larger attack
      // is still waiting and a Counter can stop this one instead.
      if (hard && lethal && !survives && of('block').length === 1 &&
          hand.some(c => counterValue(c) >= need && (c.k === 'C' || c.cost <= me.ready)) &&
          foe.units.some((u,i) => !u.rested && u.played !== g.turn && theirs(i) > theirs(from))) return pass;
      const trade = to ? value(own(to)) > value(own(block.from)) : me.life.length <= 1 + style.guard || need >= 5000;
      return lethal || survives || trade || heavy ? block : pass;
    }
    const plan = defense(of('counter'), hand, me.ready, need, removal);
    const protect = to ? !blocker(own(to)) && value(own(to)) >= 4 : me.life.length <= 1 + style.guard || hard && hand.length > 4;
    const budget = hard && me.life.length <= style.guard && !to ? 2 : 1;
    return plan.length && (lethal || (protect || heavy) && plan.length <= budget) ? plan[0] : pass;
  }

  const end = of('end')[0], attacks = of('attack');
  const swings = new Set(attacks.map(m => m.from));
  const leader = own(0).id, leaders = of('leader');
  const blocks = g.noBlocks ? 0 : foe.units.filter((u, i) => !u.rested && blocker(enemy(i))).length;
  const attach = of('attach');
  const stage = of('stage');
  const canFight = g.turn > 2;
  const ready = me.ready;
  const target = theirs(0);
  // Count only hits we could actually fund in the same turn.
  const costs = [...swings].map(i => Math.max(0, Math.ceil((target - mine(i)) / 1000))).sort((a,b) => a-b);
  let budget = ready, threats = 0;
  for (const cost of costs) {
    if (cost > budget) break;
    threats++;
    budget -= cost;
  }
  if (leader === 'ST02-001' && swings.has(0) && !me.used && hand.length && budget >= 3) threats++;
  const finish = hard && threats > foe.life.length + blocks;
  const danger = hard && !finish && me.life.length <= 2 + style.guard;
  const doubleReady = canFight && (foe.life.length <= 2 || me.units.length >= 4 && hand.length >= 5);
  const handValue = c => counterValue(c) / 500 + (c.cost || 0) / 2;
  const lowest = best(leaders, m => -handValue(hand[m.hand] || {}));

  if (stage.length && stage[0].to == null) return stage[0];
  if (leaders.length) {
    switch (leader) {
      case 'ST02-001': if (doubleReady) return lowest; break;
      case 'ST03-001': {
        const bounce = best(leaders, m => removal(m) || -Infinity);
        if (bounce && (finish && blocker(enemy(bounce.to)) || me.don === 10 &&
            restedDon(me) >= 4 && fieldCost(cards, foe.units[bounce.to]) >= 4)) return bounce;
        break;
      }
      case 'ST04-001':
        if (foe.life.length === 1 && swings.size > blocks || me.don === 10 && restedDon(me) >= 6) return leaders[0];
        break;
      case 'OP01-031': if (restedDon(me) >= 2) return lowest; break;
      case 'OP08-021': return best(leaders, m => removal(m));
      case 'OP05-041': if (me.deck.length > 1 && handValue(hand[lowest.hand]) < 3) return lowest; break;
      case 'ST10-002': if (me.don < 10) return leaders[0]; break;
    }
  }
  if (ready && !me.units[0].don) {
    const crew = swings.size > Number(swings.has(0));
    const enable = (leader === 'ST21-001' && crew && !me.used && restedDon(me)) ||
      (leader === 'OP01-001' && crew) ||
      (leader === 'OP13-004' && me.units.slice(1).some(u => fieldCost(cards, u) >= 8)) ||
      (leader === 'ST09-001' && danger && me.life.length <= 2) ||
      (leader === 'P-047' && swings.has(0) && hand.length <= 3 && me.deck.length > 1);
    if (enable) return attach.find(m => m.to === 0);
  }

  // Take a free boost before buying the same power with an active DON!!.
  const gifts = ['ST01-001','ST21-001','OP06-022'].includes(leader) ? leaders : [];
  const free = best([...stage, ...gifts], m => {
    const u = me.units[m.to];
    if (blocks && u.id === 'ST01-012' && u.don < 2 && swings.has(m.to) && m.type === 'leader') return 15;
    if (u.id === 'ST01-004' && u.played === g.turn && u.don < 2 && canFight) return 12;
    if (!swings.has(m.to)) return -Infinity;
    const gap = (target - mine(m.to)) / 1000;
    return (gap > 0 && gap <= (m.count || 1) ? 8 : gap >= 0 ? 3 : 1) + (m.count || 1);
  });
  if (free && !(free.type === 'leader' && free.to === 0 && blocks && ready >= 5 && hand.some(c => c.id === 'ST01-012'))) return free;
  if (canFight) {
    const rush = attach.find(m => {
      const u = me.units[m.to];
      return u.id === 'ST01-004' && u.played === g.turn && u.don < 2 && u.don + ready >= 2;
    });
    if (rush) return rush;
  }

  const groups = new Map();
  function option(key, move, cost, score, priority) {
    if (!move || cost > ready || score <= 0) return;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ move, cost, score, priority });
  }

  // Choose cards, potential attacks and a defensive reserve together. A
  // targeted card's different targets all compete for the same hand slot.
  const hasPistol = hand.some(c => (c.id === 'ST08-015' || c.id === 'EB01-049') && c.cost <= ready);
  const weakest = me.units.length === 6 ? Math.min(...me.units.slice(1).map(u => value(cards[u.id]))) : 0;
  if (danger && leader !== 'OP04-019') {
    for (const c of hand) if (c.k === 'E' && counterValue(c))
      option('reserve', end, c.cost, counterValue(c) / 1000 * style.guard, 0);
  }
  for (const m of of('play')) {
    if (m.side === side && !['draw', 'boost'].includes(m.kind)) continue;
    const c = hand[m.hand], key = 'hand' + m.hand;
    const hit = m.kind === 'boost' ? Number(swings.has(m.to)) * 2 : removal(m) * style.control;
    const opening = m.side !== side && m.to != null && blocker(enemy(m.to)) && !foe.units[m.to].rested;
    if (c.k === 'S') {
      if (!me.stage && !(c.id === 'ST04-017' && me.don >= 8)) option(key, m, c.cost, (c.id === 'ST04-017' ? 8 : 5) * style.economy, 8);
    } else if (c.k === 'E') {
      if (c.id === 'ST04-014') {
        if (me.deck.length > 1 && me.don < 10) option(key, m, c.cost - 1, 6 * style.economy, 9);
      } else if (hit) option(key, m, c.cost, hit + (opening ? 6 : 1), 8);
    } else {
      const immediate = canFight && c.fx?.startsWith('[Rush]');
      const guard = blocker(c) ? (danger ? 4 : 0) * style.guard : 0;
      if (drawOnPlay[c.id] >= me.deck.length || m.kind === 'draw' && me.deck.length <= 1 ||
          searchOnPlay[c.id] && me.deck.length <= 3) continue;
      const draw = searchOnPlay[c.id] || /draw [12] card/.test(c.fx) ? 3 * style.economy : 0;
      const engine = c.fx?.includes('[When Attacking]') ? 2.5 : 0;
      const score = value(c) - weakest + hit + guard + draw + engine +
        (opening ? 5 : 0) + (c.pow >= 5000 ? 3 : -1) + (m.kind === 'draw' && me.deck.length > 1 ? 1 : 0);
      if (weakest && value(c) <= weakest && !immediate && !hit) continue;
      if (!finish || immediate || opening || hit) {
        const kitchen = leader === 'OP02-026' && !me.used && !c.fx && !c.tr && me.units.length < 4;
        option(key, m, kitchen ? Math.max(0, c.cost - 2) : c.cost, score + (immediate ? style.pressure : 0),
          immediate || opening || kitchen ? 8 : 3);
      }
      if (canFight && c.id === 'ST01-004') {
        const extra = leader === 'ST01-001' && !me.used ? 1 : 2;
        option(key, m, c.cost + extra, score + style.pressure, 8);
      }
    }
  }

  // Estimate counter pressure from public resources only. Each attack can be
  // skipped, taken now, or strengthened to several relevant breakpoints.
  const response = !foe.hand.length ? 0 : Math.min(4, Math.ceil(foe.hand.length / 2) + Number(foe.ready > 0));
  for (const i of swings) {
    const u = me.units[i], card = own(i), give = attach.find(m => m.to === i);
    const channel = attacks.filter(m => m.from === i);
    const draw = drawsOnAttack(g, i);
    if (draw && me.deck.length <= 1) continue;
    const dividend = draw ? 4 * style.economy : u.id === 'OP04-011' ? 1 :
      u.id === 'OP05-067' && me.life.length <= 3 && me.don < 10 ? 3 * style.economy : 0;
    const double = hard && doubleReady && !i && leader === 'ST02-001' && !me.used && hand.length > 0;
    const setup = hasPistol && (['ST06-005', 'OP02-105'].includes(u.id) || onAttack[u.id]?.kind === 'lowerCost');
    const cap = hard ? response : Math.min(1, response);
    for (const extra of new Set([0, Math.max(0, 1 - u.don), Math.max(0, 2 - u.don)])) {
      if (extra > ready) continue;
      const options = attackOptions(g, cards, i, extra);
      const effect = options.some(m => m.side !== side || m.count || ['boost', 'draw'].includes(m.kind));
      const opening = options.some(m => m.side !== side && !foe.units[m.to].rested &&
        blocker(enemy(m.to)) && !['lowerCost','lowerPower'].includes(m.kind));
      const advantage = opening ? 12 : effect ? setup ? 9 : 4 : 0;
      const don = u.don + extra;
      const unblockable = blocks && (u.id === 'P-097' || u.id === 'OP18-098' ||
        don >= 2 && (u.id === 'ST01-012' || u.id === 'OP06-055' && hand.length <= 4));
      const doubleHit = foe.life.length >= 2 && doubleAttack({ id: u.id, don });
      const refresh = restedDon(me) && (u.id === 'OP01-034' && don >= 2 || u.id === 'OP01-046' && don && leader === 'OP01-031');
      const ability = dividend + advantage + (unblockable ? 9 : 0) + (refresh ? 3 : 0);
      const returns = u.id === 'ST02-013' && don;
      const keep = hard && blocker(card) && !finish && !returns ? 6 * style.guard : 0;
      const priority = opening || unblockable || (setup && effect) ? 10 : effect || doubleHit || refresh ? 7 :
        ['OP01-052', 'OP09-027'].includes(u.id) && !draw ? 1 :
        !i && leader === 'ST08-001' ? 1 : 4;
      for (const m of channel) {
        const to = m.to;
        if (to && protectedKaido(foe, foe.units[to])) continue;
        const gap = Math.ceil((theirs(to) - mine(i)) / 1000);
        const prize = to ? value(enemy(to)) * style.control :
          style.pressure + (!foe.life.length ? 16 : finish || doubleHit ? 7 : 0) - (!finish && gap > 0 && foe.life.length >= 3 ? 4 : 0);
        if (extra < gap && ability) option(i, extra ? give : m, extra, ability - keep, priority);
        const min = Math.max(extra, gap);
        if (min > ready) continue;
        for (let n = min; n <= Math.min(ready, Math.max(min, gap + cap)); n++) {
          const margin = Math.min(n - gap, cap);
          const score = prize + ability - keep + margin * style.boost + (margin >= 2 ? 1 : 0);
          option(i, n ? give : m, n, score, priority);
          if (double) option(i, n ? give : m, n + 3, score + prize + margin * style.boost - 2, 8);
        }
      }
    }
  }
  return allocate(ready, groups.values(), end);
}
