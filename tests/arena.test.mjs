import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decks, validateDeck } from '../arena/decks.mjs';
import { create, legal, apply, power } from '../arena/engine.mjs';
import { choose } from '../arena/ai.mjs';
import { basics, donStart, lastStep } from '../arena/basics.mjs';
import { tutorialTable } from '../arena/views.mjs';
import { tutorial } from '../arena/tutorial.mjs';

const data = JSON.parse(readFileSync(new URL('../data/cards.json', import.meta.url), 'utf8'));
const cards = Object.fromEntries(data.cards.map(c => [c.id, c]));
const red = decks.find(d => d.leader === 'ST01-001');

function find(g, type, args = {}) {
  return legal(g, cards).find(m => m.type === type && Object.keys(args).every(k => m[k] === args[k]));
}

function move(g, type, args) {
  const m = find(g, type, args);
  assert.ok(m, `No legal ${type} ${JSON.stringify(args)} in ${g.phase} on turn ${g.turn}`);
  apply(g, cards, m);
}

function start(turn = 1, opponent = red) {
  const g = create([red, opponent], cards, 42, 0);
  move(g, 'keep');
  move(g, 'keep');
  for (let i = 1; i < turn; i++) move(g, 'end');
  return g;
}

test('practice lists and edited decks obey pool, color, size and combined copy limits', () => {
  for (const deck of decks) validateDeck(deck, cards);
  const [, id] = red.cards.find(([count]) => count === 4);
  const other = red.cards.find(([, c]) => c !== id);
  const reassign = card => red.cards.map(row => row === other ? [row[0], card] : row);
  for (const list of [red.cards.slice(1), reassign(id), reassign('ST02-004'), reassign('ST01-002')]) {
    assert.throws(() => validateDeck({ ...red, cards: list }, cards));
  }
});

test('starting player chooses first, can mulligan only once and skips their first draw', () => {
  const g = create([red, red], cards, 1, 1);
  const [second, first] = g.players;
  assert.equal(g.actor, 1);
  const initial = [...first.hand];
  move(g, 'mulligan');
  assert.notDeepEqual(first.hand, initial);
  assert.equal(g.actor, 0);
  move(g, 'keep');
  assert.equal(g.active, 1);
  assert.deepEqual([first.hand.length, first.life.length, first.deck.length, first.ready], [5, 5, 40, 1]);
  assert.ok(!find(g, 'mulligan') && !find(g, 'attack'));
  move(g, 'end');
  assert.deepEqual([second.hand.length, second.life.length, second.deck.length, second.ready], [6, 5, 39, 2]);
  assert.ok(!find(g, 'attack'));
});

test('spent DON!! can be attached by the Leader, loses power off turn and refreshes', () => {
  const g = start();
  const [p] = g.players;
  p.hand = ['ST01-003'];
  move(g, 'play', { hand: 0 });
  assert.equal(p.ready, 0);
  assert.ok(!find(g, 'attach'));
  move(g, 'leader', { to: 1 });
  assert.equal(power(g, cards, 0, 1), 4000);
  move(g, 'end');
  assert.equal(power(g, cards, 0, 1), 3000);
  assert.equal(p.units[1].don, 1);
  move(g, 'end');
  assert.deepEqual([p.units[1].don, p.ready, p.don], [0, 3, 3]);
  assert.ok(find(g, 'attack', { from: 1, to: 0 }));
});

test('only rested Characters can be targeted and conditional Rush requires both DON!!', () => {
  const g = start(2);
  g.players[1].hand = ['ST01-003'];
  move(g, 'play', { hand: 0 });
  move(g, 'end');
  g.players[0].hand = ['ST01-004'];
  move(g, 'play', { hand: 0 });
  move(g, 'attach', { to: 1 });
  assert.ok(!find(g, 'attack', { from: 1 }));
  move(g, 'leader', { to: 1 });
  assert.ok(!find(g, 'attack', { to: 1 }));
  g.players[1].life = ['ST01-006'];
  move(g, 'attack', { from: 1, to: 0 });
  move(g, 'end');
  assert.ok(find(g, 'attack', { from: 0, to: 1 }));
});

