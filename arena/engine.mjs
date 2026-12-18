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

export function power(g, cards, side, index) {
  const p = g.players[side], u = p.units[index];
  let value = cards[u.id].pow + u.bonus;
  if (g.active === side) value += u.don * 1000;
  if (u.don && (u.id === 'ST01-013' ||
    (u.id === 'ST09-001' && g.active !== side && p.life.length <= 2))) value += 1000;
  if (g.active !== side && g.battle?.to === index) value += g.battle.counter;
  return value;
}

export function restedDon(p) {
  return p.don - p.ready - p.units.reduce((sum, u) => sum + u.don, 0);
}

// Cost reductions apply to a Character on the field, never to its card in hand.
export function fieldCost(cards, unit) {
  return Math.max(0, cards[unit.id].cost - (unit.costDown || 0));
}

// Automate DON!! minus costs, preserving active DON!! whenever possible.
function giveBack(p, n) {
  let left = Math.max(0, n - restedDon(p));
  for (const u of p.units) {
    const spent = Math.min(u.don, left);
    u.don -= spent;
    left -= spent;
  }
  p.ready -= left;
  p.don -= n;
}

function gain(p, n, ready = true) {
  const added = Math.min(n, 10 - p.don);
  p.don += added;
  if (ready) p.ready += added;
}

const counters = { 'ST01-014': 3000, 'ST02-016': 4000, 'ST03-017': 4000, 'ST04-016': 4000, 'ST06-014': 4000 };
export const counterValue = c => c.ctr || counters[c.id] || 0;
export const blocker = c => c.fx?.startsWith('[Blocker]');
const rush = u => u.id === 'ST01-004' && u.don >= 2;

// Generate explicit targets so a human and both AIs share identical choices.
function effectMoves(g, cards, move, id) {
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
  if (attackDon[u.id] == null || u.don + extraDon < attackDon[u.id]) return [];
  return effectMoves(g, cards, { type: 'effect' }, u.id);
}

// Raizo himself rests to attack, so one other rested Character is enough.
// Use the same condition when planning an attack and when resolving it.
export function drawsOnAttack(g, from) {
  const p = g.players[g.active], u = p.units[from];
  if (u.id === 'OP13-045') return p.hand.length <= 4;
  if (u.drewOnTurn === g.turn) return false;
  if (u.id === 'OP01-052') return p.units.some((v, i) => i && i !== from && v.rested);
  return u.id === 'ST18-003' && p.don >= 8;
}

