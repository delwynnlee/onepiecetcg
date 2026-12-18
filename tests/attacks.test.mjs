import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decks } from '../arena/decks.mjs';
import { create, legal, apply, power, restedDon, fieldCost } from '../arena/engine.mjs';

const data = JSON.parse(readFileSync(new URL('../data/cards.json', import.meta.url)));
const cards = Object.fromEntries(data.cards.map(c => [c.id, c]));

function move(g, type, fields = {}) {
  const action = legal(g, cards).find(m =>
    m.type === type && Object.entries(fields).every(([k, v]) => m[k] === v));
  assert.ok(action, `Missing ${type} ${JSON.stringify(fields)} during ${g.phase}`);
  apply(g, cards, action);
}

// Play the attacker and opposing crew on consecutive turns. Leave the defender
// without a hand so only Blockers interrupt the battle after the ability.
function board(attacker, ...crew) {
  const deck = decks.find(d => cards[d.leader].col === cards[attacker].col);
  const g = create([deck, decks[0]], cards, 42);
  move(g, 'keep');
  move(g, 'keep');
  while (g.turn < 7) move(g, 'end');
  const [you, rival] = g.players;
  you.hand = [attacker];
  move(g, 'play', { hand: 0 });
  move(g, 'end');
  rival.hand = [...crew];
  for (const id of crew) move(g, 'play', { hand: rival.hand.indexOf(id) });
  move(g, 'end');
  rival.life = Array(5).fill('ST01-003');
  return g;
}

test('Nami shows the revealed card, moves it to the bottom and boosts only on a qualifying reveal', () => {
  for (const [id, expected] of [['ST01-010', 6000], ['ST01-008', 3000], ['ST01-014', 3000]]) {
    const g = board('OP04-011');
    const [you, rival] = g.players;
    you.deck = ['ST01-003', id];
    move(g, 'attack', { from: 1, to: 0 });
    assert.deepEqual(you.deck, [id, 'ST01-003']);
    assert.ok(g.attackEffect.includes(cards[id].n));
    assert.equal(power(g, cards, 0, 1), expected);
    assert.equal(rival.life.length, expected === 6000 ? 4 : 5);
    move(g, 'end');
    assert.ok(!g.attackEffect);
    assert.equal(power(g, cards, 0, 1), 3000);
  }
});

test('Brook can boost the current hit using only rested DON!!', () => {
  const g = board('ST21-012');
  const unspent = structuredClone(g);
  move(unspent, 'attack', { from: 1, to: 0 });
  assert.equal(unspent.phase, 'main');
  assert.equal(unspent.players[1].life.length, 5);
  const [you, rival] = g.players;
  you.hand = ['ST01-004'];
  move(g, 'play', { hand: 0 });
  move(g, 'attack', { from: 1, to: 0 });
  assert.equal(g.phase, 'onAttack');
  assert.equal(g.actor, 0);
  const effects = legal(g, cards).filter(m => m.type === 'effect');
  assert.ok(effects.every(m => m.side === 0));
  assert.deepEqual(effects.filter(m => m.to === 0).map(m => m.count).sort(), [1, 2]);
  move(g, 'effect', { to: 1, count: 2 });
  assert.equal(restedDon(you), 0);
  assert.equal(you.ready, 7);
  assert.equal(rival.life.length, 4);
});

test('Zoro needs an attached DON!! to rest a Blocker before it can intercept', () => {
  const g = board('ST12-008', 'ST01-006', 'ST02-013');
  const unboosted = structuredClone(g);
  move(unboosted, 'attack', { from: 1, to: 0 });
  assert.equal(unboosted.phase, 'block');
  move(g, 'attach', { to: 1 });
  move(g, 'attack', { from: 1, to: 0 });
  const declined = structuredClone(g);
  move(declined, 'pass');
  assert.equal(declined.phase, 'block');
  assert.equal(declined.players[1].units[1].rested, false);
  assert.deepEqual(legal(g, cards).filter(m => m.type === 'effect').map(m => m.to), [1]);
  move(g, 'effect', { to: 1 });
  assert.equal(g.phase, 'block');
  assert.equal(g.actor, 1);
  assert.deepEqual(legal(g, cards).filter(m => m.type === 'block').map(m => m.from), [2]);
});

test('Usopp uses opposing Life as the cost limit both on play and when attacking', () => {
  const g = board('ST29-002', 'ST01-008', 'ST01-010', 'ST01-003');
  g.players[1].life.length = 3;
  g.players[0].hand = ['ST29-002'];
  assert.ok(!legal(g, cards).some(m => m.type === 'play' && m.to === 2));
  move(g, 'play', { hand: 0, to: 1 });
  assert.ok(g.players[1].units[1].rested);
  move(g, 'attack', { from: 1, to: 0 });
  assert.deepEqual(legal(g, cards).filter(m => m.type === 'effect').map(m => m.to), [3]);
  move(g, 'effect', { to: 3 });
  assert.ok(g.players[1].units[3].rested);
});