test('Blocker redirects an attack and multiple Counters protect it for one battle', () => {
  const g = start(2);
  const defender = g.players[1];
  defender.hand = ['ST01-006', 'ST01-014', 'ST01-003', 'ST01-008'];
  move(g, 'play', { hand: 0 });
  move(g, 'end');
  move(g, 'attack', { from: 0, to: 0 });
  move(g, 'block', { from: 1 });
  assert.equal(g.battle.to, 1);
  move(g, 'counter', { hand: 0 });
  assert.equal(defender.ready, 0);
  assert.equal(power(g, cards, 1, 1), 4000);
  move(g, 'counter', { hand: 0 });
  assert.equal(power(g, cards, 1, 1), 5000);
  move(g, 'counter', { hand: 0 });
  assert.equal(g.phase, 'main');
  assert.equal(defender.life.length, 5);
  assert.ok(defender.units[1].rested);
  assert.equal(power(g, cards, 1, 1), 1000);
  assert.deepEqual(defender.trash, ['ST01-014', 'ST01-003', 'ST01-008']);
});

test('Shockwave can K.O. a Character preceding the attacker without changing the battle', () => {
  const g = start(3, decks.find(d => d.leader === 'ST08-001'));
  const [p, defender] = g.players;
  p.hand = ['ST01-003', 'ST01-004'];
  move(g, 'play', { hand: 0 });
  move(g, 'play', { hand: 0 });
  move(g, 'end');
  move(g, 'end');
  defender.hand = ['ST06-014'];
  defender.life = ['ST08-003'];
  for (let i = 0; i < 5; i++) move(g, 'attach', { to: 2 });
  move(g, 'attack', { from: 2, to: 0 });
  move(g, 'counter', { hand: 0, to: 1 });
  assert.deepEqual(p.trash, ['ST01-003']);
  assert.equal(p.units[1].id, 'ST01-004');
  assert.equal(defender.life.length, 0); // 9,000 vs 9,000
});

test('attacker wins ties, taking the last Life is safe, the next hit ends the game', () => {
  const g = start();
  const [p, defender] = g.players;
  p.hand = ['ST01-003'];
  move(g, 'play', { hand: 0 });
  move(g, 'end');
  move(g, 'end');
  defender.hand = [];
  defender.life = ['ST01-006'];
  move(g, 'attack', { from: 0, to: 0 });
  assert.deepEqual(defender.hand, ['ST01-006']);
  assert.equal(defender.life.length, 0);
  assert.equal(g.phase, 'main');
  move(g, 'attach', { to: 1 });
  move(g, 'attach', { to: 1 });
  move(g, 'attack', { from: 1, to: 0 });
  assert.equal(g.phase, 'over');
  assert.equal(g.winner, 0);
});

test('a Life Trigger can go to hand or provide a free turn-long effect', () => {
  const g = start(3);
  const defender = g.players[1];
  defender.hand = [];
  defender.life = ['ST01-014'];
  move(g, 'attack', { from: 0, to: 0 });
  assert.equal(g.phase, 'trigger');
  const declined = structuredClone(g);
  move(declined, 'take');
  assert.deepEqual(declined.players[1].hand, ['ST01-014']);
  move(g, 'trigger', { to: 0 });
  assert.deepEqual(defender.trash, ['ST01-014']);
  assert.equal(defender.ready, 2);
  assert.equal(power(g, cards, 1, 0), 6000);
  move(g, 'end');
  assert.equal(power(g, cards, 1, 0), 5000);
});

test('Fugetsu Omusubi only removes a Character from Life, never from normal play', () => {
  const g = start(3, decks.find(d => d.leader === 'ST09-001'));
  const [p, defender] = g.players;
  p.hand = ['ST01-003', 'ST01-003'];
  move(g, 'play', { hand: 0 });
  move(g, 'play', { hand: 0 });
  defender.hand = [];
  defender.life = ['ST09-009'];
  move(g, 'attack', { from: 0, to: 0 });
  move(g, 'trigger', { to: 1 });
  assert.deepEqual(defender.hand, ['ST09-009']);
  assert.equal(p.units.length, 2);
  move(g, 'end');
  assert.ok(!find(g, 'play', { hand: 0, to: 1 }));
  move(g, 'play', { hand: 0 });
  assert.equal(p.units.length, 2);
});

test('a Stage boosts its eligible crew for one turn and refreshes on the next', () => {
  const g = start(3);
  const [p] = g.players;
  p.hand = ['ST01-017', 'ST01-003'];
  move(g, 'play', { hand: 0 });
  move(g, 'play', { hand: 0 });
  assert.ok(!find(g, 'stage', { to: 1 }));
  move(g, 'stage', { to: 0 });
  assert.equal(power(g, cards, 0, 0), 6000);
  assert.ok(!find(g, 'stage'));
  move(g, 'end');
  assert.equal(power(g, cards, 0, 0), 5000);
  move(g, 'end');
  assert.ok(find(g, 'stage'));
});

