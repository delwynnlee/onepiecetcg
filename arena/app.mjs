import { decks, validateDeck } from './decks.mjs';
import { create, legal, apply } from './engine.mjs';
import { choose } from './ai.mjs';
import { basics, lastStep } from './basics.mjs';
import { glossary } from './glossary.mjs';
import { combat } from './combat.mjs';
import { tutorial } from './tutorial.mjs';
import { lobby, deckList, summary, historyList, table, tutorialTable, cardPanel, icon, esc } from './views.mjs';

const $ = selector => document.querySelector(selector);
const root = $('#arena'), dialog = $('dialog');
const seed = () => crypto.getRandomValues(new Uint32Array(1))[0];
const key = 'logpose.arena.v1';
let cards, pair = [decks[0], decks[3]], hard = true, seat = 0, saved, history = [];
let game, record, playback, timer, draft, editing, results;
let moves = [];
let lesson = null;
UI.menu.mount($('#themeBtn'));
document.addEventListener('error', e => {
  if (e.target.matches?.('.art img')) e.target.hidden = true;
}, true);

function restoreDeck({ id, cards: entries }) {
  const d = decks.find(d => d.id === id);
  validateDeck({ leader: d.leader, cards: entries }, cards);
  const custom = JSON.stringify(entries) !== JSON.stringify(d.cards);
  return { ...d, custom, cards: entries };
}
function restorePair(list) {
  if (!Array.isArray(list) || list.length !== 2) throw new Error('Invalid deck selection');
  return list.map(restoreDeck);
}

function persist() {
  try { localStorage.setItem(key, JSON.stringify({ deckVersion: 2, pair, hard, saved, history })); }
  catch { /* Storage can be disabled. Keep playing in memory. */ }
}

function modal(title, html) {
  clearTimeout(timer);
  $('#panel').innerHTML = `<div class="line dialog-head"><h2 id="title">${esc(title)}</h2>
    <button class="icon-btn" aria-label="Close" data-act="close">${icon('close')}</button></div>${html}`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
dialog.addEventListener('close', schedule);
dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });

function learn(step = 0, answer) {
  clearTimeout(timer);
  game = record = playback = lesson = null;
  moves = [];
  const path = window.history.state?.tutorialPath;
  if (!Number.isInteger(step) || step < 0 || step > lastStep) step = 0;
  window.history.replaceState({ step, answer, tutorialPath: path }, '', location.href);
  document.title = 'Play tutorial · Log Pose';
  root.innerHTML = basics(cards, step, answer, !!path);
  const focus = answer == null ? 'h1' : '.quick .pill:not([aria-pressed=true])';
  root.querySelector(focus).focus({ preventScroll: true });
  if (answer == null) root.querySelector('h1').scrollIntoView({ block: 'nearest' });
  else root.querySelector('.quick').scrollIntoView({ block: 'nearest' });
}

