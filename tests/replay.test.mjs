import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decks } from '../arena/decks.mjs';
import { apply, legal } from '../arena/engine.mjs';
import { version, restore, fork, actionOf } from '../arena/replay.mjs';

const catalog = JSON.parse(readFileSync(new URL('../data/cards.json', import.meta.url)));
const cards = Object.fromEntries(catalog.cards.map(c => [c.id, c]));

// Recorded with v1 at 986f641. P1 loses at zero Life with two 1,000
// Counters in hand. Neither alone nor together can stop the last attack.
const old = {
  pair: [decks[0], decks[3]], seed: 29, hard: true,
  actions: [0,0,1,0,2,0,0,0,0,2,2,0,1,1,2,0,1,0,4,5,1,1,1,0,0,1,0,2,4,2,1,0,1,0,1,3,0,14,10,0,
    2,3,0,1,2,1,0,0,2,0,2,7,4,2,0,0,1,3,2,2,3,10,2,1,0,3,1,0,1,2,0,6,2],
};

test('v1 recordings and unfinished games migrate to semantic actions without changing the result', () => {
  const { game, record } = restore(old, cards);
  assert.equal(game.phase, 'over');
  assert.equal(game.winner, 1);
  assert.equal(game.turn, 11);
  assert.equal(record.version, version);
  assert.ok(record.actions.every(action => typeof action.type === 'string'));
  assert.deepEqual(restore(JSON.parse(JSON.stringify(record)), cards).game, game);

  const frames = [];
  const save = restore({ ...old, actions: old.actions.slice(0, 27) }, cards, frames);
  assert.equal(frames.length, 28);
  assert.notEqual(save.game.phase, 'over');
  save.record.actions.push(...record.actions.slice(27));
  assert.deepEqual(restore(save.record, cards).game, game);
  assert.equal(old.actions[0], 0);
});

test('replay ignores decorative labels and rejects invalid actions or versions', () => {
  assert.deepEqual(actionOf({ type: 'effect', label: 'Suggest', to: 3 }), { type: 'effect', to: 3 });
  for (const invalid of [99, '0', {type:'keep', to:2}, {type:'attack', from:0, to:0}]) {
    assert.throws(() => restore({ ...old, actions:[invalid] }, cards), /Incompatible/);
  }
  assert.throws(() => restore({ ...old, version }, cards), /Incompatible/);
  assert.throws(() => restore({ ...old, version:version + 1 }, cards), /Unsupported/);
});

test('What if chooses a meaningful player decision, keeps the deal and can rewind without touching history', () => {
  const source = { ...old, rival: 'admiral' };
  const original = structuredClone(source);
  const result = fork(source, cards);
  assert.equal(result.game.actor, 0);
  assert.equal(result.originalResult.winner, 1);
  assert.equal(result.branch.rival, source.rival);
  assert.ok(result.game.turn < 11, 'unwinnable final Counter should be skipped');
  assert.deepEqual(restore(result.branch, cards).game, result.game);
  const actions = legal(result.game, cards);
  const move = actions.find(m => JSON.stringify(actionOf(m)) !== JSON.stringify(result.original.actions[result.index]));
  assert.ok(move);
  result.branch.actions.push(actionOf(move));
  apply(result.game, cards, move);
  assert.deepEqual(restore(result.branch, cards).game, result.game);
  assert.ok(result.earlier);
  assert.ok(fork(result.original, cards, result.index).index < result.index);
  assert.equal(fork(source, cards, result.index + 1).index, result.index);
  assert.deepEqual(source, original);
  assert.throws(() => fork({ ...source, actions: [] }, cards), /Unfinished/);
});

test('resuming a card search regenerates hidden options and validates the selected index', () => {
  const deck = decks.find(d => d.id === 'deep-justice');
  const start = {
    version, pair: [deck, decks[3]], seed: 1,
    actions: [{type:'keep'}, {type:'keep'}, {type:'end'}, {type:'play', hand:4}],
  };
  const { game, record } = restore(start, cards);
  assert.equal(game.phase, 'search');
  assert.equal(game.search.id, 'OP03-089');
  const option = legal(game, cards).find(m => m.type === 'search');
  assert.ok(option);
  record.actions.push(actionOf(option));
  assert.deepEqual(record.actions.at(-1), {type:'search', pick:option.pick});
  apply(game, cards, option);
  assert.deepEqual(restore(JSON.parse(JSON.stringify(record)), cards).game, game);
  assert.throws(() => restore({ ...start, actions:[...start.actions, {type:'search', pick:5}] }, cards));
});