test('drawing the last card loses the game', () => {
  const g = start();
  g.players[1].deck = ['ST01-003'];
  move(g, 'end');
  assert.equal(g.phase, 'over');
  assert.equal(g.winner, 0);
});

function simulate(pair, seed, hard) {
  const g = create(pair, cards, seed);
  for (let i = 0; g.phase !== 'over'; i++) {
    assert.ok(i < 1500, `Too many moves in ${pair.map(d => d.id)} at seed ${seed}`);
    const moves = legal(g, cards);
    const m = choose(g, cards, moves, hard);
    assert.ok(moves.includes(m));
    apply(g, cards, m);
    for (const p of g.players) {
      const attached = p.units.reduce((sum, u) => sum + u.don, 0);
      assert.ok(0 <= p.ready && p.ready + attached <= p.don && p.don <= 10);
      assert.ok(p.units.length <= 6);
    }
  }
  assert.ok([0, 1].includes(g.winner));
  g.players.forEach((p, i) => {
    const main = pair[i].cards.flatMap(([n, id]) => Array(n).fill(id));
    const field = p.units.map(u => u.id);
    if (p.stage) field.push(p.stage.id);
    assert.deepEqual([...field, ...p.hand, ...p.life, ...p.deck, ...p.trash].sort(), [pair[i].leader, ...main].sort());
  });
  return g;
}

test('both AI levels complete all matchups and reproduce a seeded game', () => {
  for (const hard of [false, true]) {
    let seed = 0;
    for (const a of decks) for (const b of decks) simulate([a, b], seed++, hard);
    const pair = [decks[1], decks[2]];
    assert.deepEqual(simulate(pair, 123, hard), simulate(pair, 123, hard));
  }
});

test('all six card reading checks give feedback and progress into DON!! practice', () => {
  const answers = [0, 1, 0, 1, 0, 1];
  assert.equal(answers.length, donStart);
  answers.forEach((correct, step) => {
    const prompt = basics(cards, step);
    assert.match(prompt, /class="hotspot"/);
    assert.match(prompt, /class="answers"/);
    assert.match(basics(cards, step, correct), /class="correct"/);
    assert.match(basics(cards, step, 1 - correct), /class="retry"/);
  });
  for (const [i, ready] of [3, 1, 0, 0, 3].entries()) {
    const screen = basics(cards, donStart + i);
    assert.equal(screen.match(/class="token Active"/g)?.length || 0, ready);
    assert.equal(screen.includes('class="tucked"'), i === 2 || i === 3);
    assert.equal(screen.includes('<em>6,000</em>'), i === 2);
  }
  assert.match(basics(cards, lastStep), /Start guided match/);
});

test('every guided choice leads to victory through real, replayable Arena moves', () => {
  const chapters = new Set();
  const actions = new Set();
  const finishers = new Set();
  const explore = path => {
    const session = tutorial(cards, path);
    const { game, guide, record } = session;
    const screen = tutorialTable(session, cards);
    if (game.phase === 'onAttack') assert.match(screen, /Give Karoo 2 rested DON!!/);
    if (session.lastEffect) assert.match(screen, /class="effect-banner"/);
    chapters.add(guide.chapter);
    if (game.phase !== 'over') {
      assert.equal(game.actor, 0);
      assert.ok(guide.moves.length, guide.title);
      for (const [index, move] of guide.moves.entries()) {
        actions.add(move.type);
        explore([...path, index]);
      }
      return;
    }
    assert.equal(game.winner, 0);
    const partner = game.players[0].units[3].id;
    finishers.add(partner);
    assert.ok(game.log.some(line => line.includes('Nami reveals Usopp') && line.includes('+3000')));
    if (partner === 'ST21-012') assert.ok(game.log.includes('Brook gives 2 rested DON!! to Karoo.'));
    assert.equal(game.players[1].life.length, 0);
    const replay = create(record.pair, cards, record.seed);
    for (const i of record.actions) apply(replay, cards, legal(replay, cards)[i]);
    assert.deepEqual(replay, game);
  };

  explore([]);
  assert.deepEqual(finishers, new Set(['OP01-025', 'ST21-012']));
  assert.deepEqual([...chapters], [1, 2, 3, 4, 5, 6]);
  for (const type of ['play', 'attach', 'leader', 'attack', 'effect', 'block', 'counter', 'trigger']) {
    assert.ok(actions.has(type), type);
  }
});
