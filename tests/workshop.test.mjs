import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decks, poolFor } from '../arena/decks.mjs';
import { loadPracticeDeck, playableIds, preferredPrints } from '../workshop.mjs';

const data = JSON.parse(readFileSync(new URL('../data/cards.json', import.meta.url)));
const cards = Object.fromEntries(data.cards.map(c => [c.id, c]));

test('the Arena catalog filter and practice deck editor use the same card pool', () => {
  const found = playableIds(cards);
  for (const d of decks) {
    assert.ok(found.has(d.leader));
    for (const id of poolFor(d.leader, cards)) assert.ok(found.has(id));
  }
  assert.ok(data.cards.some(c => !found.has(c.id)));
});

test('preferred prints must belong to their selected base cards', () => {
  const deck = decks[0];
  const [, id] = deck.cards.find(([,id]) => cards[id].p.length > 1);
  const print = cards[id].p[1][0];
  const preferred = { [id]: print, [deck.leader]: print, [decks[1].leader]: decks[1].leader };
  assert.deepEqual(preferredPrints({ ...deck, preferred }, cards), { [id]: print });
});

test('opening a named practice deck validates its 50 cards and never edits the stock list', () => {
  const stock = decks[0];
  const snapshot = structuredClone(stock);
  const draft = { uid: 'abc-1', leader: stock.leader, cards: structuredClone(stock.cards), name: 'My crew' };
  const key = 'logpose.workshop.v1';
  const restore = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {configurable: true, value: {
    getItem: item => item === key ? JSON.stringify([draft]) : null,
  }});
  try {
    const deck = loadPracticeDeck(draft.uid, cards);
    assert.equal(deck.id, stock.id);
    assert.equal(deck.name, draft.name);
    assert.equal(deck.custom, true);
    assert.deepEqual(deck.cards, draft.cards);
    deck.cards[0][0] = 0;
    assert.deepEqual(stock, snapshot);
    assert.throws(() => loadPracticeDeck('missing', cards));
    draft.cards[0][0]--;
    assert.throws(() => loadPracticeDeck(draft.uid, cards), /50/);
    draft.cards.push([1, draft.cards[0][1]]);
    assert.throws(() => loadPracticeDeck(draft.uid, cards));
  } finally {
    if (restore) Object.defineProperty(globalThis, 'localStorage', restore);
    else delete globalThis.localStorage;
  }
});