test('Weevil returns a friendly or opposing Character and preserves the original battle target', () => {
  const g = board('OP08-042', 'ST01-003', 'ST01-008');
  const [you, rival] = g.players;
  you.hand = ['ST03-006'];
  move(g, 'play', { hand: 0 });
  move(g, 'attach', { to: 1 });
  rival.units[2].rested = true;
  move(g, 'attack', { from: 1, to: 2 });
  assert.ok(legal(g, cards).some(m => m.type === 'effect' && m.side === 0 && m.to === 2));
  move(g, 'effect', { side: 1, to: 1 });
  assert.deepEqual(rival.hand, ['ST01-003']);
  // Karoo is now in hand and available as a Counter against Weevil.
  assert.equal(g.phase, 'counter');
  assert.equal(g.battle.to, 1);
  move(g, 'pass');
  assert.deepEqual(rival.trash, ['ST01-008']);
  assert.equal(g.phase, 'main');
});

test('Fuza only removes at low Life and removing the attack target cancels the battle', () => {
  const g = board('OP07-106', 'ST01-008', 'ST01-010');
  g.players[1].units[1].rested = true;
  move(g, 'attach', { to: 1 });
  const highLife = structuredClone(g);
  highLife.players[0].life.length = 2;
  move(highLife, 'attack', { from: 1, to: 1 });
  assert.equal(highLife.phase, 'main');
  g.players[0].life.length = 1;
  move(g, 'attack', { from: 1, to: 1 });
  assert.deepEqual(legal(g, cards).filter(m => m.type === 'effect').map(m => m.to), [1]);
  move(g, 'effect', { side: 1, to: 1 });
  assert.equal(g.battle, null);
  assert.equal(g.actor, 0);
  assert.equal(g.phase, 'main');
  assert.equal(g.players[1].life.length, 5);
  assert.deepEqual(g.players[1].trash, ['ST01-008']);
});

test('Sengoku and Tashigi bring a target into removal range only for this turn', () => {
  for (const [id, reduced] of [['ST06-005', 1], ['OP02-105', 2]]) {
    const g = board(id, 'ST01-012');
    g.players[0].hand = ['ST08-015'];
    const canRemove = () => legal(g, cards).some(m => m.type === 'play' && m.to === 1);
    assert.ok(!canRemove());
    if (id === 'OP02-105') move(g, 'attach', { to: 1 });
    move(g, 'attack', { from: 1, to: 0 });
    move(g, 'effect', { side: 1, to: 1 });
    assert.equal(fieldCost(cards, g.players[1].units[1]), reduced);
    assert.ok(canRemove());
    move(g, 'end');
    assert.equal(fieldCost(cards, g.players[1].units[1]), 5);
  }
});

test('draw and DON!! effects check their thresholds at attack declaration', () => {
  for (const [id, setup, active, inactive] of [
    ['OP13-045', (p, n) => { p.hand = Array(n).fill('ST03-006'); }, 4, 5],
    ['ST18-003', (p, n) => { p.ready = p.don = n; }, 8, 7],
    ['OP05-067', (p, n) => { p.life.length = n; }, 3, 4],
  ]) {
    for (const n of [active, inactive]) {
      const g = board(id);
      const p = g.players[0];
      setup(p, n);
      const before = p.hand.length;
      move(g, 'attack', { from: 1, to: 0 });
      if (id === 'OP05-067') {
        const total = n === active ? 10 : 9;
        assert.deepEqual([p.don, p.ready], [total, total]);
      } else assert.equal(p.hand.length, before + Number(n === active));
    }
  }
});

test('Raizo counts itself and other rested Characters, excluding the Leader', () => {
  const g = board('OP01-052');
  const p = g.players[0];
  move(g, 'attack', { from: 0, to: 0 });
  const alone = structuredClone(g);
  move(alone, 'attack', { from: 1, to: 0 });
  assert.equal(alone.players[0].hand.length, p.hand.length);
  p.hand = ['ST02-011'];
  move(g, 'play', { hand: 0 });
  p.units[2].rested = true;
  move(g, 'attack', { from: 1, to: 0 });
  assert.equal(p.hand.length, 1);
});

test('drawing the final card on attack ends the game before a Blocker can respond', () => {
  const g = board('OP13-045', 'ST01-006');
  g.players[0].deck = ['ST03-006'];
  move(g, 'attack', { from: 1, to: 0 });
  assert.equal(g.phase, 'over');
  assert.equal(g.winner, 1);
  assert.equal(g.battle, null);
  assert.deepEqual(legal(g, cards), []);
});
