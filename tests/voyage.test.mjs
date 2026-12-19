import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decks, validateDeck } from '../arena/decks.mjs';
import { dailySeed, startVoyage, offers, routes, upgrades, transition } from '../arena/voyage.mjs';

const data = JSON.parse(readFileSync(new URL('../data/cards.json', import.meta.url)));
const cards = Object.fromEntries(data.cards.map(c => [c.id, c]));
const step = (run, type, index) => transition(run, { type, index }, cards);
const result = (run, won) => transition(run, { type: 'result', won }, cards);
const reload = run => JSON.parse(JSON.stringify(run));
const idsIn = deck => deck.cards.flatMap(([count, id]) => Array(count).fill(id));

function draft(seed, index = 0) {
  let run = step(startVoyage(seed), 'leader', index);
  for (let i = 0; i < 10; i++) run = step(run, 'pick', (seed + i) % 3);
  return run;
}

test('daily voyages agree across time zones, reloads, and harmless previews', () => {
  const today = dailySeed(new Date('2026-04-04T23:59:59Z'));
  assert.equal(today, dailySeed(new Date('2026-04-05T01:59:59+02:00')));
  assert.notEqual(today, dailySeed(new Date('2026-04-05T00:00:00Z')));
  let a = startVoyage(today, true), b = startVoyage(today, true);
  assert.equal(a.daily, true);
  for (const type of ['leader', ...Array(10).fill('pick'), 'sail']) {
    const snapshot = reload(a);
    routes(a, cards, 5);
    offers(a, cards);
    const next = step(a, type, 1);
    assert.deepEqual(a, snapshot);
    a = next;
    b = step(reload(b), type, 1);
    assert.deepEqual(a, b);
  }
  assert.deepEqual(result(a, true), result(reload(a), true));
});

test('every supported Leader can complete a ten-round draft with legal and distinct offers', () => {
  // Sample every Leader directly as well as the actual random offer flow.
  for (const { leader } of decks) {
    const opening = startVoyage(decks.findIndex(d => d.leader === leader));
    assert.equal(new Set(opening.leaderChoices).size, 3);
    let run = step({ ...opening, leaderChoices: [leader] }, 'leader', 0);
    for (let i = 0; i < 10; i++) {
      assert.equal(run.phase, 'draft');
      assert.equal(run.picks.length, i);
      assert.equal(run.deck, null);
      const options = offers(run, cards);
      assert.equal(options.length, 3);
      assert.equal(new Set(options.map(p => p.ids.slice().sort().join())).size, 3);
      const previous = run.picks.flatMap(p => p.ids);
      for (const { ids } of options) {
        assert.equal(ids.length, 5);
        for (const id of ids) {
          assert.ok(cards[leader].col.includes(cards[id].col));
          assert.ok([...previous, ...ids].filter(x => x === id).length <= 4);
        }
      }
      run = step(run, 'pick', i % 3);
    }
    assert.equal(run.phase, 'map');
    assert.equal(run.deck.leader, leader);
    assert.equal(run.picks.length, 10);
    assert.deepEqual(idsIn(run.deck).sort(), run.picks.flatMap(p => p.ids).sort());
    validateDeck(run.deck, cards);
    assert.deepEqual(offers(run, cards), []);
  }
});

test('the first pick teaches a real combo and conditional Leaders get crew support', () => {
  const draftFor = leader => step({ ...startVoyage(12), leaderChoices: [leader] }, 'leader', 0);
  const red = offers(draftFor('ST01-001'), cards);
  const pair = red.find(p => p.name === 'All hands' || p.name === 'Lookout');
  const expected = pair.name === 'All hands' ? ['ST21-012', 'ST01-003'] : ['OP04-011', 'ST01-010'];
  assert.ok(expected.every(id => pair.ids.includes(id)));
  const second = step(draftFor('OP08-021'), 'pick', 0);
  const support = offers(second, cards).find(p => p.name === 'Captain’s choice');
  assert.ok(support.ids.some(id => cards[id].ty.includes('Minks')));
});

