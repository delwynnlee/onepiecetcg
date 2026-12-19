import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decks, poolFor, validateDeck } from '../arena/decks.mjs';
import { onAttack, onPlay, lifeTrigger, implemented } from '../arena/abilities.mjs';
import { apply, create, fieldCost, legal, power, restedDon } from '../arena/engine.mjs';

const data = JSON.parse(readFileSync(new URL('../data/cards.json', import.meta.url)));
const cards = Object.fromEntries(data.cards.map(c => [c.id, c]));
const piece = (id, don = 0) => ({ id, don, played: 0, rested: false, bonus: 0 });

function table(leader = 'ST01-001', opponent = 'ST04-001') {
  const pair = [leader, opponent].map(id => decks.find(d => d.leader === id));
  const g = create(pair, cards, 42);
  apply(g, cards, { type: 'keep' });
  apply(g, cards, { type: 'keep' });
  g.turn = 9;
  for (const p of g.players) {
    p.ready = p.don = 10;
    p.hand = [];
    p.life = Array(3).fill('ST04-017');
  }
  return g;
}

function find(g, type, params = {}) {
  return legal(g, cards).find(m => m.type === type &&
    Object.entries(params).every(([k, v]) => m[k] === v));
}

function move(g, type, params) {
  const m = find(g, type, params);
  assert.ok(m, type + ' missing in ' + g.phase + ' ' + JSON.stringify(params));
  apply(g, cards, m);
}

test('every fleet and every draft option has a supported type, actual card and matching color', () => {
  assert.equal(new Set(decks.map(d => d.leader)).size, decks.length);
  assert.ok(decks.length >= 40);
  const all = new Set();
  for (const deck of decks) {
    validateDeck(deck, cards);
    const pool = poolFor(deck.leader, cards);
    assert.ok(pool.length >= 50);
    assert.ok(deck.cards.every(([, id]) => pool.includes(id)));
    for (const id of pool) {
      const c = cards[id];
      assert.ok(['C', 'E', 'S'].includes(c.k));
      assert.ok(cards[deck.leader].col.includes(c.col));
      if (c.k === 'C') assert.ok(Number.isFinite(c.pow), id);
      all.add(id);
    }
  }
  assert.ok(all.size + decks.length >= 600);
  for (const id of implemented) assert.ok(all.has(id) || decks.some(d => d.leader === id), id);
  assert.ok(poolFor('OP05-041', cards).includes('ST03-008'));
  assert.ok(poolFor('OP05-041', cards).includes('ST06-014'));
  assert.deepEqual(poolFor('ST01-002', cards), []);
  assert.ok(!poolFor('ST01-001', cards).includes('ST01-002'));
  assert.ok(!poolFor('OP02-071', cards).includes('ST04-017'));
});

test('all targeted abilities match printed timings and resolve against valid targets', () => {
  for (const [type, rules, timing] of [
    ['effect', onAttack, '[When Attacking]'], ['play', onPlay, '[On Play]'],
    ['trigger', lifeTrigger, '[Trigger]'],
  ]) {
    for (const [id, rule] of Object.entries(rules)) {
      assert.ok((type === 'trigger' ? cards[id].tr : cards[id].fx).includes(timing), id);
      const g = table(cards[id].k === 'L' ? id : undefined);
      const [a, b] = g.players;
      const target = piece('ST01-006', 1);
      target.bonus = -1000;
      target.costDown = 1;
      target.rested = !!rule.rested;
      b.units.push(target);
      b.ready--;
      a.units.push(piece('ST01-003'));
      if (type === 'effect') {
        const from = cards[id].k === 'L' ? 0 : a.units.length;
        if (from) a.units.push(piece(id));
        if (rule.don) {
          for (let i = 0; i < rule.don; i++) move(g, 'attach', { to: from });
        }
        move(g, 'attack', { from, to: 0 });
        assert.equal(g.phase, 'onAttack', id);
      } else if (type === 'play') {
        a.hand.push(id);
      } else {
        g.trigger = id;
        g.phase = 'trigger';
      }
      const action = find(g, type, { kind: rule.kind });
      assert.ok(action?.label && !action.label.includes('undefined'), id);
      apply(g, cards, action);
      if (type === 'effect') assert.ok(g.attackEffect, id);
      if (['return','bottom','ko','trash'].includes(rule.kind)) assert.equal(b.units.length, 1, id);
      if (rule.kind === 'lowerCost') assert.equal(target.costDown, 1 + rule.amount, id);
      if (rule.kind === 'lowerPower') assert.equal(target.bonus, -1000 - rule.amount, id);
      if (rule.kind === 'rest') assert.ok(target.rested, id);
      if (rule.kind === 'boost') assert.equal(a.units[action.to].bonus, rule.amount, id);
      if (rule.kind === 'draw') assert.equal(a.hand.length, rule.amount, id);
      if (type === 'trigger') assert.ok((rule.keep ? a.hand : a.trash).includes(id));
    }
  }
});

