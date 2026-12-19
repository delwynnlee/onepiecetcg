import { apply, create, legal } from './engine.mjs';
import { choose } from './ai.mjs';

function index(game, cards, hard, rival) {
  const moves = legal(game, cards);
  return moves.indexOf(choose(game, cards, moves, hard, rival));
}

function simulate(record, cards) {
  const { pair, seed, hard, rival } = record;
  const game = create(pair, cards, seed);
  const actions = [];
  while (game.phase !== 'over') {
    const moves = legal(game, cards);
    const move = choose(game, cards, moves, hard, game.actor ? rival : undefined);
    actions.push(moves.indexOf(move));
    apply(game, cards, move);
  }
  return { ...record, actions, winner: game.winner, turn: game.turn };
}

// One module worker per page. Send the immutable catalog once, and correlate
// replies so a batch and an individual move can coexist.
let worker, catalog, serial = 0, unavailable = false;
const pending = new Map();

function disableWorker() {
  unavailable = true;
  worker?.terminate();
  worker = catalog = null;
  for (const entry of pending.values()) entry.reject();
  pending.clear();
}

function request(payload, cards, fallback) {
  if (unavailable || typeof Worker === 'undefined') return fallback();
  const id = ++serial;
  return new Promise((resolve, reject) => {
    if (!worker) {
      worker = new Worker(new URL('./think-worker.mjs', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => {
        const entry = pending.get(data.id);
        if (!entry) return;
        pending.delete(data.id);
        if (data.failed) entry.reject();
        else entry.resolve(data.result);
      };
      worker.onerror = worker.onmessageerror = disableWorker;
    }
    pending.set(id, { resolve, reject });
    worker.postMessage({ id, payload, cards: cards === catalog ? undefined : cards });
    catalog = cards;
  }).catch(() => {
    // CSP, unsupported module workers, and transfer failures must not stall play.
    disableWorker();
    return fallback();
  });
}

export async function think(game, cards, hard, rival) {
  return request({ game, hard, rival }, cards, () => index(game, cards, hard, rival));
}

export async function simulateBatch(records, cards) {
  return request({ records }, cards, async () => {
    const results = [];
    for (const record of records) {
      results.push(simulate(record, cards));
      if (results.length % 4 === 0) await new Promise(resolve => setTimeout(resolve, 0));
    }
    return results;
  });
}

// Shared calculation for the worker. A worker never needs to create another.
export function calculate({ records, game, hard, rival }, cards) {
  return records ? records.map(record => simulate(record, cards)) : index(game, cards, hard, rival);
}