test('branching chart reaches all three bosses, ports and rival styles with reproducible encounters', () => {
  const encountered = new Set(), traded = new Set();
  for (let seed = 0; seed < 30; seed++) {
    let run = draft(seed, seed % 3);
    const preview = Array.from({ length: 6 }, (_, i) => routes(run, cards, i));
    assert.equal(new Set(preview.flat().map(r => r.deck.leader)).size, 9);
    for (let wins = 0; wins < 6; wins++) {
      const choices = routes(run, cards);
      const boss = wins % 2 === 1;
      assert.equal(run.phase, 'map');
      assert.equal(run.wins, wins);
      assert.deepEqual(choices, preview[wins]);
      assert.equal(choices.length, boss ? 1 : 2);
      assert.equal(new Set(choices.map(c => c.port)).size, choices.length);
      assert.equal(new Set(choices.map(c => c.rival)).size, choices.length);
      const index = seed % choices.length;
      run = step(run, 'sail', index);
      assert.equal(run.phase, 'battle');
      assert.deepEqual(run.encounter, choices[index]);
      assert.equal(run.encounter.boss, boss);
      assert.equal(run.encounter.hard, wins >= 2);
      validateDeck(run.encounter.deck, cards);
      encountered.add(run.encounter.rival);
      const loss = result(run, false);
      assert.equal(loss.phase, 'lost');
      assert.equal(loss.history.at(-1).won, false);
      assert.equal(loss.wins, wins);
      assert.throws(() => step(loss, 'sail', 0));
      assert.throws(() => result(loss, true));
      run = result(run, true);
      if (boss) continue;
      assert.equal(run.phase, 'port');
      const port = run.encounter.port;
      const size = { shipyard: 1, merchant: 2, training: 3 }[port];
      const choicesAtPort = upgrades(run, cards);
      assert.equal(choicesAtPort.length, 3);
      assert.equal(new Set(choicesAtPort.map(p => p.ids.slice().sort().join())).size, 3);
      assert.deepEqual(upgrades(reload(run), cards), choicesAtPort);
      const before = idsIn(run.deck);
      for (const [i, change] of choicesAtPort.entries()) {
        assert.equal(change.ids.length, size);
        assert.equal(change.remove.length, size);
        const after = before.slice();
        for (const id of change.remove) {
          assert.ok(after.includes(id));
          assert.ok(!change.ids.includes(id));
          after.splice(after.indexOf(id), 1);
        }
        const swapped = transition(run, { type: 'swap', index: i, solved: true }, cards);
        assert.equal(swapped.phase, 'map');
        validateDeck(swapped.deck, cards);
        assert.deepEqual(idsIn(swapped.deck).sort(), [...after, ...change.ids].sort());
      }
      if (port === 'training') assert.throws(() => step(run, 'swap', 0));
      const skipped = step(run, 'skip');
      assert.deepEqual(skipped.deck, run.deck);
      const swapped = transition(run, { type: 'swap', index: seed % 3, solved: true }, cards);
      assert.deepEqual(routes(skipped, cards), routes(swapped, cards));
      traded.add(port);
      run = swapped;
    }
    assert.equal(run.wins, 6);
    assert.equal(run.phase, 'won');
    assert.equal(run.encounter.rival, 'emperor');
    assert.equal(run.history.length, 6);
    assert.equal(new Set(run.history.filter(h => h.boss).map(h => h.rival)).size, 3);
    assert.deepEqual(routes(run, cards), []);
    assert.throws(() => result(run, true));
  }
  assert.deepEqual(traded, new Set(['training', 'shipyard', 'merchant']));
  assert.deepEqual(encountered, new Set(['raider', 'duelist', 'merchant', 'admiral', 'fortress', 'emperor']));
});

test('reject invalid transitions and protect battles against accidental double results', () => {
  const start = startVoyage(0);
  assert.throws(() => step(start, 'leader', 3));
  assert.throws(() => step(start, 'sail', 0));
  assert.throws(() => step(step(start, 'leader', 2), 'pick', -1));
  const battle = step(draft(2), 'sail', 0);
  assert.throws(() => step(battle, 'swap', 0));
  assert.throws(() => result(battle, 'won'));
  assert.throws(() => result(result(battle, true), true));
});