function showLesson(path, move) {
  const before = game;
  clearTimeout(timer);
  playback = null;
  lesson = tutorial(cards, path);
  game = lesson.game;
  record = lesson.record;
  moves = lesson.guide.moves;
  // The tutorial lives in this browser history entry, separate from saved matches.
  window.history.replaceState({ tutorialPath: lesson.path }, '', location.href);
  document.title = 'Play tutorial · Log Pose';
  root.innerHTML = tutorialTable(lesson, cards);
  const heading = root.querySelector('h1');
  heading.focus({ preventScroll: true });
  if (!path.length || game.phase === 'over') window.scrollTo(0, 0);
  else heading.scrollIntoView({ block: 'nearest' });
  const target = root.querySelector('.piece.enabled');
  if (target) {
    const row = target.parentElement;
    row.scrollLeft = target.offsetLeft - (row.clientWidth - target.offsetWidth) / 2;
    target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  if (move) combat(root, before, game, move);
}

function leaveLesson() {
  lesson = null;
  document.title = 'Arena · Log Pose';
  if (location.hash === '#tutorial') window.history.replaceState(null, '', location.pathname + location.search);
}

function route() {
  if (dialog.open) dialog.close();
  if (location.hash !== '#tutorial') return showLobby(true);
  const { step, answer, tutorialPath } = window.history.state || {};
  if (step == null && Array.isArray(tutorialPath)) showLesson(tutorialPath);
  else learn(step, answer);
}

function showLobby(reset = false) {
  leaveLesson();
  clearTimeout(timer);
  game = playback = record = null;
  moves = [];
  root.innerHTML = lobby(cards, pair, seat, hard, saved);
  if (results) $('#simulation').innerHTML = summary(pair, results, cards);
  if (reset) window.scrollTo(0,0);
}
function update() {
  results = null;
  persist();
  showLobby();
}
function edit(i) {
  editing = i;
  const d = pair[i], base = decks.find(b => b.id === d.id);
  const counts = Object.fromEntries(d.cards.map(([n,id]) => [id,n]));
  draft = { ...base, cards: base.cards.map(([,id]) => [counts[id] || 0, id]) };
  modal(d.name, deckList(cards, draft));
  updateCounts();
}
function updateCounts() {
  let count = 0;
  draft.cards.forEach(([n], i) => {
    count += n;
    const label = $('#qty'+i);
    label.textContent = n;
    label.previousElementSibling.disabled = n === 0;
    label.nextElementSibling.disabled = n === 4;
  });
  $('#total').textContent = count + ' / 50 cards';
  $('[data-act=save]').disabled = count !== 50;
}

// Reconstruct from deck snapshots and indices, never trusting stored actions
// or game state. Record both AI and human moves so AI updates don't affect replays.
function restore(r, frames) {
  const g = create(r.pair, cards, r.seed);
  frames?.push(structuredClone(g));
  for (const i of r.actions) {
    const move = legal(g, cards)[i];
    if (!move) throw new Error('Incompatible replay');
    apply(g, cards, move);
    frames?.push(structuredClone(g));
  }
  return g;
}
function fresh(list = pair, difficulty = hard, s = seed()) {
  return { pair: list.slice(), hard: difficulty, seed: s, actions: [] };
}
function start(r) {
  if (saved && saved !== r && !confirm('Replace your unfinished game with a new one?')) return;
  record = saved = r;
  playback = null;
  game = restore(r);
  persist();
  window.scrollTo(0,0);
  render();
}
function advance(i) {
  const before = structuredClone(game);
  const move = moves[i];
  apply(game, cards, move);
  record.actions.push(i);
  if (game.phase === 'over') {
    saved = null;
    history.unshift({ ...record, winner: game.winner, turn: game.turn, time: Date.now() });
    history.length = Math.min(50, history.length);
    window.scrollTo(0,0);
  }
  persist();
  render();
  combat(root, before, game, move);
}

function simulate(r) {
  const g = create(r.pair, cards, r.seed);
  while (g.phase !== 'over') {
    const options = legal(g, cards);
    const move = choose(g, cards, options, r.hard);
    apply(g, cards, move);
    r.actions.push(options.indexOf(move));
  }
  return { ...r, winner: g.winner, turn: g.turn };
}
function batch() {
  const base = seed() >>> 1;
  results = Array.from({length: 100}, (_,i) => simulate(fresh(pair, hard, base+i)));
  $('#simulation').innerHTML = summary(pair, results, cards);
  $('#simulation').scrollIntoView({block:'nearest'});
}

function download(name, type, text) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

function watch(r) {
  const frames = [];
  try { restore(r, frames); }
  catch { modal('Replay unavailable', '<p>This recording is incompatible with this version of Arena.</p>'); return; }
  leaveLesson();
  record = r;
  playback = { frames, index: 0, last: frames.length - 1, playing: true, speed: 1 };
  window.scrollTo(0,0);
  seek(0, true);
}
function seek(i, play = false) {
  const prev = playback.index;
  playback.index = Math.max(0, Math.min(i, playback.last));
  playback.playing = play && playback.index < playback.last;
  game = playback.frames[playback.index];
  render();
  if (playback.index === prev + 1) {
    const before = playback.frames[prev];
    combat(root, before, game, legal(before, cards)[record.actions[prev]]);
  }
}
function schedule() {
  clearTimeout(timer);
  if (!game || lesson || dialog.open) return;
  if (playback) {
    if (playback.playing) timer = setTimeout(() => seek(playback.index+1, true), 1050 / playback.speed);
  } else if (game.actor === 1 && moves.length) {
    timer = setTimeout(() => advance(moves.indexOf(choose(game, cards, moves, record.hard))), game.attackEffect ? 1800 : 800);
  }
}
function render() {
  moves = playback ? [] : legal(game, cards);
  const opened = [...root.querySelectorAll('.match details')].map(d => d.open);
  const offsets = [...root.querySelectorAll('.row')].map(el => el.scrollLeft);
  root.innerHTML = table(game, cards, record.pair, game.actor === 0 ? moves : [], playback);
  root.querySelectorAll('details').forEach((d,i) => d.open = !!opened[i]);
  root.querySelectorAll('.row').forEach((row,i) => row.scrollLeft = offsets[i] || 0);
  schedule();
}
root.addEventListener('input', e => {
  if (e.target.id !== 'seek') return;
  // Retain the slider during a drag.
  playback.playing = false;
  clearTimeout(timer);
  e.target.nextElementSibling.textContent = e.target.value + '/' + playback.last;
});
root.addEventListener('change', e => {
  if (e.target.id === 'seek') seek(+e.target.value);
});

document.addEventListener('click', e => {
  const button = e.target.closest('[data-act]');
  if (!button || !cards) return;
  e.preventDefault();
  const {act, ref} = button.dataset, i = +button.dataset.n;
  switch (act) {
    case 'close': dialog.close(); break;
    case 'glossary': modal('Game terms', glossary()); break;
    case 'learn': learn(i); break;
    case 'answer': learn(window.history.state.step, i); break;
    case 'lesson': showLesson(window.history.state?.tutorialPath ?? []); break;
    case 'lobby': showLobby(true); break;
    case 'seat': seat = i; showLobby(); break;
    case 'level': hard = !!i; update(); break;
    case 'pick':
      if (pair[seat].id !== decks[i].id) pair[seat] = decks[i];
      update();
      break;
    case 'swap': pair.reverse(); update(); break;
    case 'random': {
      const a = seed() % decks.length;
      pair = [decks[a], decks[(a + 1 + seed() % (decks.length - 1)) % decks.length]];
      update();
      break;
    }
    case 'edit': edit(i); break;
    case 'plus': case 'minus':
      draft.cards[i][0] += act === 'plus' ? 1 : -1;
      updateCounts();
      break;
    case 'reset':
      draft = structuredClone(decks.find(d => d.id === draft.id));
      updateCounts();
      break;
    case 'save':
      draft.cards = draft.cards.filter(([n]) => n);
      pair[editing] = restoreDeck(draft);
      dialog.close();
      update();
      break;
    case 'play': start(fresh()); break;
    case 'resume': start(saved); break;
    case 'watch': watch(simulate(fresh())); break;
    case 'simulate': batch(); break;
    case 'sample': watch(results[i]); break;
    case 'journal': modal('Match history', historyList(history)); break;
    case 'history': dialog.close(); watch(history[i]); break;
    case 'log':
      modal('Game log', `<ol>${game.log.map(line => `<li>${esc(line)}</li>`).join('')}</ol>
        <div class="line sticky"><span>Download log</span>
          <button class="pill" data-act="text">Text</button><button class="pill" data-act="json">JSON</button></div>`);
      dialog.scrollTop = dialog.scrollHeight;
      break;
    case 'text':
      download(`arena-${record.seed}.txt`, 'text/plain', [record.pair.map(d => d.name).join(' vs '), ...game.log].join('\n'));
      break;
    case 'json': {
      const actions = playback ? record.actions.slice(0, playback.index) : record.actions;
      const data = { seed: record.seed, pair: record.pair, hard: record.hard, winner: game.winner,
        turn: game.turn, actions, log: game.log };
      download(`arena-${record.seed}.json`, 'application/json', JSON.stringify(data, null, 2));
      break;
    }
    case 'csv': {
      const rows = results.map(r => [r.seed, ...r.pair.map(d => d.id), r.hard ? 'Hard' : 'Normal',
        r.seed % 2 + 1, r.winner + 1, r.turn].join(','));
      download('arena-100.csv', 'text/csv', ['seed,deck_1,deck_2,difficulty,first_player,winner,turns', ...rows].join('\n'));
      break;
    }
    case 'trash':
      modal(`Player ${i+1} · Trash`, game.players[i].trash.slice().reverse().map(id =>
        `<p><a href="../#card=${id}" target="_blank">${esc(cards[id].n)} · ${id}</a></p>`).join('') || '<p>Empty</p>');
      break;
    case 'card': {
      const [side, area, index] = ref.split(' ');
      modal(...cardPanel(game, cards, game.actor === 0 ? moves : [], +side, area, +index, lesson?.guide));
      break;
    }
    case 'undo': showLesson(lesson.path.slice(0, -1)); break;
    case 'restart': showLesson([]); break;
    case 'move':
      if (dialog.open) dialog.close();
      if (lesson) showLesson([...lesson.path, i], moves[i]);
      else advance(i);
      break;
    case 'rematch': start(fresh(record.pair, record.hard)); break;
    case 'replay': watch(record); break;
    case 'next': seek(playback.index+1); break;
    case 'prev': seek(playback.index-1); break;
    case 'toggle': seek(playback.index === playback.last ? 0 : playback.index, !playback.playing); break;
    case 'speed': playback.speed = playback.speed === 8 ? 1 : playback.speed * 2; render(); break;
  }
});

async function init() {
  const response = await fetch('../data/cards.json');
  if (!response.ok) throw new Error(response.status);
  const data = await response.json();
  cards = Object.fromEntries(data.cards.map(c => [c.id,c]));
  decks.forEach(d => validateDeck(d, cards));
  try {
    const state = JSON.parse(localStorage.getItem(key));
    if (state) {
      // Update unedited lobby defaults only. Recordings always use their exact old lists.
      pair = restorePair(state.pair).map((deck,i) => !state.deckVersion && !state.pair[i].custom
        ? decks.find(d => d.id === deck.id) : deck);
      hard = !!state.hard;
      history = state.history.map(r => ({ ...r, pair: restorePair(r.pair) }));
      if (state.saved) {
        const r = { ...state.saved, pair: restorePair(state.saved.pair) };
        if (restore(r).phase !== 'over') saved = r;
      }
    }
  } catch { /* Invalid or unavailable local data should never prevent a new game. */ }
  window.addEventListener('hashchange', route);
  route();
}
init().catch(err => {
  console.error(err);
  root.innerHTML = '<p>Couldn’t load Arena. Check your connection and <a href="./">try again</a>.</p>';
});
