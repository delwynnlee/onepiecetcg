import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { create, apply, legal } from '../arena/engine.mjs';
import { decks } from '../arena/decks.mjs';
import { battleEvents } from '../arena/combat.mjs';
import { table, choices, cardPanel, lobby } from '../arena/views.mjs';

const data = JSON.parse(readFileSync(new URL('../data/cards.json', import.meta.url)));
const cards = Object.fromEntries(data.cards.map(c => [c.id, c]));
const pair = [decks[0], decks[3]];
function setup() {
  const game = create(pair, cards, 42);
  apply(game, cards, { type: 'keep' });
  apply(game, cards, { type: 'keep' });
  game.turn = 9;
  for (const p of game.players) {
    p.ready = p.don = 10;
    p.hand = [];
    p.life = Array(3).fill('ST04-017');
  }
  return game;
}

test('a search shows eligible and excluded cards only to its controller', () => {
  const g = setup();
  const [player] = g.players;
  player.hand = ['OP03-089'];
  player.deck.push('ST06-005', 'OP03-089', 'ST04-011');
  apply(g, cards, legal(g, cards).find(m => m.type === 'play'));
  assert.equal(g.phase, 'search');
  const options = legal(g, cards);
  const screen = table(g, cards, pair, options);
  assert.match(screen, /Reveal one Navy card/);
  assert.match(screen, /Take Sengoku/);
  assert.equal(screen.match(/<button title="[^"]*" disabled>/g)?.length, 2);
  assert.match(screen, /Trash all/);
  assert.doesNotMatch(table({ ...g, actor:1 }, cards, pair, []), /search-choice|Sengoku|Black Maria/);
});

test('turning points conceal the other hand, recorded replays can display it', () => {
  const g = setup();
  g.players[1].hand = ['ST04-011'];
  const replay = { index: 2, last: 20, speed: 1, playing: false };
  assert.doesNotMatch(table(g, cards, pair, legal(g,cards)), /Black Maria/);
  assert.doesNotMatch(table(g, cards, pair, [], replay, { hideHands: true }), /Black Maria/);
  assert.match(table(g, cards, pair, [], replay), /Black Maria/);
});

test('each leader action is reachable from the board and the inspector', () => {
  for (const deck of decks) {
    const g = setup(), [p, rival] = g.players;
    const unit = id => ({ id, played: 0, rested: false, don: 0, bonus: 0 });
    p.units = [unit(deck.leader), unit('ST01-003')];
    p.units[0].don = 1;
    p.units[0].rested = true;
    p.ready = 6;
    p.hand = ['ST01-004'];
    rival.units.push(unit('ST04-011'));
    const moves = legal(g, cards);
    const direct = choices(moves, 'units', 0);
    const [,panel] = cardPanel(g,cards,moves,0,'units',0);
    for (const [i,m] of moves.entries()) {
      if (m.type !== 'leader') continue;
      assert.ok(direct.includes(m), deck.id);
      assert.ok(panel.includes(`data-act="move" data-n="${i}"`), deck.id);
    }
    assert.doesNotMatch(panel, /undefined|NaN/);
  }
});

test('custom deck names are plain text and invalid preferred prints fall back', () => {
  const custom = { ...pair[0], name: '<img onerror=invalid>', preferred: { 'ST01-001':'invalid.webp' } };
  for (const screen of [lobby(cards,[custom,pair[1]],0,true), table(setup(),cards,[custom,pair[1]],[])]) {
    assert.match(screen,/&lt;img onerror=invalid&gt;/);
    assert.doesNotMatch(screen, /<img onerror|invalid\.webp/);
    assert.match(screen, /ST01-001\.webp/);
  }
});

test('combat feedback covers DON!! transfer, Double Attack, and the final hit', () => {
  const g = setup();
  const p = g.players[0];
  p.units.push({id:'OP18-106',played:0,rested:false,don:0,bonus:5000});
  function act(type, from, to) {
    const move = legal(g, cards).find(m => m.type === type && m.from === from && m.to === to);
    const before = structuredClone(g);
    apply(g, cards, move);
    return battleEvents(before,g,move);
  }
  assert.deepEqual(act('attach', undefined, 1), [{ type:'charge', side:0, index:1, gain:1 }]);
  const first = act('attack',1,0);
  assert.equal(first.find(e => e.type === 'result').label, '−2 Life');
  g.players[1].life = [];
  const last = act('attack',0,0);
  assert.equal(last.find(e => e.type === 'result').label, 'Final hit');
  assert.ok(last.some(e => e.type === 'finish' && e.won));
});

test('a bottom-deck search switches its prompt to an ordering choice', () => {
  const g = setup();
  const [player] = g.players;
  player.hand = ['OP01-016'];
  player.deck.push('ST01-003', 'ST01-014', 'ST01-012', 'ST01-004', 'ST01-006');
  apply(g, cards, legal(g, cards).find(m => m.type === 'play'));
  assert.ok(g.search.bottom);
  const screen = () => table(g, cards, pair, legal(g, cards));
  assert.match(screen(), /Take none/);
  assert.doesNotMatch(screen(), /Trash all/);
  apply(g, cards, legal(g, cards).find(m => m.type === 'search'));
  assert.ok(g.search.order);
  assert.match(screen(), /Order remaining cards/);
  assert.match(screen(), /Keep this order/);
  assert.equal(screen().match(/>Place /g).length, 4);
  apply(g, cards, legal(g, cards).find(m => m.type === 'pass'));
  assert.doesNotMatch(screen(), /search-choice/);
});