test('Double Attack resolves both Life triggers and replacement before returning control', () => {
  const g = table('OP06-022');
  const [a,b] = g.players;
  b.life = ['ST01-014', 'OP07-107'];
  b.units.push(...Array.from({ length: 5 }, () => piece('ST01-003')));
  move(g, 'attack', { from: 0, to: 0 });
  assert.equal(g.trigger, 'OP07-107');
  move(g, 'trigger');
  assert.equal(g.phase, 'replace');
  move(g, 'replace', { from: 2 });
  assert.equal(g.phase, 'trigger');
  assert.equal(g.actor, 1);
  assert.equal(b.hand.length, 1, 'Franky should draw only once');
  assert.equal(b.units.at(-1).id, 'OP07-107');
  move(g, 'take');
  assert.equal(g.actor, 0);
  assert.equal(g.phase, 'main');
  assert.equal(b.life.length, 0);
  assert.equal(a.units[0].rested, true);
  assert.equal(g.winner, null);
  b.life = ['ST04-017'];
  a.units.push(piece('P-028'));
  move(g, 'attack', { from: 1, to: 0 });
  if (g.phase === 'counter') move(g, 'pass');
  assert.equal(b.life.length, 0);
  assert.equal(g.winner, null);
});

test('Leader auras use live Life, DON!!, cost and turn state', () => {
  const g = table('OP01-001', 'OP01-091');
  const [a,b] = g.players;
  a.units.push(piece('ST01-003'));
  assert.equal(power(g, cards, 0, 1), 3000);
  move(g, 'attach', { to: 0 });
  assert.equal(power(g, cards, 0, 1), 4000);
  move(g, 'end');
  assert.equal(power(g, cards, 0, 1), 2000);
  b.don = 9;
  assert.equal(power(g, cards, 0, 1), 3000);
  const h = table('OP13-004');
  const [p] = h.players;
  p.life.push('ST01-003');
  p.units.push(piece('P-016'));
  assert.equal(power(h, cards, 0, 0), 4000);
  move(h, 'attach', { to: 0 });
  assert.equal(power(h, cards, 0, 0), 6000);
  p.units[1].costDown = 1;
  assert.equal(fieldCost(cards, p.units[1]), 7);
  assert.equal(power(h, cards, 0, 0), 5000);
});

test('Leader conditions and resource changes respect once-per-turn, cost and type', () => {
  const g = table('OP01-031');
  const [p] = g.players;
  p.ready = 7;
  p.hand = ['ST02-004','OP01-036','OP01-037'];
  assert.ok(!find(g, 'leader', { hand: 0 }));
  move(g, 'leader', { hand: 1 });
  assert.equal(p.ready, 9);
  assert.ok(!find(g, 'leader'));
  const h = table('OP08-021');
  h.players[1].units.push(piece('ST01-003'));
  assert.ok(!find(h, 'leader'));
  h.players[0].units.push(piece('ST02-012'));
  move(h, 'leader', { to: 1 });
  assert.ok(h.players[1].units[1].rested);
  const j = table('ST21-001');
  const [a] = j.players;
  a.ready = 4;
  a.units.push(piece('OP01-025'));
  assert.ok(!find(j, 'leader'));
  move(j, 'attach', { to: 0 });
  move(j, 'leader', { count: 2 });
  assert.equal(a.units[1].don, 2);
  assert.equal(restedDon(a), 4);
  assert.ok(!find(j, 'leader'));
});

