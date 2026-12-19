import { onPlay, onAttack, lifeTrigger, drawOnPlay, searchOnPlay, searchMatch, koDraw, actionLabel } from './abilities.mjs';

// Deterministic practice matches. Deck tops are at the end of each array.
// Only the starting seed and move indices are needed to resume or replay.
function shuffle(g, deck) {
  for (let i = deck.length - 1; i > 0; i--) {
    g.rng = (Math.imul(g.rng, 1664525) + 1013904223) >>> 0;
    const j = Math.floor(g.rng / 4294967296 * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
}

function unit(id, played = 0) {
  return { id, played, rested: false, don: 0, bonus: 0 };
}

export function create(pair, cards, seed, first = seed % 2) {
  const g = { rng: seed, first, active: first, actor: first, turn: 0, phase: 'mulligan',
    battle: null, trigger: null, winner: null, log: [`Player ${first + 1} goes first.`] };
  g.players = pair.map(d => {
    const deck = d.cards.flatMap(([count, id]) => Array(count).fill(id));
    shuffle(g, deck);
    return { deck, hand: deck.splice(-5), units: [unit(d.leader)], stage: null,
      life: [], trash: [], don: 0, ready: 0, used: false };
  });
  return g;
}

function animalCrew(c) {
  return c.ty.includes('Alabasta') && c.ty.includes('Animal');
}

function fleetPower(g, cards, side, i) {
  const p = g.players[side], opp = g.players[1-side], { id, don, rested } = p.units[i];
  const own = side === g.active, leader = cards[p.units[0].id], c = cards[id];
  let n = 0;
  if (i && own) for (const ally of p.units) {
    if (ally.id === 'ST30-003' && c.pow === 6000) n += 1000;
    if (ally.id === 'OP02-019' && ally.don && c.ty.some(t => t.includes('Whitebeard Pirates'))) n += 1000;
  }
  switch (leader.id) {
    case 'ST30-001':
      if (!i && p.units.slice(1).some(u => cards[u.id].pow >= 7000)) n -= 2000;
      if (!own && ['Portgas.D.Ace', 'Monkey.D.Luffy'].includes(c.n)) n += 3000;
      break;
    case 'OP18-001': if (i && animalCrew(c)) n += 1000; break;
    case 'OP13-003': if (!i && p.don <= 9) n -= 2000; break;
    case 'OP10-001':
      if (i && !own && (c.ty.includes('Navy') || c.ty.includes('Punk Hazard'))) n += 1000;
      break;
  }
  switch (id) {
    case 'EB01-014': if (don && own) n += Math.floor(restedDon(p) / 3) * 1000; break;
    case 'EB01-058': case 'P-034': if (don && own && p.life.length <= 2) n += 2000; break;
    case 'EB02-005': n += own ? 2000 : -2000; break;
    case 'OP01-032': if (don && opp.units.slice(1).filter(u => u.rested).length >= 2) n += 2000; break;
    case 'OP01-072': if (don && own) n += p.hand.length * 1000; break;
    case 'OP01-109': if (don && own && p.don >= 8) n += 1000; break;
    case 'OP03-053': if (don && p.deck.length <= 20) n += 2000; break;
    case 'OP06-085': if (don >= 2 && own) n += Math.floor(p.trash.length / 5) * 1000; break;
    case 'OP06-088': if (leader.ty.includes('Dressrosa') && !p.units[0].rested) n += 2000; break;
    case 'OP07-087': if (own && opp.units.slice(1).some(u => fieldCost(cards, u) === 0)) n += 3000; break;
    case 'OP10-038': if (!own && p.units.slice(1).filter(u => u.rested).length >= 2) n += 2000; break;
    case 'OP14-026': if (!own && rested) n += 2000; break;
    case 'OP15-006': if (p.trash.filter(x => cards[x].k === 'E').length >= 4) n += 2000; break;
    case 'OP15-051': if (!own && leader.ty.includes('Dressrosa')) n += 3000; break;
    case 'P-044': if (don && p.hand.length <= 4) n += 2000; break;
  }
  return n;
}

export function power(g, cards, side, index) {
  const p = g.players[side], u = p.units[index];
  let value = cards[u.id].pow + u.bonus + fleetPower(g, cards, side, index);
  if (g.active === side) value += u.don * 1000;
  const leader = p.units[0], active = g.players[g.active], ownTurn = g.active === side;
  if (index && ownTurn && leader.id === 'OP01-001' && leader.don) value += 1000;
  if (index && !ownTurn && active.units[0].id === 'OP01-091' && active.don === 10) value -= 1000;
  if (leader.id === 'OP13-004') {
    if (index === 0 && p.life.length >= 4) value -= 1000;
    if (leader.don && p.units.slice(1).some(v => fieldCost(cards, v) >= 8)) value += 1000;
  }
  if (u.id === 'OP17-080' && g.players.some(player =>
    player.units.slice(1).some(v => fieldCost(cards, v) >= 12))) value += 3000;
  if (u.id === 'OP17-002' && !ownTurn) value += 3000;
  if (u.id === 'OP10-005' && ownTurn) value += 3000;
  if (u.id === 'P-006' && u.don >= 2 && ownTurn) value += 2000;
  if (u.id === 'ST21-002' && u.don >= 2 && !ownTurn) value += 2000;
  if (u.don && (u.id === 'OP16-027' || (u.id === 'ST02-003' && p.units.length >= 4))) value += 2000;
  if (u.don && (u.id === 'ST01-013' || u.id === 'ST37-008' ||
    (u.id === 'ST09-001' && g.active !== side && p.life.length <= 2))) value += 1000;
  if (g.active !== side && g.battle?.to === index) value += g.battle.counter;
  if (ownTurn && g.battle?.from === index) value += g.battle.attackBonus || 0;
  return value;
}

export function restedDon(p) {
  return p.don - p.ready - p.units.reduce((sum, u) => sum + u.don, 0);
}

// Cost reductions apply to a Character on the field, never to its card in hand.
function modifiedCost(card, unit) {
  const bonus = card.id === 'OP17-089' || unit?.elbaph ? 12 : card.id === 'OP08-093' && unit?.don ? 2 : 0;
  return Math.max(0, card.cost + bonus - (unit?.costDown || 0));
}

export function fieldCost(cards, unit) {
  return modifiedCost(cards[unit.id], unit);
}

// Automate DON!! minus costs, preserving active DON!! whenever possible.
function giveBack(g, side, n) {
  const p = g.players[side];
  let left = Math.max(0, n - restedDon(p));
  for (const u of p.units) {
    const spent = Math.min(u.don, left);
    u.don -= spent;
    left -= spent;
  }
  p.ready -= left;
  p.don -= n;
  if (p.used) return;
  const leader = p.units[0];
  if (side === g.active && leader.id === 'OP06-042') {
    p.used = true;
    draw(g, side);
    g.log.push('Reiju draws a card after returning DON!!.');
  } else if (side === g.active && leader.id === 'OP02-071') {
    p.used = true;
    leader.bonus += 1000;
    g.log.push('Magellan gains +1000 power this turn.');
  } else if (side !== g.active && leader.id === 'OP04-058' && !leader.refunded) {
    leader.refunded = true;
    gain(p, 1);
    g.log.push('Crocodile adds 1 active DON!!.');
  }
}

function gain(p, n, ready = true) {
  const added = Math.min(n, 10 - p.don);
  p.don += added;
  if (ready) p.ready += added;
}

const counters = { 'ST01-014': 3000, 'ST02-016': 4000, 'ST03-017': 4000, 'ST04-016': 4000, 'ST06-014': 4000 };
export const counterValue = c => c.ctr || counters[c.id] || 0;
export function blocker(c, p, u) {
  if (c.fx?.startsWith('[Blocker]')) return true;
  return p?.units?.[0]?.id === 'OP17-079' && c.k === 'C' && modifiedCost(c, u) >= 12;
}

function rush(u, p, cards) {
  if (u.rush || cards[u.id].fx?.startsWith('[Rush]')) return true;
  if (p.units[0].id === 'OP18-001' && animalCrew(cards[u.id])) return true;
  switch (u.id) {
    case 'ST01-004': case 'P-001': case 'OP08-013': return u.don >= 2;
    case 'OP05-070': return u.don && p.don >= 8;
    case 'ST14-012': return p.units.slice(1).some(v => fieldCost(cards, v) >= 10);
    case 'ST38-009': return p.trash.length >= 10;
    default: return false;
  }
}

function readyDon(p, n) {
  const amount = Math.min(n, restedDon(p));
  p.ready += amount;
  return amount;
}

// A targeted effect is attached to the play, attack or Trigger choice.
// With no requirement to choose a target, declining is always an option.
function abilityMoves(g, cards, rule, move, id, from) {
  const side = g.actor, p = g.players[side], enemy = 1 - side;
  const { kind } = rule;
  const out = [];
  const prefix = move.type === 'play' ? 'Play · ' + cards[id].cost + ' DON!! → '
    : move.type === 'trigger' ? 'Trigger → ' : '';
  if (p.don < (rule.giveBack || 0) || p.deck.length < (rule.mill || 0)) return [];
  if (kind === 'draw') {
    return [{ ...move, kind, side, to: from, label: actionLabel(rule) }];
  }
  function target(who, u, i) {
    if (rule.excludeSelf && i === from) return;
    if (!i && kind !== 'boost') return;
    if (rule.rested && !u.rested || kind === 'rest' && u.rested) return;
    if (rule.attached && !u.don) return;
    if (rule.cost != null && fieldCost(cards, u) > rule.cost) return;
    if (rule.base != null && cards[u.id].pow > rule.base) return;
    if (rule.power != null && power(g, cards, who, i) > rule.power) return;
    // Minus costs stack even below 0, though the displayed cost bottoms out at 0.
    const name = (who === side ? 'your ' : '') + cards[u.id].n + (i ? ' #' + i : ' (Leader)');
    out.push({ ...move, kind, side: who, to: i, label: prefix + actionLabel(rule, name) });
  }
  if (kind !== 'boost') g.players[enemy].units.forEach((u,i) => target(enemy,u,i));
  if (['return','bottom','boost'].includes(kind)) p.units.forEach((u,i) => target(side,u,i));
  if (kind === 'boost' && move.type === 'play') target(side, unit(id), p.units.length);
  if (move.type !== 'effect') out.push(move);
  return out;
}

// Generate explicit targets so a human and both AIs share identical choices.
function effectMoves(g, cards, move, id) {
  const rule = move.type === 'play' ? onPlay[id] : move.type === 'trigger' ? lifeTrigger[id] : null;
  if (rule) return abilityMoves(g, cards, rule, move, id);
  const side = g.actor, enemy = 1 - side;
  const out = [];
  function targets(who, eligible) {
    g.players[who].units.forEach((u, i) => {
      if (eligible(u, cards[u.id], i)) out.push({ ...move, side: who, to: i });
    });
  }
  const cost = max => (u, c, i) => i && fieldCost(cards, u) <= max;
  const active = max => (u, c, i) => i && !u.rested && fieldCost(cards, u) <= max;
  switch (id) {
    case 'ST01-001': case 'ST01-014': targets(side, () => true); break;
    case 'ST04-006':
      out.push({ ...move, kind: 'draw', label: 'Play · 3 DON!! → DON!! −1 to draw 1' });
      break;
    case 'ST01-017': targets(side, (u, c) => c.ty.includes('Straw Hat Crew')); break;
    case 'ST01-015': targets(enemy, (u, c, i) => i && power(g, cards, enemy, i) <= 6000); break;
    case 'ST02-005': targets(enemy, (u, c, i) => i && u.rested && fieldCost(cards, u) <= 3); break;
    case 'ST03-001': case 'ST03-009': case 'ST03-015': case 'OP08-042': {
      const test = cost({ 'OP08-042': 3, 'ST03-001': 5, 'ST03-009': 7, 'ST03-015': 7 }[id]);
      targets(enemy, test);
      targets(side, test);
      break;
    }
    case 'ST04-015': if (move.type === 'play') targets(enemy, cost(6)); break;
    case 'ST06-014':
      if (move.type === 'counter') targets(enemy, active(3));
      else targets(enemy, cost(4));
      break;
    case 'ST08-015': if (move.type === 'play') targets(enemy, cost(2)); break;
    case 'ST09-009': if (move.type === 'trigger') targets(enemy, cost(1)); break;
    case 'ST29-002': targets(enemy, active(g.players[enemy].life.length)); break;
    case 'ST12-008': targets(enemy, active(6)); break;
    case 'ST06-005': case 'OP02-105': targets(enemy, (u, c, i) => i && fieldCost(cards, u) > 0); break;
    case 'OP07-106': if (g.players[side].life.length <= 1) targets(enemy, cost(3)); break;
    case 'ST21-012': {
      const available = Math.min(restedDon(g.players[side]), 2);
      g.players[side].units.forEach((_, to) => {
        for (let count = 1; count <= available; count++) out.push({ ...move, side, to, count });
      });
      break;
    }
  }
  if (move.type === 'effect') return out;
  // Optional on-play effects may be declined, as may removal bundled with another effect.
  if (cards[id].k === 'C' || ['ST04-015','ST06-014','ST04-014','ST04-017'].includes(id)
      || (id === 'ST08-015' && move.type === 'trigger')) out.push(move);
  return out;
}

// Evaluate only public information here so the AI can also consider a DON!!
// attachment before declaring the attack.
const attackDon = {
  'ST21-012': 0, 'ST29-002': 0, 'ST06-005': 0,
  'ST12-008': 1, 'OP08-042': 1, 'OP02-105': 1, 'OP07-106': 1,
};
export function attackOptions(g, cards, from, extraDon = 0) {
  const u = g.players[g.active].units[from];
  if (u.id === 'OP18-022' && u.don + extraDon >= 3 && u.effectTurn !== g.turn) {
    return [{ type: 'effect', kind: 'ready', side: g.active, to: from,
      label: 'Ready Luffy now · skip his next Refresh' }];
  }
  const rule = onAttack[u.id];
  if (rule) {
    if (u.don + extraDon < (rule.don || 0) || rule.once && u.effectTurn === g.turn) return [];
    return abilityMoves(g, cards, rule, { type: 'effect' }, u.id, from);
  }
  if (attackDon[u.id] == null || u.don + extraDon < attackDon[u.id]) return [];
  return effectMoves(g, cards, { type: 'effect' }, u.id);
}

// Raizo himself rests to attack, so one other rested Character is enough.
// Use the same condition when planning an attack and when resolving it.
export function drawsOnAttack(g, from, cards) {
  const p = g.players[g.active], u = p.units[from];
  if (u.id === 'OP13-056') return !!cards?.[p.units[0].id].ty.some(t => t.includes('Whitebeard Pirates'));
  if (u.id === 'P-047') return u.don > 0 && p.hand.length <= 3;
  if (u.id === 'OP16-053') return p.hand.length <= 6;
  if (u.id === 'OP13-045') return p.hand.length <= 4;
  if (u.drewOnTurn === g.turn) return false;
  if (u.id === 'OP09-027') return p.units.filter((v,i) => i && i !== from && v.rested).length >= 2;
  if (u.id === 'OP01-052') return p.units.some((v, i) => i && i !== from && v.rested);
  return u.id === 'ST18-003' && p.don >= 8;
}

function leaderActions(g, cards, out) {
  const p = g.players[g.actor], enemy = 1 - g.actor, opp = g.players[enemy];
  const { id, don } = p.units[0];
  const leader = (label, props) => out.push({ type: 'leader', ...props, label });
  if (id === 'ST22-001') p.hand.forEach((card, hand) => {
    if (cards[card].ty.some(t => t.includes('Whitebeard Pirates'))) {
      leader('Draw 1 and put ' + cards[card].n + ' on your deck', { hand, kind: 'draw' });
    }
  });
  if (id === 'OP09-081' && !opp.silenced) p.hand.forEach((card, hand) => {
    leader('Trash ' + cards[card].n + ' → negate opposing On Play', { hand, kind: 'negate' });
  });
  if (id === 'ST05-001' && p.don >= 3 && p.units.slice(1).some(u => cards[u.id].ty.includes('FILM'))) {
    leader('Return 3 DON!! → boost your FILM crew by 2000', { kind: 'boost' });
  }
  if (id === 'OP10-001' && restedDon(p) > 0 &&
      p.units.some((u, i) => i && power(g, cards, g.actor, i) >= 7000)) {
    leader('Ready ' + Math.min(2, restedDon(p)) + ' DON!!', { kind: 'ready' });
  }
  if (id === 'OP06-021' || (id === 'OP02-093' && don)) {
    opp.units.forEach((u, to) => {
      if (to === 0) return;
      const name = cards[u.id].n + ' #' + to;
      const props = { side: enemy, to };
      if (id === 'OP06-021' && !u.rested && fieldCost(cards, u) <= 4) leader('Rest ' + name, { ...props, kind: 'rest' });
      leader('−1 cost · ' + name, { ...props, kind: 'lowerCost' });
    });
    if (id === 'OP02-093' && hasZeroCost(g, cards)) leader('Give Smoker +1000 power', { kind: 'boost' });
  }
  if (id === 'P-011' || id === 'PRB01-001') p.units.forEach((u, to) => {
    if (to === 0) return;
    const c = cards[u.id], name = c.n + ' #' + to;
    if (id === 'P-011' && p.ready > 0 && !c.fx && !c.tr) {
      leader('Rest 1 DON!! → +2000 to ' + name, { side: g.actor, to, kind: 'boost' });
    }
    if (id === 'PRB01-001' && fieldCost(cards, u) <= 8 && !c.fx?.includes('[On Play]')) {
      leader('Give Rush to ' + name, { side: g.actor, to, kind: 'rush' });
    }
  });
  if ((id === 'ST21-001' && don) || (id === 'OP06-022' && opp.life.length <= 3)) {
    const available = Math.min(restedDon(p), 2);
    p.units.forEach((u,to) => {
      if (to) for (let count = 1; count <= available; count++) {
        leader('Give ' + count + ' rested DON!! to ' + cards[u.id].n + ' #' + to,
          { side: g.actor, to, count, kind: 'give' });
      }
    });
  }
  if (id === 'OP01-031' && restedDon(p) > 0) p.hand.forEach((card, hand) => {
    if (cards[card].ty.includes('Land of Wano')) {
      leader('Trash ' + cards[card].n + ' → ready ' + Math.min(restedDon(p), 2) + ' DON!!', { hand });
    }
  });
  if (id === 'OP05-041') p.hand.forEach((card, hand) =>
    leader('Trash ' + cards[card].n + ' → draw 1', { hand }));
  if (id === 'ST10-002' && (p.don === 0 || p.don >= 8 && p.don < 10)) leader('Add 1 active DON!!');
  if (id === 'OP08-021' && p.units.slice(1).some(u => cards[u.id].ty.includes('Minks'))) {
    opp.units.forEach((u, to) => {
      if (to && !u.rested && fieldCost(cards, u) <= 5) {
        leader('Rest ' + cards[u.id].n + ' #' + to, { side: enemy, to, kind: 'rest' });
      }
    });
  }
}

function hasZeroCost(g, cards) {
  return g.players.some(p => p.units.slice(1).some(u => fieldCost(cards, u) === 0));
}

function negated(p) {
  return p.units[0].id === 'OP09-081' || p.silenced;
}

export function legal(g, cards) {
  const p = g.players[g.actor], opp = g.players[1 - g.actor];
  const out = [];
  switch (g.phase) {
    case 'over': return [];
    case 'mulligan': return [{ type: 'keep' }, { type: 'mulligan' }];
    case 'search': {
      const { id, look, order } = g.search;
      look.forEach((card, pick) => {
        const c = cards[card];
        if (order || searchMatch(id, c)) {
          out.push({ type: 'search', pick, label: (order ? 'Place ' : 'Take ') + c.n });
        }
      });
      return [...out, { type: 'pass' }];
    }
    case 'replace': return p.units.slice(1).map((_, i) => ({ type: 'replace', from: i + 1 }));
    case 'trigger': return [{ type: 'take' }, ...effectMoves(g, cards, { type: 'trigger' }, g.trigger)];
    case 'onAttack': return [...attackOptions(g, cards, g.battle.from), { type: 'pass' }];
    case 'block': {
      const atk = opp.units[g.battle.from];
      if (!g.battle.unblockable && !g.noBlocks && (atk.id !== 'ST01-012' || atk.don < 2)) {
        p.units.forEach((u, from) => {
          if (!u.rested && blocker(cards[u.id], p, u) &&
            (!g.battle.blockFloor || power(g, cards, g.actor, from) > g.battle.blockFloor)) out.push({ type: 'block', from });
        });
      }
      return [...out, { type: 'pass' }];
    }
    case 'counter':
      p.hand.forEach((id, hand) => {
        const c = cards[id], m = { type: 'counter', hand };
        if (c.ctr) out.push(m);
        else if (counters[id] && c.cost <= p.ready) {
          if (id === 'ST06-014') out.push(...effectMoves(g, cards, m, id));
          else out.push(m);
        }
      });
      return [...out, { type: 'pass' }];
  }

  p.hand.forEach((id, hand) => {
    const c = cards[id], move = { type: 'play', hand };
    if (c.cost > p.ready || counters[id]) return;
    if (c.k === 'S' || (c.k === 'C' && (negated(p) || !c.fx?.includes('[On Play]')))) out.push(move);
    else out.push(...effectMoves(g, cards, move, id));
  });
  p.units.forEach((u, from) => {
    if (p.ready) out.push({ type: 'attach', to: from });
    if (g.turn <= 2 || u.rested || (u.played === g.turn && !rush(u, p, cards))) return;
    opp.units.forEach((target, to) => {
      if (!to || target.rested || (u.don && ['OP01-021','OP02-014'].includes(u.id))) out.push({ type: 'attack', from, to });
    });
  });
  const leader = p.units[0];
  if (!p.used) {
    leaderActions(g, cards, out);
    if ((leader.id === 'ST01-001' && restedDon(p)) || (leader.id === 'ST03-001' && p.don >= 4))
      out.push(...effectMoves(g, cards, { type: 'leader' }, leader.id));
    if (leader.id === 'ST02-001' && leader.rested && p.ready >= 3)
      p.hand.forEach((_, hand) => out.push({ type: 'leader', hand }));
    if (leader.id === 'ST04-001' && p.don >= 7 && opp.life.length) out.push({ type: 'leader' });
  }
  if (p.stage && !p.stage.rested &&
      (p.stage.id !== 'ST04-017' || cards[leader.id].ty.includes('Animal Kingdom Pirates'))) {
    out.push(...effectMoves(g, cards, { type: 'stage' }, p.stage.id));
  }
  return [...out, { type: 'end' }];
}

function finish(g, winner, reason) {
  g.phase = 'over';
  g.winner = winner;
  g.log.push(`Player ${winner + 1} wins. ${reason}`);
}

function draw(g, side, count = 1) {
  if (g.phase === 'over') return;
  const p = g.players[side];
  while (count-- > 0 && p.deck.length) p.hand.push(p.deck.pop());
  if (!p.deck.length) finish(g, 1 - side, 'The main deck ran out.');
}

function begin(g, side) {
  g.actor = g.active = side;
  g.phase = 'main';
  g.turn++;
  const p = g.players[side];
  p.used = false;
  delete p.units[0].refunded;
  p.units.forEach(u => {
    u.don = 0;
    if (!u.skipRefresh) u.rested = false;
    delete u.skipRefresh;
  });
  if (p.stage) p.stage.rested = false;
  p.ready = p.don;
  if (g.turn > 1) draw(g, side);
  if (g.phase === 'over') return;
  const original = p.don;
  gain(p, g.turn === 1 ? 1 : 2);
  if (p.units[0].id === 'OP13-003' && original && p.don > original) {
    p.ready--;
    p.units[0].don++;
    g.log.push('Roger takes 1 newly placed DON!!.');
  }
  g.log.push(`Turn ${g.turn} · Player ${side + 1} starts with ${p.ready} DON!!.`);
}

function remove(g, cards, side, index, kind, attackSource) {
  const p = g.players[side];
  if (g.battle) {
    const slot = side === g.active ? 'from' : 'to';
    // Effects may remove a combatant, or shift it left by removing a neighbor.
    if (g.battle[slot] === index) g.battle = null;
    else if (g.battle[slot] > index) g.battle[slot]--;
  }
  const [u] = p.units.splice(index, 1);
  const name = cards[u.id].n;
  const report = text => attackSource ? announce(g, `${attackSource.n} · ${text}`) : g.log.push(text);
  if (kind === 'return') {
    p.hand.push(u.id);
    report(`${name} returns to hand.`);
  } else if (kind === 'bottom') {
    p.deck.unshift(u.id);
    report(name + ' goes to the bottom of the deck.');
  } else {
    p.trash.push(u.id);
    report(`${name} ${kind === 'ko' ? 'is K.O.’d' : 'goes to the trash'}.`);
    const active = g.players[g.active];
    if (kind === 'ko' && active.units[0].id === 'ST08-001' && restedDon(active)) {
      active.units[0].don++;
      g.log.push('The black Leader gains a rested DON!!.');
    }
    if (kind === 'ko') {
      const leader = cards[p.units[0].id];
      let count = koDraw[u.id] || 0;
      if (['OP14-051', 'ST21-004'].includes(u.id) && u.don >= 2) count = 1;
      if (u.id === 'OP13-051' && (leader.n === 'Boa Hancock' || leader.col.length > 1)) count = 2;
      if (u.id === 'ST38-006' && leader.ty.some(t => t.includes('Baroque Works'))) count = 2;
      if (count) {
        g.log.push(name + ' draws ' + count + ' on K.O.');
        draw(g, side, count);
      }
      if (leader.id === 'OP18-001' && p.karooTurn !== g.turn && cards[u.id].ty.includes('Alabasta')) {
        p.karooTurn = g.turn;
        draw(g, side);
      }
      if (u.id === 'OP01-113') gain(p, 1, false);
      if (side !== g.active && !active.used && active.units[0].id === 'OP01-061' && active.units[0].don && active.don < 10) {
        active.used = true;
        gain(active, 1);
        g.log.push('Kaido adds 1 active DON!! after the K.O.');
      }
    }
  }
  // Removals by the active player's effects only. Battle damage is handled
  // separately, and an opponent's Counter can itself remove a Character.
  const active = g.players[g.active];
  if (g.actor === g.active && !active.used && active.units[0].id === 'OP07-038' && active.hand.length <= 5 && active.deck.length > 1 &&
      (kind === 'return' || kind === 'bottom')) {
    active.used = true;
    draw(g, g.active);
    g.log.push('Hancock draws 1 after removing a Character.');
  }
}

function applyAbility(g, cards, m, source, rule) {
  if (m.to == null) return;
  const side = g.actor, p = g.players[side];
  const target = g.players[m.side].units[m.to];
  if (rule.giveBack) giveBack(g, side, rule.giveBack);
  if (g.phase === 'over') return;
  if (rule.mill) {
    p.trash.push(...p.deck.splice(-rule.mill).reverse());
    if (!p.deck.length) {
      finish(g, 1 - side, 'The main deck ran out.');
      return;
    }
  }
  const text = source.n + ' · ' + actionLabel(rule, rule.kind === 'draw' ? '' : cards[target.id].n);
  switch (rule.kind) {
    case 'rest': target.rested = true; break;
    case 'lowerCost': target.costDown = (target.costDown || 0) + rule.amount; break;
    case 'lowerPower': target.bonus -= rule.amount; break;
    case 'boost': target.bonus += rule.amount; break;
    case 'draw': break;
    default:
      remove(g, cards, m.side, m.to, rule.kind, m.type === 'effect' ? source : null);
      return;
  }
  if (m.type === 'effect') announce(g, text);
  else g.log.push(text);
  if (rule.kind === 'draw') draw(g, side, rule.amount);
}

function effect(g, cards, m, id) {
  const p = g.players[g.actor], opp = g.players[1 - g.actor];
  switch (id) {
    case 'ST22-001': {
      const id = p.hand[m.hand];
      g.log.push('Reveals ' + cards[id].n + ' (' + id + ').');
      draw(g, g.actor);
      if (g.phase !== 'over') p.deck.push(...p.hand.splice(m.hand, 1));
      break;
    }
    case 'OP09-081':
      p.trash.push(...p.hand.splice(m.hand, 1));
      opp.silenced = true;
      break;
    case 'ST05-001':
      giveBack(g, g.actor, 3);
      for (const u of p.units.slice(1)) if (cards[u.id].ty.includes('FILM')) u.bonus += 2000;
      break;
    case 'OP10-001': readyDon(p, 2); break;
    case 'OP06-021': case 'OP02-093':
      if (m.kind === 'rest') opp.units[m.to].rested = true;
      if (m.kind === 'lowerCost') opp.units[m.to].costDown = (opp.units[m.to].costDown || 0) + 1;
      if (id === 'OP02-093' && hasZeroCost(g, cards)) p.units[0].bonus += 1000;
      break;
    case 'P-011': p.ready--; p.units[m.to].bonus += 2000; break;
    case 'PRB01-001': p.units[m.to].rush = true; break;
    case 'EB02-026':
      if (cards[p.units[0].id].col.length > 1 && p.hand.length <= 5) draw(g, g.actor, 2);
      break;
    case 'OP13-034': case 'P-102': {
      const types = cards[p.units[0].id].ty;
      if (types.includes('Straw Hat Crew') || (id === 'OP13-034' && types.includes('FILM'))) {
        readyDon(p, id === 'P-102' ? 2 : 1);
      }
      break;
    }
    case 'OP13-054':
      if (p.life.length <= 3) draw(g, g.actor, 2);
      if (restedDon(p)) p.units[0].don++;
      break;
    case 'PRB02-011': if (cards[p.units[0].id].col.length > 1) gain(p, 1, false); break;
    case 'ST13-011': if (p.life.length <= 2) p.units.at(-1).rush = true; break;
    case 'ST01-001': p.units[m.to].don++; break;
    case 'ST21-001': case 'OP06-022': p.units[m.to].don += m.count; break;
    case 'OP01-031': case 'OP05-041':
      p.trash.push(...p.hand.splice(m.hand, 1));
      if (id === 'OP01-031') readyDon(p, 2);
      else draw(g, g.actor);
      break;
    case 'OP08-021': opp.units[m.to].rested = true; break;
    case 'ST10-002': gain(p, 1); break;
    case 'OP13-030': readyDon(p, 2); break;
    case 'OP13-005': if (restedDon(p)) p.units[0].don++; break;
    case 'OP05-050': if (p.hand.length <= 5) draw(g, g.actor); break;
    case 'OP16-051': if (p.hand.length <= 5) draw(g, g.actor, 2); break;
    case 'OP05-118': if (opp.life.length <= 3) draw(g, g.actor, 4); break;
    case 'OP01-095': if (p.don >= 8) draw(g, g.actor); break;
    case 'P-031': case 'ST05-002': gain(p, 1, false); break;
    case 'OP16-069': gain(p, 1); break;
    case 'P-097': g.noBlocks = true; break;
    case 'ST04-006':
      if (m.kind === 'draw') {
        giveBack(g, g.actor, 1);
        draw(g, g.actor);
      }
      break;
    case 'ST01-014': case 'ST01-017': p.units[m.to].bonus += 1000; break;
    case 'ST02-001':
      p.ready -= 3;
      p.trash.push(...p.hand.splice(m.hand, 1));
      p.units[0].rested = false;
      break;
    case 'ST03-001': giveBack(g, g.actor, 4); remove(g, cards, m.side, m.to, 'return'); break;
    case 'ST03-009': case 'ST03-015':
      if (m.to != null) remove(g, cards, m.side, m.to, 'return');
      break;
    case 'ST04-001': giveBack(g, g.actor, 7); opp.trash.push(opp.life.pop()); break;
    case 'ST04-014': draw(g, g.actor); gain(p, 1); break;
    case 'ST04-015':
      if (m.to != null) remove(g, cards, m.side, m.to, 'ko');
      gain(p, 1);
      break;
    case 'ST04-017':
      if (cards[p.units[0].id].ty.includes('Animal Kingdom Pirates')) gain(p, 1, false);
      break;
    case 'ST29-002':
      if (m.to != null) {
        opp.units[m.to].rested = true;
        g.log.push(`Usopp rests ${cards[opp.units[m.to].id].n}.`);
      }
      break;
    case 'ST08-015':
      if (m.type === 'trigger') draw(g, g.actor);
      else remove(g, cards, m.side, m.to, 'ko');
      break;
    case 'ST01-015': case 'ST02-005': case 'ST06-014': case 'ST09-009':
      if (m.to != null) remove(g, cards, m.side, m.to, 'ko');
  }
}

function eventBonus(g, side) {
  const p = g.players[side], leader = p.units[0];
  // Never take an optional automatic draw that would empty the deck.
  if (leader.id === 'OP01-062' && leader.don && p.hand.length <= 4 && p.deck.length > 1 && p.eventTurn !== g.turn) {
    p.eventTurn = g.turn;
    draw(g, side);
    g.log.push('Crocodile draws 1 after activating an Event.');
  }
}

function deploy(g, cards, m, id) {
  const p = g.players[g.actor], c = cards[id];
  if (c.k === 'S') {
    if (p.stage) p.trash.push(p.stage.id);
    p.stage = unit(id, g.turn);
  } else if (m.type === 'trigger' && lifeTrigger[id]) {
    if (lifeTrigger[id].keep) p.hand.push(id);
    else p.trash.push(id);
    applyAbility(g, cards, m, c, lifeTrigger[id]);
  } else if (m.type === 'trigger' && id === 'OP12-112') {
    p.trash.push(id);
    if (cards[p.units[0].id].col.length > 1) draw(g, g.actor, 2);
  } else if (id === 'ST09-009' && m.type === 'trigger') {
    // Omusubi's Trigger puts it in hand instead of playing it.
    p.hand.push(id);
    effect(g, cards, m, id);
  } else if (c.k === 'C') {
    if (m.type === 'trigger' && (id === 'OP07-107' || id === 'OP15-103') && !m.drew) {
      draw(g, g.actor);
      if (g.phase === 'over' || p.life.length > (id === 'OP07-107' ? 1 : 2)) {
        p.trash.push(id);
        return;
      }
      m = { ...m, drew: true };
    }
    if (p.units.length === 6) {
      g.pending = { move: m, id };
      g.phase = 'replace';
      return;
    }
    p.units.push(unit(id, g.turn));
    if (id === 'OP17-094' && cards[p.units[0].id].ty.includes('Elbaph')) p.units.at(-1).elbaph = true;
    if (negated(p) && c.fx?.includes('[On Play]')) {
      g.log.push(c.n + '’s On Play is negated.');
      return;
    }
    if (m.type === 'play' && p.units[0].id === 'OP02-026' && !p.used &&
        !c.fx && !c.tr && p.units.length <= 4) {
      readyDon(p, 2);
      p.used = true;
      g.log.push('Sanji readies up to 2 DON!!.');
    }
    if (searchOnPlay[id]) {
      // The choice appears only once the card has been paid for. Keep the
      // cards in the deck until resolution, and reveal only the selected ID.
      const { group, bottom, count = 3 } = searchOnPlay[id];
      g.search = { id, group, bottom, look: p.deck.slice(-count).reverse() };
      g.phase = 'search';
    } else if (onPlay[id]) applyAbility(g, cards, m, c, onPlay[id]);
    else if (drawOnPlay[id]) draw(g, g.actor, drawOnPlay[id]);
    else effect(g, cards, m, id);
  } else {
    p.trash.push(id);
    effect(g, cards, m, id);
    if (m.type === 'play') eventBonus(g, g.actor);
  }
}

export function doubleAttack(u) {
  return u.id === 'OP06-022' || u.id === 'OP18-106' || u.id === 'P-028' ||
    u.id === 'OP10-094' && u.don >= 1 || u.id === 'P-003' && u.don >= 2;
}

// A single hit with Double Attack can take two Life cards but cannot deal
// lethal damage unless the Leader started the hit at zero Life. Each Life
// Trigger and any resulting field replacement resolves before the next card.
function takeDamage(g, cards, side, amount) {
  const p = g.players[side];
  delete g.damageLeft;
  while (p.life.length && amount-- > 0) {
    const id = p.life.pop();
    g.log.push('Player ' + (side + 1) + ' loses 1 Life. ' + p.life.length + ' left.');
    if (cards[id].tr) {
      if (amount > 0 && p.life.length) g.damageLeft = amount;
      g.trigger = id;
      g.actor = side;
      g.phase = 'trigger';
      return;
    }
    p.hand.push(id);
  }
}

function battleProof(cards, u, attacker, from) {
  const attr = cards[attacker.id].attr || [];
  if (u.id === 'OP03-032') return attr.includes('Slash');
  if (!u.don) return false;
  if (u.id === 'P-025') return !!from && !attr.includes('Special');
  if (u.id === 'P-052') return attr.includes('Slash');
  if (u.id === 'P-054' || u.id === 'P-007') return attr.includes('Strike');
  return false;
}

function resolve(g, cards) {
  const { from, to } = g.battle;
  const side = 1 - g.active, p = g.players[side], u = p.units[to];
  const attack = power(g, cards, g.active, from), defense = power(g, cards, side, to);
  g.log.push(`${attack} vs ${defense} · ${attack >= defense ? 'Hit' : 'Defended'}.`);
  g.battle = null;
  g.phase = 'main';
  g.actor = g.active;
  if (attack < defense) return;
  if (to) {
    if (u.id === 'ST09-004' && u.don && p.life.length <= 2) g.log.push('Kaido survives the battle.');
    else if (battleProof(cards, u, g.players[g.active].units[from], from) ||
        u.id === 'OP03-079' && u.don ||
        u.id === 'OP02-100' && p.units.slice(1).some(v => cards[v.id].n === 'Fullbody')) {
      g.log.push(cards[u.id].n + ' survives the battle.');
    }
    else remove(g, cards, side, to, 'ko');
  } else if (!p.life.length) finish(g, g.active, 'The Leader took damage at zero Life.');
  else takeDamage(g, cards, side, doubleAttack(g.players[g.active].units[from]) ? 2 : 1);
}

function defend(g, cards) {
  if (g.phase === 'block' && legal(g, cards).length === 1) g.phase = 'counter';
  if (g.phase === 'counter' && legal(g, cards).length === 1) resolve(g, cards);
}

function announce(g, text) {
  g.attackEffect = text;
  g.log.push(text);
}

// Finish all When Attacking effects before checking for a Blocker. If a
// combatant left the field there is no longer a battle to defend.
function beginDefense(g, cards) {
  if (g.phase === 'over') {
    g.battle = null;
    return;
  }
  if (!g.battle) {
    g.phase = 'main';
    g.log.push('The battle ends without damage.');
    return;
  }
  g.actor = 1 - g.active;
  g.phase = 'block';
  defend(g, cards);
}

function whenAttacking(g, cards) {
  const p = g.players[g.active], opp = g.players[1 - g.active];
  const u = p.units[g.battle.from];
  if (attackOptions(g, cards, g.battle.from).length) {
    g.phase = 'onAttack';
    return;
  }
  switch (u.id) {
    case 'OP01-034': case 'OP01-046': {
      const amount = u.id === 'OP01-034' ? (u.don >= 2 ? 1 : 0)
        : (u.don && p.units[0].id === 'OP01-031' ? 2 : 0);
      const count = readyDon(p, amount);
      if (count) announce(g, cards[u.id].n + ' readies ' + count + ' DON!!.');
      break;
    }
    case 'P-097':
      g.noBlocks = true;
      announce(g, 'Shanks prevents blocking this turn.');
      break;
    case 'OP06-055':
      if (u.don >= 2 && p.hand.length <= 4) {
        g.battle.unblockable = true;
        announce(g, 'Garp prevents blocking this attack.');
      }
      break;
    case 'OP03-002':
      if (u.don) {
        g.battle.blockFloor = 2000;
        announce(g, 'Adio prevents blocking with 2000 power or less.');
      }
      break;
    case 'OP18-098':
      g.battle.unblockable = true;
      break;
    case 'OP02-111':
      if (p.units.slice(1).some(v => cards[v.id].n === 'Jango')) {
        g.battle.attackBonus = 3000;
        announce(g, 'Fullbody gains +3000 power this battle.');
      }
      break;
    case 'OP16-069':
      if (p.don < 10) {
        gain(p, 1);
        announce(g, 'Doflamingo adds 1 active DON!!.');
      }
      break;
    case 'OP07-034': case 'P-037': case 'OP15-005': {
      const boosted = u.id === 'OP07-034' ? p.units.length >= 4
        : u.id === 'P-037' ? p.units.slice(1).filter(c => c.rested).length >= 2
        : opp.units.some(v => v.don);
      if (boosted) {
        const bonus = u.id === 'P-037' ? 1000 : 2000;
        u.bonus += bonus;
        announce(g, cards[u.id].n + ' gains +' + bonus + ' power this turn.');
      }
      break;
    }
    case 'ST02-008':
      if (u.don && opp.ready) {
        opp.ready--;
        announce(g, 'Apoo rests 1 opposing DON!!.');
      }
      break;
    case 'ST01-012':
      if (u.don >= 2) announce(g, 'Luffy prevents blocking this attack.');
      break;
    case 'OP04-011': {
      const revealed = cards[p.deck.pop()];
      p.deck.unshift(revealed.id);
      const boost = revealed.k === 'C' && revealed.pow >= 6000;
      if (boost) u.bonus += 3000;
      announce(g, `Nami reveals ${revealed.n}${revealed.k === 'C' ? ' (' + revealed.pow + ' power)' : ''} and puts it on the bottom of the deck. ${boost ? '+3000 power this turn.' : 'No power bonus.'}`);
      break;
    }
    case 'OP05-067':
      if (p.life.length <= 3 && p.don < 10) {
        gain(p, 1);
        announce(g, 'Zoro-Juurou adds 1 active DON!!.');
      }
      break;
  }
  if (drawsOnAttack(g, g.battle.from, cards)) {
    u.drewOnTurn = g.turn;
    announce(g, `${cards[u.id].n} draws 1 card.`);
    draw(g, g.active);
    if (g.phase === 'over') {
      g.battle = null;
      return;
    }
  }
  beginDefense(g, cards);
}

function attackEffect(g, cards, m) {
  const source = cards[g.players[g.active].units[g.battle.from].id];
  const target = g.players[m.side].units[m.to], name = cards[target.id].n;
  if (onAttack[source.id]) {
    const rule = onAttack[source.id];
    if (rule.once) g.players[g.active].units[g.battle.from].effectTurn = g.turn;
    applyAbility(g, cards, m, source, rule);
    beginDefense(g, cards);
    return;
  }
  switch (source.id) {
    case 'OP18-022':
      target.rested = false;
      target.skipRefresh = true;
      target.effectTurn = g.turn;
      announce(g, 'Luffy readies now and skips his next Refresh.');
      break;
    case 'ST21-012':
      target.don += m.count;
      announce(g, `Brook gives ${m.count} rested DON!! to ${name}.`);
      break;
    case 'ST12-008': case 'ST29-002':
      target.rested = true;
      announce(g, `${source.n} rests ${name}.`);
      break;
    case 'ST06-005': case 'OP02-105': {
      const reduction = source.id === 'ST06-005' ? 4 : 3;
      target.costDown = (target.costDown || 0) + reduction;
      announce(g, `${source.n} lowers ${name}’s cost to ${fieldCost(cards, target)} this turn.`);
      break;
    }
    case 'OP08-042': case 'OP07-106':
      remove(g, cards, m.side, m.to, source.id === 'OP08-042' ? 'return' : 'ko', source);
      break;
  }
  beginDefense(g, cards);
}

// Apply one choice returned by legal(). Automatic steps never require extra clicks.
export function apply(g, cards, m) {
  g.attackEffect = null;
  const side = g.actor, p = g.players[side], opp = g.players[1 - side];
  const name = i => cards[p.units[i].id].n;
  const log = text => g.log.push(`P${side + 1} · ${text}`);
  switch (m.type) {
    case 'keep': case 'mulligan':
      if (m.type === 'mulligan') {
        p.deck.push(...p.hand);
        shuffle(g, p.deck);
        p.hand = p.deck.splice(-5);
        log('Takes a mulligan.');
      } else log('Keeps the opening hand.');
      if (side === g.first) g.actor = 1 - side;
      else {
        for (const player of g.players)
          player.life = player.deck.splice(-cards[player.units[0].id].life).reverse();
        begin(g, g.first);
      }
      break;
    case 'attach':
      p.ready--;
      p.units[m.to].don++;
      log(`Gives 1 DON!! to ${name(m.to)}.`);
      break;
    case 'play': {
      const [id] = p.hand.splice(m.hand, 1);
      p.ready -= cards[id].cost;
      log(`Plays ${cards[id].n} for ${cards[id].cost} DON!!.`);
      deploy(g, cards, m, id);
      break;
    }
    case 'replace': {
      const { move, id } = g.pending;
      delete g.pending;
      remove(g, cards, side, m.from, 'trash');
      const adjusted = { ...move };
      // Removing a crew member shifts the index of a friendly return target.
      if (move.side === side && move.to >= m.from) adjusted.to = move.to === m.from ? null : move.to - 1;
      g.phase = 'main';
      deploy(g, cards, adjusted, id);
      g.actor = g.active;
      break;
    }
    case 'leader': case 'stage': {
      const source = m.type === 'stage' ? p.stage : p.units[0];
      if (m.type === 'stage') source.rested = true;
      else p.used = true;
      log(`Uses ${cards[source.id].n}’s ${m.type} effect${m.side === side ? ' on ' + name(m.to) : ''}.`);
      effect(g, cards, m, source.id);
      break;
    }
    case 'attack': {
      const u = p.units[m.from];
      u.rested = true;
      log(`${name(m.from)} attacks ${cards[opp.units[m.to].id].n}.`);
      g.battle = { from: m.from, to: m.to, counter: 0 };
      whenAttacking(g, cards);
      break;
    }
    case 'effect': attackEffect(g, cards, m); break;
    case 'block':
      p.units[m.from].rested = true;
      g.battle.to = m.from;
      log(`${name(m.from)} blocks.`);
      g.phase = 'counter';
      defend(g, cards);
      break;
    case 'search':
    case 'pass':
      if (g.phase === 'search') {
        const search = g.search;
        const { look, order, bottom } = search;
        if (order) {
          if (m.type === 'search') {
            search.ordered.push(...look.splice(m.pick, 1));
            if (look.length > 1) break;
          }
          // Keep the cards in the original deck during ordering so a reload
          // cannot lose them. The first selected card will be drawn first.
          p.deck.splice(p.deck.length - search.ordered.length - look.length);
          p.deck.unshift(...search.ordered.concat(look).reverse());
        } else {
          if (m.type === 'search') {
            const [id] = look.splice(m.pick, 1);
            p.deck.splice(p.deck.length - 1 - m.pick, 1);
            p.hand.push(id);
            log('Reveals ' + cards[id].n + ' (' + id + ') and adds it to hand.');
          }
          if (bottom && look.length > 1) {
            search.order = true;
            search.ordered = [];
            break;
          }
          p.deck.splice(p.deck.length - look.length);
          if (bottom) p.deck.unshift(...look);
          else p.trash.push(...look);
        }
        delete g.search;
        g.phase = 'main';
        log(bottom ? 'Places the rest on the bottom of the deck.'
          : 'Trashes ' + look.length + ' from the top of the deck.');
        if (!p.deck.length) finish(g, 1 - side, 'The main deck ran out.');
      } else if (g.phase === 'onAttack') {
        log('Skips the attack effect.');
        beginDefense(g, cards);
      } else if (g.phase === 'block') {
        log('Doesn’t block.');
        g.phase = 'counter';
        defend(g, cards);
      } else resolve(g, cards);
      break;
    case 'counter': {
      const [id] = p.hand.splice(m.hand, 1), c = cards[id];
      p.trash.push(id);
      g.battle.counter += counterValue(c);
      log(`Counters with ${c.n} (+${counterValue(c)}).`);
      if (c.k === 'E') p.ready -= c.cost;
      if (id === 'ST02-016') p.ready++;
      if (id === 'ST03-017' && p.hand.length <= 3) draw(g, side);
      if (id === 'ST04-016') giveBack(g, side, 1);
      if (c.k === 'E') eventBonus(g, side);
      if (id === 'ST06-014' && m.to != null) remove(g, cards, m.side, m.to, 'ko');
      defend(g, cards);
      break;
    }
    case 'take': case 'trigger': {
      const id = g.trigger;
      g.trigger = null;
      g.phase = 'main';
      if (m.type === 'take') {
        p.hand.push(id);
        log('Takes the Life card into hand.');
      } else {
        log(`Triggers ${cards[id].n}.`);
        deploy(g, cards, m, id);
      }
      if (g.phase === 'main') g.actor = g.active;
      break;
    }
    case 'end':
      for (const player of g.players) for (const u of player.units) {
        u.bonus = 0;
        delete u.rush;
        u.costDown = 0;
      }
      for (const u of p.units) if (u.id === 'ST02-013' && u.don) u.rested = false;
      const leader = p.units[0];
      if (leader.id === 'OP04-019') readyDon(p, 2);
      if (leader.id === 'OP02-001' && p.life.length) {
        p.hand.push(p.life.pop());
        g.log.push('Newgate takes the top Life card into hand.');
      }
      if (leader.id === 'OP02-049' && p.hand.length === 0) draw(g, side, 2);
      for (const u of p.units.slice(1)) {
        if (u.id === 'OP14-023' || (u.id === 'OP04-027' && u.don)) u.rested = false;
        if (['OP02-029','OP04-029','ST24-003'].includes(u.id)) readyDon(p, 1);
        if (u.id === 'P-010') gain(p, 1);
        if (u.id === 'EB01-022' && p.hand.length <= 2) draw(g, side, 2);
      }
      delete g.noBlocks;
      delete p.silenced;
      if (g.phase !== 'over') begin(g, 1 - side);
      break;
  }
  if (g.phase === 'main' && g.damageLeft) takeDamage(g, cards, 1 - g.active, g.damageLeft);
}
