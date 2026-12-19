import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decks } from '../arena/decks.mjs';
import { apply, create, legal } from '../arena/engine.mjs';
import { choose } from '../arena/ai.mjs';
import { think, simulateBatch } from '../arena/think.mjs';

const data = JSON.parse(readFileSync(new URL('../data/cards.json', import.meta.url)));
const cards = Object.fromEntries(data.cards.map(c => [c.id, c]));
const styles = ['raider', 'admiral', 'merchant', 'fortress', 'duelist', 'emperor'];
const pair = [decks[0], decks[3]];
const unit = (id, rested = false) => ({ id, played: 3, don: 0, bonus: 0, rested });
const decide = (game, rival) => choose(game, cards, legal(game, cards), true, rival);

function board(ready = 0) {
  const game = create(pair, cards, 42);
  Object.assign(game, { turn: 7, phase: 'main' });
  for (const p of game.players) {
    Object.assign(p, { ready: 0, don: 7, hand: [], life: ['ST04-017', 'ST04-017'] });
  }
  game.players[0].ready = ready;
  game.players[0].used = true;
  return game;
}

test('rival tactics differ by attack target, resource use and public board pressure', () => {
  const g = board();
  const [me, foe] = g.players;
  foe.units.push(unit('ST04-007', true));
  assert.equal(decide(g, 'raider').to, 0);
  assert.equal(decide(g, 'admiral').to, 1);
  assert.equal(decide(g, 'emperor').to, 0);
  foe.units.push(unit('ST04-007', true));
  assert.equal(decide(g, 'emperor').to, 1);

  me.units[0] = unit('ST04-001', true);
  me.ready = me.don = 4;
  me.hand = ['ST04-011', 'ST04-014', 'ST04-007'];
  assert.equal(decide(g, 'fortress').hand, 0);
  assert.equal(decide(g, 'merchant').hand, 1);

  const duel = board(2);
  duel.players[0].hand = ['ST01-004'];
  duel.players[1].hand = ['ST04-017', 'ST04-017'];
  duel.players[1].ready = 1;
  assert.equal(decide(duel, 'duelist').type, 'attach');
  assert.notEqual(decide(duel, 'merchant').type, 'attach');
});

test('changes to hidden cards and the shuffle state never alter rival choices', () => {
  const g = board(5);
  g.players[0].units.push(unit('OP04-011'), unit('ST21-012'));
  g.players[0].hand = ['ST01-012', 'ST01-006'];
  g.players[1].hand = ['ST04-011', 'ST04-016'];
  g.players[1].units.push(unit('ST04-011'), unit('ST04-007', true));
  const masked = structuredClone(g);
  masked.players[1].hand.fill('hidden');
  for (const p of masked.players) {
    p.life.fill('hidden');
    p.deck.fill('hidden');
  }
  masked.rng = 0;
  for (const rival of styles) assert.deepEqual(decide(masked, rival), decide(g, rival));
});

test('planner uses one ready DON!! and two spent DON!! to threaten two hits', () => {
  for (const rival of styles) {
    const g = board(1);
    const [me, foe] = g.players;
    me.units[0].rested = true;
    me.units.push(unit('ST21-012'), unit('ST01-003'));
    me.don = 3;
    foe.life.length = 1;
    for (const type of ['attach', 'attack', 'effect', 'attack']) {
      const move = decide(g, rival);
      assert.equal(move.type, type, rival);
      apply(g, cards, move);
    }
    assert.equal(g.winner, 0);
  }
});

test('planner funds removal of a Blocker and two Leader attacks with four DON!!', () => {
  const g = board(4);
  const [me, foe] = g.players;
  me.used = false;
  me.units = [unit('ST02-001'), unit('ST12-008')];
  me.hand = ['ST02-012'];
  foe.units.push(unit('ST04-011'));
  for (const type of ['attach', 'attack', 'effect', 'attack', 'leader', 'attack']) {
    const move = decide(g, 'duelist');
    assert.equal(move.type, type);
    apply(g, cards, move);
  }
  assert.equal(g.winner, 0);
});

test('hard defense saves the only Blocker for the larger of two lethal attacks', () => {
  const g = board(1);
  const [me, foe] = g.players;
  me.life.length = 0;
  me.units.push(unit('ST01-006'));
  me.hand = ['ST01-014'];
  foe.units.push(unit('ST04-012'));
  foe.units[0].rested = true;
  g.active = 1;
  g.phase = 'block';
  g.battle = { from: 0, to: 0, counter: 0 };
  const pass = decide(g, 'fortress');
  assert.equal(pass.type, 'pass');
  apply(g, cards, pass);
  assert.equal(decide(g, 'fortress').type, 'counter');
});

test('worker fallback returns legal indices and independent, replayable batches', async () => {
  const g = board(4);
  g.players[0].hand.push('OP01-025');
  assert.deepEqual(legal(g, cards)[await think(g, cards, true, 'merchant')], decide(g, 'merchant'));
  const records = styles.map((rival, seed) => ({ pair, seed, rival, hard: true, actions: [] }));
  const results = await simulateBatch(records, cards);
  assert.equal(results.length, records.length);
  assert.ok(records.every(record => record.actions.length === 0));
  for (const { seed, actions, winner, turn } of results) {
    const replay = create(pair, cards, seed);
    for (const index of actions) apply(replay, cards, legal(replay, cards)[index]);
    assert.equal(replay.phase, 'over');
    assert.equal(replay.winner, winner);
    assert.equal(replay.turn, turn);
  }
});

test('AI makes a search choice from the revealed cards without looking further into the deck', () => {
  const g = board(2);
  const p = g.players[0];
  p.units[0] = unit('ST08-001', true);
  p.hand = ['OP03-089'];
  p.deck = ['hidden', 'ST01-003', 'ST06-005', 'OP03-089'];
  apply(g, cards, decide(g, 'merchant'));
  assert.equal(g.phase, 'search');
  const take = decide(g, 'merchant');
  assert.equal(take.type, 'search');
  apply(g, cards, take);
  assert.deepEqual(p.hand, ['ST06-005']);
  assert.deepEqual(p.deck, ['hidden']);
});