test('DON!! return, no-effect crew and end-of-turn Leaders each fire exactly when eligible', () => {
  for (const id of ['OP06-042', 'OP02-071']) {
    const g = table(id);
    const [p] = g.players;
    p.hand = ['ST04-006','ST04-006'];
    move(g, 'play', { hand: 0, kind: 'draw' });
    move(g, 'play', { hand: 0, kind: 'draw' });
    assert.equal(p.hand.length, id === 'OP06-042' ? 3 : 2);
    assert.equal(p.units[0].bonus, id === 'OP02-071' ? 1000 : 0);
    assert.equal(p.don, 8);
  }
  const g = table('OP02-026');
  const [p] = g.players;
  p.hand = ['ST03-006','ST03-006'];
  move(g, 'play', { hand: 0 });
  assert.equal(p.ready, 10);
  move(g, 'play', { hand: 0 });
  assert.equal(p.ready, 8);
  for (const id of ['OP04-019','OP02-001','OP02-049']) {
    const h = table(id);
    h.players[0].ready = 1;
    move(h, 'end');
    const a = h.players[0];
    if (id === 'OP04-019') assert.equal(a.ready, 3);
    if (id === 'OP02-001') assert.equal(a.life.length, 2);
    if (id === 'OP02-049') assert.equal(a.hand.length, 2);
  }
});

test('search remains private until choice and resolves correctly after a full field', () => {
  const g = table('OP05-041');
  const [p] = g.players;
  p.hand = ['OP03-089'];
  p.deck = ['ST06-003', 'OP03-089', 'ST03-006', 'ST06-014'];
  p.units.push(...Array.from({ length: 5 }, () => piece('ST06-007')));
  assert.ok(!g.search);
  move(g, 'play', { hand: 0 });
  assert.equal(g.phase, 'replace');
  assert.ok(!g.search);
  move(g, 'replace', { from: 2 });
  assert.equal(g.phase, 'search');
  assert.deepEqual(g.search.look, ['ST06-014','ST03-006','OP03-089']);
  assert.ok(!g.log.join(' ').includes('Shockwave'));
  assert.deepEqual(legal(g, cards).map(m => m.pick), [0, undefined]);
  const declined = structuredClone(g);
  move(declined, 'pass');
  assert.equal(declined.players[0].hand.length, 0);
  assert.equal(declined.players[0].trash.length, 4);
  move(g, 'search', { pick: 0 });
  assert.ok(!g.search);
  assert.deepEqual(p.hand, ['ST06-014']);
  assert.deepEqual(p.deck, ['ST06-003']);
  assert.deepEqual(p.trash, ['ST06-007','ST03-006','OP03-089']);
  assert.match(g.log.join(' '), /Shockwave/);
  assert.equal(g.phase, 'main');
});

test('search handles short decks and only takes eligible groups', () => {
  for (const [card, found] of [['OP04-092', 'OP04-089'], ['OP17-080', 'OP17-089'], ['OP17-089', 'OP17-080']]) {
    const g = table('OP05-041');
    const [p] = g.players;
    p.hand = [card];
    p.deck = [found, 'ST03-006'];
    move(g, 'play', { hand: 0 });
    assert.equal(g.search.look.length, 2);
    assert.ok(!find(g, 'search', { pick: 0 }));
    move(g, 'search', { pick: 1 });
    assert.deepEqual(p.hand, [found]);
    assert.equal(g.phase, 'over');
    assert.equal(g.winner, 1);
  }
});

