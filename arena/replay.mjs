import { create, legal, apply, power, counterValue } from './engine.mjs';
import { validateDeck } from './decks.mjs';

export const version = 2;

// V1 numbers are positions in legal(). V2 records the intent instead, so
// rearranging the actions or translating a label won't change the replay.
export function actionOf({ label, ...action }) {
  for (const key in action) if (action[key] === undefined) delete action[key];
  return action;
}

function resolve(options, token, legacy) {
  if (legacy && Number.isInteger(token)) return options[token];
  if (!token || typeof token !== 'object') return;
  const keys = Object.keys(token);
  return options.find(move => {
    const action = actionOf(move);
    return keys.length === Object.keys(action).length &&
      keys.every(key => Object.hasOwn(action, key) && action[key] === token[key]);
  });
}

// Never apply a stored move directly. Opening a v1 recording also produces
// a fresh v2 snapshot for subsequent moves without editing match history.
export function restore(source, cards, frames) {
  if (![1, version].includes(source.version ?? 1) ||
      source.pair?.length !== 2 || !Array.isArray(source.actions) ||
      !Number.isSafeInteger(source.seed)) throw new Error('Unsupported replay');
  for (const deck of source.pair) validateDeck(deck, cards);
  const game = create(source.pair, cards, source.seed);
  const record = { ...source, version, actions: [] };
  frames?.push(structuredClone(game));
  for (const token of source.actions) {
    const move = resolve(legal(game, cards), token, source.version !== version);
    if (!move) throw new Error('Incompatible replay');
    record.actions.push(actionOf(move));
    apply(game, cards, move);
    frames?.push(structuredClone(game));
  }
  return { game, record };
}

// A Counter prompt at zero Life can look dramatic even when every possible
// discard still loses. Skip obviously hopeless or already-defended exchanges.
function keyDecision(g, cards, options) {
  if (g.phase === 'counter') {
    const { from, to } = g.battle;
    const gap = power(g, cards, 1, from) - power(g, cards, 0, to);
    const hand = new Set(options.filter(m => m.type === 'counter').map(m => m.hand));
    const bonus = [...hand].reduce((sum, i) => sum + counterValue(cards[g.players[0].hand[i]]), 0);
    return gap >= 0 && bonus > gap;
  }
  if (g.phase === 'main') {
    // Prefer a choice of tactics to the last obligatory swing before passing.
    return options.length > 2 && options.some(m => m.type !== 'end' && m.type !== 'attach');
  }
  return g.phase !== 'mulligan';
}

function actionNote(g, action, log) {
  if (action.type === 'end') return 'Ended the turn.';
  if (action.type === 'pass') {
    if (g.phase === 'counter') return 'Resolved the battle.';
    if (g.phase === 'block') return 'Skipped the block.';
    if (g.phase === 'search') return 'Passed on the revealed cards.';
    return 'Skipped the effect.';
  }
  return log?.replace(/^P1 · /, '') || action.type;
}

// Prefer the last chance to protect the Leader. If the closing turn gave the
// player no choice, revisit an attack, play or end-turn decision instead.
export function fork(source, cards, before = Infinity) {
  const frames = [];
  const { game: final, record } = restore(source, cards, frames);
  if (final.phase !== 'over') throw new Error('Unfinished match');
  const choices = [];
  for (let i = 0; i < Math.min(before, record.actions.length); i++) {
    const g = frames[i];
    if (g.actor !== 0) continue;
    const options = legal(g, cards);
    if (options.length < 2) continue;
    choices.push({ i, meaningful: keyDecision(g, cards, options) });
  }
  const choice = choices.findLast(c => c.meaningful) || choices.at(-1);
  if (!choice) throw new Error('No earlier decision');
  const { i } = choice;
  const game = frames[i];
  const line = frames[i + 1].log[game.log.length];
  return {
    game, original: record, index: i, earlier: choices[0].i < i,
    turn: game.turn, previous: actionNote(game, record.actions[i], line),
    originalResult: { turn: final.turn, winner: final.winner, life: final.players.map(p => p.life.length) },
    branch: {
      pair: record.pair, seed: record.seed, hard: record.hard, rival: record.rival,
      version, actions: record.actions.slice(0, i),
    },
  };
}
