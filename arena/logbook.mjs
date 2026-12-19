import { dailySeed, startVoyage, transition } from './voyage.mjs';
import { validateDeck } from './decks.mjs';

export const key = 'logpose.voyage.v1';

export function blankBook() {
  return { version: 1, active: 'free', free: null, daily: null, reports: [], battles: [],
    discoveries: [], wins: 0, clears: 0, attempts: 0, bosses: 0, best: 0, mastery: {}, combos: {}, pairs: {}, gear: {} };
}

export function readBook(value, cards) {
  const book = value ? JSON.parse(value) : blankBook();
  if (book.version !== 1 || !['free','daily'].includes(book.active) ||
      !Array.isArray(book.battles) || !Array.isArray(book.reports)) throw new Error('Unsupported logbook.');
  for (const run of [book.free, book.daily]) {
    if (!run) continue;
    if (!run.leaderChoices?.every(id => cards[id]?.k === 'L') || !Array.isArray(run.picks) ||
        run.version !== 1 || !['leader','draft','map','port','battle'].includes(run.phase)) throw new Error('Invalid voyage.');
    if (run.deck) validateDeck(run.deck, cards);
    if (run.phase === 'battle' && !run.record) throw new Error('Missing voyage recording.');
  }
  return book;
}

export function openVoyage(book, daily, seed) {
  const slot = daily ? 'daily' : 'free';
  book.active = slot;
  if (!book[slot]) book[slot] = startVoyage(daily ? dailySeed() : seed, daily);
  return book[slot];
}

function discover(book, ids) {
  book.discoveries = Array.from(new Set([...book.discoveries, ...ids]));
}

export function decide(book, action, cards) {
  const next = transition(book[book.active], action, cards);
  if (action.type === 'leader') discover(book, [next.leader]);
  if (action.type === 'pick') discover(book, next.picks.at(-1).ids);
  if (action.type === 'swap') discover(book, next.deck.cards.map(row => row[1]));
  if (action.type === 'sail') {
    const {seed, rival, hard, deck} = next.encounter;
    next.record = { version: 2, daily: next.daily, pair: [next.deck, deck], seed, hard, rival, actions: [] };
    next.solved = false;
  }
  return book[book.active] = next;
}

export function retire(book, result, time = Date.now()) {
  const run = book[book.active];
  const report = { result, time, seed:run.seed, daily:run.daily, leader:run.leader, wins:run.wins,
    route:run.history.map(h => ({name:h.name, won:h.won, boss:h.boss, seed:h.seed})) };
  if (result !== 'retired' || run.leader) {
    book.reports.unshift(report);
    book.reports.length = Math.min(50,book.reports.length);
    book.attempts++;
    if (result === 'won') book.clears++;
  }
  book[book.active] = null;
  return report;
}

// Commit one completed encounter. Re-entering an old battle URL must never
// advance the chart twice. Archived matches are independent of live saves.
export function noteBattle(book, record, game, cards, before) {
  const run = book[book.active];
  if (run?.phase !== 'battle' || run.record.seed !== record.seed) return;
  run.record = record;
  // Read the attacker before resolving the hit. A trigger can remove it or
  // shift the Character slots. Keep a partial sequence across page reloads.
  const move = record.actions.at(-1);
  if (before?.active === 0 && move?.type === 'attack') {
    const id = before.players[0].units[move.from].id;
    const prev = run.lastAttack;
    if (prev?.turn === before.turn && prev.id !== id) (run.pairs ||= []).push(prev.id + '|' + id);
    run.lastAttack = { id, turn: before.turn };
  }
  if (game.attackEffect && before?.active === 0 && run.lastAttack &&
      (move?.type === 'attack' || move?.type === 'effect')) (run.combos ||= []).push(run.lastAttack.id);
  const enemy = game.players[1];
  discover(book, [...enemy.units.map(u => u.id), ...enemy.trash, ...(enemy.stage ? [enemy.stage.id] : [])]);
  if (game.phase !== 'over') return;
  const won = game.winner === 0;
  const { name, boss } = run.encounter;
  book.battles.unshift({ ...record, captain: name, boss, daily: run.daily, voyage:run.seed });
  book.battles.length = Math.min(24,book.battles.length);
  const tally = book.mastery[run.leader] ||= { played:0, won:0 };
  tally.played++;
  if (won) {
    book.wins++;
    tally.won++;
    if (boss) book.bosses++;
  }
  book.pairs ||= {};
  for (const pair of run.pairs || []) book.pairs[pair] = (book.pairs[pair] || 0) + 1;
  for (const id of run.combos || []) book.combos[id] = (book.combos[id] || 0) + 1;
  const next = decide(book,{type:'result',won},cards);
  book.best = Math.max(book.best, next.wins);
  delete next.record;
  delete next.combos;
  delete next.pairs;
  delete next.lastAttack;
  if (next.phase === 'lost' || next.phase === 'won') return retire(book, next.phase, record.time);
}

export function unlocked(book) {
  return [
    ['standard', 'Navigator', true, 'Available at departure'],
    ['coral', 'Coral Corsair', book.wins > 0, 'Win a battle'],
    ['aurora', 'Crown of the Sea', book.clears > 0, 'Complete a voyage'],
  ];
}