test('automatic optional draws avoid deck-out while mandatory draws still resolve', () => {
  for (const leader of ['OP01-062', 'OP07-038']) {
    const g = table(leader);
    const [a, b] = g.players;
    a.hand = ['ST03-015', 'OP07-054'];
    a.deck = ['ST03-006'];
    b.units.push(piece('ST01-006'));
    move(g, 'attach', { to: 0 });
    move(g, 'play', { hand: 0, side: 1, to: 1 });
    assert.equal(g.phase, 'main');
    assert.equal(a.deck.length, 1);
    move(g, 'play', { hand: 0 });
    assert.equal(g.winner, 1);
  }
});

test('on-play, on-attack and K.O. timing interact without leaking power across turns', () => {
  const g = table('OP07-038');
  const [a, b] = g.players;
  a.hand = ['ST03-014','ST03-014'];
  b.units.push(piece('ST01-006'),piece('ST01-006'));
  move(g, 'play', { hand: 0, side: 1, to: 1 });
  assert.equal(a.hand.length, 2);
  move(g, 'play', { hand: 0, side: 1, to: 1 });
  assert.equal(a.hand.length, 1);
  const h = table('OP01-061');
  const [p, q] = h.players;
  p.don = 6;
  p.ready = 5; // Return the spent DON!!, preserving the one on the Leader.
  p.units.push(piece('ST34-005'));
  q.units.push(piece('EB05-022'));
  move(h, 'attach', { to: 0 });
  move(h, 'attack', { from: 1, to: 0 });
  move(h, 'effect', { to: 1 });
  assert.equal(q.hand.length, 2);
  assert.equal(p.don, 6);
  assert.ok(p.used);
  assert.equal(q.units.length, 1);
});

test('unblockable, attacking active Characters and protection in battle are distinct', () => {
  const g = table('OP06-022');
  const [a,b] = g.players;
  b.units.push(piece('ST01-006'), piece('OP03-079', 1));
  b.ready--;
  a.units.push(piece('OP18-098'));
  move(g, 'attack', { from: 1, to: 0 });
  assert.equal(b.life.length, 2);
  const h = table();
  h.players[1].units.push(piece('OP03-079', 1));
  h.players[0].units.push(piece('OP01-021'));
  assert.ok(!find(h, 'attack', { from: 1, to: 1 }));
  move(h, 'attach', { to: 1 });
  move(h, 'attack', { from: 1, to: 1 });
  assert.equal(h.players[1].units.length, 2);
  assert.ok(h.log.at(-1).includes('survives'));
});

test('bottom searches reveal only a match and preserve the entire chosen order across each pick', () => {
  const g = table('ST01-001');
  const [p] = g.players;
  p.hand = ['OP01-016'];
  p.deck = ['P-016','OP01-016','OP01-025','OP04-011','ST01-006','ST01-014'];
  move(g, 'play', { hand: 0 });
  assert.deepEqual(g.search.look, ['ST01-014','ST01-006','OP04-011','OP01-025','OP01-016']);
  assert.ok(!find(g, 'search', { pick: 2 })); // Different Nami number, same excluded name.
  assert.ok(!find(g, 'search', { pick: 4 }));
  const passed = structuredClone(g);
  move(passed, 'pass');
  move(passed, 'pass');
  assert.deepEqual(passed.players[0].deck, ['OP01-016','OP01-025','OP04-011','ST01-006','ST01-014','P-016']);
  move(g, 'search', { pick: 1 });
  assert.deepEqual(p.hand, ['ST01-006']);
  assert.ok(g.search.order);
  move(g, 'search', { pick: 2 }); // Zoro first
  move(g, 'search', { pick: 2 }); // Then Nami
  move(g, 'pass');
  assert.equal(g.phase, 'main');
  assert.deepEqual(p.deck, ['OP04-011','ST01-014','OP01-016','OP01-025','P-016']);
  assert.equal(p.trash.length, 0);
});