export function legal(g, cards) {
  const p = g.players[g.actor], opp = g.players[1 - g.actor];
  const out = [];
  switch (g.phase) {
    case 'over': return [];
    case 'mulligan': return [{ type: 'keep' }, { type: 'mulligan' }];
    case 'replace': return p.units.slice(1).map((_, i) => ({ type: 'replace', from: i + 1 }));
    case 'trigger': return [{ type: 'take' }, ...effectMoves(g, cards, { type: 'trigger' }, g.trigger)];
    case 'onAttack': return [...attackOptions(g, cards, g.battle.from), { type: 'pass' }];
    case 'block': {
      const atk = opp.units[g.battle.from];
      if (atk.id !== 'ST01-012' || atk.don < 2) {
        p.units.forEach((u, from) => {
          if (!u.rested && blocker(cards[u.id])) out.push({ type: 'block', from });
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
    if (c.k === 'S' || (c.k === 'C' && !c.fx?.includes('[On Play]'))) out.push(move);
    else out.push(...effectMoves(g, cards, move, id));
  });
  p.units.forEach((u, from) => {
    if (p.ready) out.push({ type: 'attach', to: from });
    if (g.turn <= 2 || u.rested || (u.played === g.turn && !rush(u) && !cards[u.id].fx?.startsWith('[Rush]'))) return;
    opp.units.forEach((target, to) => {
      if (!to || target.rested) out.push({ type: 'attack', from, to });
    });
  });
  const leader = p.units[0];
  if (!p.used) {
    if ((leader.id === 'ST01-001' && restedDon(p)) || (leader.id === 'ST03-001' && p.don >= 4))
      out.push(...effectMoves(g, cards, { type: 'leader' }, leader.id));
    if (leader.id === 'ST02-001' && leader.rested && p.ready >= 3)
      p.hand.forEach((_, hand) => out.push({ type: 'leader', hand }));
    if (leader.id === 'ST04-001' && p.don >= 7 && opp.life.length) out.push({ type: 'leader' });
  }
  if (p.stage && !p.stage.rested) out.push(...effectMoves(g, cards, { type: 'stage' }, p.stage.id));
  return [...out, { type: 'end' }];
}

function finish(g, winner, reason) {
  g.phase = 'over';
  g.winner = winner;
  g.log.push(`Player ${winner + 1} wins. ${reason}`);
}

function draw(g, side) {
  const p = g.players[side];
  p.hand.push(p.deck.pop());
  if (!p.deck.length) finish(g, 1 - side, 'The main deck ran out.');
}

function begin(g, side) {
  g.actor = g.active = side;
  g.phase = 'main';
  g.turn++;
  const p = g.players[side];
  p.used = false;
  p.units.forEach(u => { u.don = 0; u.rested = false; });
  if (p.stage) p.stage.rested = false;
  p.ready = p.don;
  if (g.turn > 1) draw(g, side);
  if (g.phase === 'over') return;
  gain(p, g.turn === 1 ? 1 : 2);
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
  } else {
    p.trash.push(u.id);
    report(`${name} ${kind === 'ko' ? 'is K.O.’d' : 'goes to the trash'}.`);
    const active = g.players[g.active];
    if (kind === 'ko' && active.units[0].id === 'ST08-001' && restedDon(active)) {
      active.units[0].don++;
      g.log.push('The black Leader gains a rested DON!!.');
    }
  }
}

function effect(g, cards, m, id) {
  const p = g.players[g.actor], opp = g.players[1 - g.actor];
  switch (id) {
    case 'ST01-001': p.units[m.to].don++; break;
    case 'ST01-014': case 'ST01-017': p.units[m.to].bonus += 1000; break;
    case 'ST02-001':
      p.ready -= 3;
      p.trash.push(...p.hand.splice(m.hand, 1));
      p.units[0].rested = false;
      break;
    case 'ST03-001': giveBack(p, 4); remove(g, cards, m.side, m.to, 'return'); break;
    case 'ST03-009': case 'ST03-015':
      if (m.to != null) remove(g, cards, m.side, m.to, 'return');
      break;
    case 'ST04-001': giveBack(p, 7); opp.trash.push(opp.life.pop()); break;
    case 'ST04-014': draw(g, g.actor); gain(p, 1); break;
    case 'ST04-015':
      if (m.to != null) remove(g, cards, m.side, m.to, 'ko');
      gain(p, 1);
      break;
    case 'ST04-017': gain(p, 1, false); break;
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

function deploy(g, cards, m, id) {
  const p = g.players[g.actor], c = cards[id];
  if (c.k === 'S') {
    if (p.stage) p.trash.push(p.stage.id);
    p.stage = unit(id, g.turn);
  } else if (id === 'ST09-009' && m.type === 'trigger') {
    // Omusubi's Trigger puts it in hand instead of playing it.
    p.hand.push(id);
    effect(g, cards, m, id);
  } else if (c.k === 'C') {
    if (p.units.length === 6) {
      g.pending = { move: m, id };
      g.phase = 'replace';
      return;
    }
    p.units.push(unit(id, g.turn));
    effect(g, cards, m, id);
  } else {
    p.trash.push(id);
    effect(g, cards, m, id);
  }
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
    else remove(g, cards, side, to, 'ko');
  } else if (!p.life.length) finish(g, g.active, 'The Leader took damage at zero Life.');
  else {
    const id = p.life.pop();
    g.log.push(`Player ${side + 1} loses 1 Life. ${p.life.length} left.`);
    if (cards[id].tr) {
      g.trigger = id;
      g.actor = side;
      g.phase = 'trigger';
    } else p.hand.push(id);
  }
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
  if (drawsOnAttack(g, g.battle.from)) {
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
  switch (source.id) {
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
    case 'pass':
      if (g.phase === 'onAttack') {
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
      if (id === 'ST04-016') giveBack(p, 1);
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
      if (g.phase !== 'replace') g.actor = g.active;
      break;
    }
    case 'end':
      for (const player of g.players) for (const u of player.units) {
        u.bonus = 0;
        u.costDown = 0;
      }
      for (const u of p.units) if (u.id === 'ST02-013' && u.don) u.rested = false;
      begin(g, 1 - side);
      break;
  }
}