test('Blackbeard negates On Play for both players and the opposing restriction expires', () => {
  const g = table('OP09-081','ST03-001');
  const [a,b] = g.players;
  a.hand = ['OP03-089','ST06-003'];
  b.hand = ['EB01-023','EB01-023'];
  move(g, 'play', { hand: 0 });
  assert.equal(g.phase, 'main');
  assert.ok(!g.search);
  move(g, 'leader', { kind: 'negate' });
  move(g, 'end');
  move(g, 'play', { hand: 0 });
  assert.equal(b.hand.length, 2);
  move(g, 'end');
  move(g, 'end');
  move(g, 'play', { hand: 0 });
  assert.equal(b.hand.length, 3);
});

test('borrowed attack readies immediately and skips exactly one Refresh', () => {
  const g = table('OP18-022');
  const [a] = g.players;
  for (let i = 0; i < 3; i++) move(g, 'attach', { to: 0 });
  move(g, 'attack', { from: 0, to: 0 });
  move(g, 'effect', { kind: 'ready' });
  assert.equal(a.units[0].rested, false);
  move(g, 'attack', { from: 0, to: 0 });
  assert.equal(g.phase, 'main');
  move(g, 'end');
  move(g, 'end');
  assert.equal(a.units[0].rested, true);
  assert.equal(a.units[0].don, 0);
  move(g, 'end');
  move(g, 'end');
  assert.equal(a.units[0].rested, false);
});

test('Leader-granted Blocker depends on live cost and an Elbaph Leader', () => {
  const g = table('ST01-001','OP17-079');
  const [a,b] = g.players;
  move(g, 'end');
  b.hand = ['OP17-094'];
  move(g, 'play', { hand: 0 });
  assert.equal(fieldCost(cards, b.units[1]), 13);
  move(g, 'end');
  a.hand = [];
  const weakened = structuredClone(g);
  weakened.players[1].units[1].costDown = 2;
  move(weakened, 'attack', { from: 0, to: 0 });
  assert.equal(weakened.phase, 'main');
  move(g, 'attack', { from: 0, to: 0 });
  assert.ok(find(g, 'block', { from: 1 }));
});

test('Rush, type bonuses and attack eligibility use the actual card text', () => {
  const g = table('PRB01-001');
  g.players[0].hand = ['OP04-011','OP01-016'];
  move(g, 'play', { hand: 0 });
  move(g, 'play', { hand: 0 });
  move(g, 'pass');
  move(g, 'pass');
  assert.ok(!find(g, 'leader', { to: 2 }));
  assert.ok(!find(g, 'attack', { from: 1 }));
  move(g, 'leader', { to: 1 });
  assert.ok(find(g, 'attack', { from: 1 }));
  const h = table('OP18-001');
  h.players[0].hand = ['ST01-003','OP04-011'];
  move(h, 'play', { hand: 0 });
  move(h, 'play', { hand: 0 });
  assert.ok(find(h, 'attack', { from: 1 }));
  assert.ok(!find(h, 'attack', { from: 2 }));
  assert.equal(power(h, cards, 0, 1), 4000);
});

test('late-game Leader choices apply their costs, effects and caps', () => {
  const g = table('ST22-001');
  const [a] = g.players;
  a.hand = ['ST22-009','ST03-006'];
  const top = a.deck.at(-1);
  assert.ok(!find(g, 'leader', { hand: 1 }));
  move(g, 'leader', { hand: 0 });
  assert.equal(a.deck.at(-1), 'ST22-009');
  assert.ok(a.hand.includes(top));
  const h = table('OP02-093');
  h.players[1].units.push(piece('ST01-006'));
  move(h, 'attach', { to: 0 });
  move(h, 'leader', { to: 1 });
  assert.equal(fieldCost(cards, h.players[1].units[1]), 0);
  assert.equal(power(h, cards, 0, 0), 7000);
  const j = table('ST05-001');
  j.players[0].units.push(piece('ST05-002'), piece('ST04-007'));
  move(j, 'leader');
  assert.equal(j.players[0].don, 7);
  assert.equal(j.players[0].units[1].bonus, 2000);
  assert.equal(j.players[0].units[2].bonus, 0);
});
