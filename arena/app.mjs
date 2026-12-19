import { decks, validateDeck, poolFor } from './decks.mjs';
import { legal, apply } from './engine.mjs';
import { think, simulateBatch } from './think.mjs';
import { version, restore, actionOf, fork } from './replay.mjs';
import { installBattle, battleDelay } from './battle.mjs';
import { mountVoyage } from './expedition.mjs';
import { loadPracticeDeck, preferredPrints } from '../workshop.mjs';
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
let voyage, onBattleChange, alternate;
let scheduleId = 0;
let moves = [];
let lesson = null;
const rulebook = $('#rulebook');
let lessonPath = [], cardStep = 0;

// Keep each lesson in Learn, including when switching between the coached
// match and the card walkthrough. The current history entry survives reloads.
function selectLesson(tab) {
  for (const link of document.querySelectorAll('.lesson-tabs a')) {
    if (link.hash === tab) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}
function learnRoute() {
  const hash = location.hash || '#basics';
  const chapter = document.getElementById(hash.slice(1));
  const guide = hash === '#guide' || rulebook.contains(chapter);
  rulebook.hidden = !guide;
  root.hidden = guide;
  delete root.dataset.view;
  window.scrollTo(0,0);
  if (guide) {
    root.replaceChildren();
    selectLesson('#guide');
    document.title = 'Rulebook · Learn · Log Pose';
    chapter?.scrollIntoView();
    return;
  }
  const { step, answer, tutorialPath } = window.history.state || {};
  if (Array.isArray(tutorialPath)) lessonPath = tutorialPath;
  if (hash === '#challenge') {
    selectLesson(hash);
    voyage.route();
  } else if (hash === '#tutorial') showLesson(lessonPath);
  else learn(step ?? cardStep, answer);
}
installBattle(root, () => ({ game, cards, moves: game?.actor === 0 && !lesson ? moves : [] }), advance, modal);
document.addEventListener('error', e => {
  if (e.target.matches?.('.art img')) e.target.hidden = true;
}, true);

function restoreDeck(deck) {
  const { id, cards: entries, workshopName } = deck;
  const d = decks.find(d => d.id === id);
  validateDeck({ leader: d.leader, cards: entries }, cards);
  if (typeof workshopName === 'string' && workshopName) {
    return { ...d, workshopName, name: workshopName, custom: true, cards: entries,
      preferred: preferredPrints(deck, cards) };
  }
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

function stopTimer() {
  clearTimeout(timer);
  scheduleId++; // Discard replies already in flight from the worker.
}

function exitMatch() {
  stopTimer();
  game = playback = record = lesson = alternate = onBattleChange = null;
  moves = [];
}

function modal(title, html) {
  stopTimer();
  $('#panel').innerHTML = `<div class="line dialog-head"><h2 id="title">${esc(title)}</h2>
    <button class="icon-btn" aria-label="Close" data-act="close">${icon('close')}</button></div>${html}`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
dialog.addEventListener('close', schedule);
dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });

function learn(step = 0, answer) {
  exitMatch();
  const path = rulebook ? lessonPath : window.history.state?.tutorialPath;
  if (!Number.isInteger(step) || step < 0 || step > lastStep) step = 0;
  cardStep = step;
  selectLesson('#basics');
  window.history.replaceState({ step, answer, tutorialPath: path }, '', rulebook ? '#basics' : location.href);
  document.title = 'Play tutorial · Log Pose';
  root.innerHTML = basics(cards, step, answer, !!path?.length);
  const focus = answer == null ? 'h1' : '.quick .pill:not([aria-pressed=true])';
  root.querySelector(focus).focus({ preventScroll: true });
  if (answer == null) root.querySelector('h1').scrollIntoView({ block: 'nearest' });
  else root.querySelector('.quick').scrollIntoView({ block: 'nearest' });
}

function showLesson(path, move) {
  const before = game;
  stopTimer();
  playback = null;
  lesson = tutorial(cards, path);
  game = lesson.game;
  record = lesson.record;
  moves = lesson.guide.moves;
  // The tutorial lives in this browser history entry, separate from saved matches.
  lessonPath = lesson.path;
  selectLesson('#tutorial');
  window.history.replaceState({ tutorialPath: lesson.path }, '', rulebook ? '#tutorial' : location.href);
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

function arenaLocation() {
  lesson = null;
  delete root.dataset.view;
  document.title = 'Arena · Log Pose';
  UI.section('arena');
  if (location.hash) window.history.replaceState(null, '', location.pathname + location.search);
}

function route() {
  if (dialog.open) dialog.close();
  exitMatch();
  if (rulebook) return learnRoute();
  // Preserve a lesson already in progress on an older Arena history entry.
  const legacy = location.hash === '#tutorial' && (window.history.state?.step != null ||
    Array.isArray(window.history.state?.tutorialPath));
  if (!legacy && ['#basics','#tutorial','#challenge'].includes(location.hash)) {
    location.replace('../tutorial.html'+location.hash);
    return;
  }
  if (voyage.route()) return;
  if (location.hash.startsWith('#deck=')) {
    try {
      pair[0] = restoreDeck(loadPracticeDeck(decodeURIComponent(location.hash.slice(6)), cards));
      seat = 0;
      update();
    } catch (err) {
      showLobby(true);
      modal('Deck unavailable', `<p>${esc(err.message)}</p>`);
    }
    return;
  }
  if (location.hash !== '#tutorial') return showLobby(true);
  const { step, answer, tutorialPath } = window.history.state || {};
  if (step == null && Array.isArray(tutorialPath)) showLesson(tutorialPath);
  else learn(step, answer);
}

function showLobby(reset = false) {
  arenaLocation();
  exitMatch();
  root.innerHTML = lobby(cards, pair, seat, hard, saved);
  if (results) $('#simulation').innerHTML = summary(pair, results, cards);
  if (reset) window.scrollTo(0,0);
}
function update() {
  results = null;
  persist();
  showLobby();
}
function edit(i, reset = false) {
  editing = i;
  const d = reset ? decks.find(b => b.id === pair[i].id) : pair[i];
  const counts = Object.fromEntries(d.cards.map(([n,id]) => [id,n]));
  const ids = poolFor(d.leader, cards).sort((a,b) =>
    Number(!counts[a]) - Number(!counts[b]) || cards[a].cost - cards[b].cost);
  draft = { ...d, cards: ids.map(id => [counts[id] || 0, id]) };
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

function fresh(list = pair, difficulty = hard, s = seed()) {
  return { pair: list.slice(), hard: difficulty, seed: s, actions: [] };
}

function begin(snapshot) {
  exitMatch();
  game = snapshot.game;
  record = snapshot.record;
  window.scrollTo(0,0);
}

function start(r) {
  if (saved && saved !== r && !confirm('Replace your unfinished game with a new one?')) return;
  begin(restore(r, cards));
  arenaLocation();
  saved = record;
  persist();
  render();
}

function practice(deck) {
  start(fresh([deck, pair[1]]));
}

function playBattle(r, onChange) {
  try {
    begin(restore(r, cards));
  } catch {
    root.innerHTML = `<h1>Battle unavailable</h1><p>This recording can’t be resumed. Your voyage is still saved.</p>
      <a class="pill" href="${r?.daily ? '#daily' : '#voyage'}">Return to chart</a>`;
    return;
  }
  onBattleChange = onChange;
  render();
}

function whatIf(source, before) {
  let next;
  try { next = fork(source, cards, before); }
  catch {
    modal('What if?', '<p>No compatible decision is available for this match.</p>');
    return;
  }
  begin({ game: next.game, record: next.branch });
  alternate = next;
  render();
}

function advance(i) {
  if (!game || lesson || playback || !moves[i]) return;
  const before = structuredClone(game);
  const move = moves[i];
  const action = actionOf(move);
  apply(game, cards, move);
  record.actions.push(action);
  if (game.phase === 'over') {
    Object.assign(record, { winner: game.winner, turn: game.turn, time: Date.now() });
    if (!onBattleChange && !alternate) {
      saved = null;
      history.unshift(record);
      history.length = Math.min(50, history.length);
    }
    window.scrollTo(0,0);
  }
  // Save the decision before drawing the effects. A practice branch is
  // disposable and must never touch either persistent game.
  if (onBattleChange) onBattleChange(record, game, before);
  else if (!alternate) persist();
  render();
  combat(root, before, game, move);
}

async function simulate(count) {
  const area = $('#simulation');
  const base = seed() >>> 1;
  area.innerHTML = `<p role="status">Simulating ${count === 1 ? 'battle' : '100 battles'}…</p>`;
  const busy = area.firstChild;
  const entries = Array.from({length: count}, (_,i) => fresh(pair, hard, base+i));
  try {
    const list = await simulateBatch(entries, cards);
    if (!busy.isConnected) return;
    if (count === 1) return watch(list[0]);
    results = list;
    area.innerHTML = summary(pair, results, cards);
    area.scrollIntoView({block:'nearest'});
  } catch {
    if (busy.isConnected) area.textContent = 'Simulation interrupted. Try again.';
  }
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
  try { begin(restore(r, cards, frames)); }
  catch { modal('Replay unavailable', '<p>This recording is incompatible with this version of Arena.</p>'); return; }
  if (location.hash !== '#logbook') arenaLocation();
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
    combat(root, before, game, record.actions[prev]);
  }
}
function schedule() {
  stopTimer();
  if (!game || lesson || dialog.open) return;
  if (playback) {
    if (playback.playing) timer = setTimeout(() => seek(playback.index+1, true), battleDelay(1050) / playback.speed);
  } else if (game.actor === 1 && moves.length) {
    const id = scheduleId;
    timer = setTimeout(async () => {
      try {
        const index = await think(game, cards, record.hard, record.rival);
        if (scheduleId === id) advance(index);
      } catch {
        if (scheduleId === id) modal('Opponent paused', '<p>Close to retry this move.</p>');
      }
    }, battleDelay(game.attackEffect ? 1800 : 800));
  }
}

const whatIfButton = '<button class="pill pill-solid" data-act="what-if">What if?</button>';
function matchControls() {
  const logbook = location.hash === '#logbook';
  const exit = logbook ? 'logbook' : 'lobby';
  const label = logbook ? 'Captain’s log' : 'Lobby';
  const back = `<button class="plain" data-act="${exit}">${icon('back')} ${label}</button>`;
  const leave = `<button class="pill" data-act="${exit}">${label}</button>`;
  const rival = typeof record.rival === 'string'
    ? 'The ' + record.rival.charAt(0).toUpperCase() + record.rival.slice(1) : undefined;
  if (onBattleChange) {
    const chart = record.daily ? '#daily' : '#voyage';
    return {
      rival, back: `<a class="plain" href="${chart}">${icon('back')} Chart</a>`,
      finish: `<a class="pill pill-solid" href="${chart}">Return to chart</a>`,
    };
  }
  if (alternate) {
    const a = alternate, original = a.originalResult;
    const result = (turn, winner, life) => `${winner ? 'Loss' : 'Win'} · Turn ${turn} · Life ${life.join('–')}`;
    const rewind = '<button class="pill" data-act="rewind">Retry decision</button>';
    const earlier = a.earlier ? '<button class="pill" data-act="earlier">Go earlier</button>' : '';
    const atChoice = record.actions.length === a.index;
    return {
      back, rival, title: game.winner ? 'Practice loss' : 'Practice win',
      banner: game.phase === 'over' ? '' : `<div class="save line">
        <span><b>What if? · Turn ${a.turn}</b><br>Original move · ${esc(a.previous)}
          <br><small>Practice only. The original result stays on file.</small></span>
        ${atChoice ? '' : rewind}${earlier}</div>`,
      finish: `<p>Original · ${result(original.turn, original.winner, original.life)}<br>
        Practice · ${result(game.turn, game.winner, game.players.map(p => p.life.length))}</p>
        ${rewind}${earlier}${leave}`,
    };
  }
  if (playback) return {
    back, rival,
    banner: game.phase === 'over' ? '' : `<div class="save line">
      <span>Play a turning point from this battle.</span>${whatIfButton}</div>`,
    finish: `${whatIfButton} <button class="pill" data-act="replay">Watch again</button> ${leave}`,
  };
  return {
    finish: `${whatIfButton} <button class="pill" data-act="rematch">Rematch</button>
      <button class="pill" data-act="replay">Watch replay</button>
      <button class="pill" data-act="lobby">Change decks</button>`,
  };
}

function render() {
  moves = playback ? [] : legal(game, cards);
  const opened = [...root.querySelectorAll('.match details')].map(d => d.open);
  const offsets = [...root.querySelectorAll('.row')].map(el => el.scrollLeft);
  root.innerHTML = table(game, cards, record.pair, game.actor === 0 ? moves : [], playback, matchControls());
  root.querySelectorAll('details').forEach((d,i) => d.open = !!opened[i]);
  root.querySelectorAll('.row').forEach((row,i) => row.scrollLeft = offsets[i] || 0);
  schedule();
}
root.addEventListener('input', e => {
  if (e.target.id !== 'seek') return;
  // Retain the slider during a drag.
  playback.playing = false;
  stopTimer();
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
  if (!game && ['card','log','trash','move','replay','undo','restart'].includes(act)) return;
  switch (act) {
    case 'close': dialog.close(); break;
    case 'glossary': modal('Game terms', glossary()); break;
    case 'learn': learn(i); break;
    case 'answer': learn(window.history.state.step, i); break;
    case 'lesson': showLesson(window.history.state?.tutorialPath ?? []); break;
    case 'lobby': if (rulebook) location.assign('arena/'); else showLobby(true); break;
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
    case 'reset': edit(editing, true); break;
    case 'save':
      draft.cards = draft.cards.filter(([n]) => n);
      pair[editing] = restoreDeck(draft);
      dialog.close();
      update();
      break;
    case 'play': start(fresh()); break;
    case 'resume': start(saved); break;
    case 'watch': simulate(1); break;
    case 'simulate': simulate(100); break;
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
      const data = { version: record.version, seed: record.seed, pair: record.pair, hard: record.hard, rival: record.rival, winner: game.winner,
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
        `<p><a href="${rulebook ? './' : '../'}#card=${id}" target="_blank">${esc(cards[id].n)} · ${id}</a></p>`).join('') || '<p>Empty</p>');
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
    case 'what-if': whatIf(record); break;
    case 'rewind': whatIf(alternate.original, alternate.index + 1); break;
    case 'earlier': whatIf(alternate.original, alternate.index); break;
    case 'logbook': route(); break;
    case 'next': seek(playback.index+1); break;
    case 'prev': seek(playback.index-1); break;
    case 'toggle': seek(playback.index === playback.last ? 0 : playback.index, !playback.playing); break;
    case 'speed': playback.speed = playback.speed === 8 ? 1 : playback.speed * 2; render(); break;
  }
});

async function init() {
  const response = await fetch(new URL('../data/cards.json',import.meta.url));
  if (!response.ok) throw new Error(response.status);
  const data = await response.json();
  cards = Object.fromEntries(data.cards.map(c => [c.id,c]));
  decks.forEach(d => validateDeck(d, cards));
  try {
    const state = !rulebook && JSON.parse(localStorage.getItem(key));
    if (state) {
      // Update unedited lobby defaults only. Recordings always use their exact old lists.
      pair = restorePair(state.pair).map((deck,i) => !state.deckVersion && !state.pair[i].custom
        ? decks.find(d => d.id === deck.id) : deck);
      hard = !!state.hard;
      for (const r of state.history || []) {
        try { history.push({ ...r, pair: restorePair(r.pair) }); }
        catch { /* One unavailable deck should not block the rest of the history. */ }
      }
      if (state.saved) {
        const r = { ...state.saved, pair: restorePair(state.saved.pair) };
        if (restore(r, cards).game.phase !== 'over') saved = r;
      }
    }
  } catch { /* Invalid or unavailable local data should never prevent a new game. */ }
  voyage = mountVoyage({root, cards, modal, playBattle, watch, whatIf, practice});
  window.addEventListener('hashchange', route);
  route();
}
init().catch(err => {
  console.error(err);
  if (rulebook) rulebook.hidden = false;
  root.innerHTML = `<p>Couldn’t load the ${rulebook?'tutorial':'Arena'}. Check your connection and <a href="${rulebook?'tutorial.html':'./'}">try again</a>.</p>`;
});

// Pause the table and capture a sanitized snapshot while composing feedback.
let held = false, afterReport;
window.playtestTransition = (fn, ms) => setTimeout(() => {
  if (held) afterReport = fn;
  else fn();
}, ms);

const describeDeck = d => d && ({ leader:d.leader, cards:d.cards.map(([n,id])=>[n,id]) });
window.playtestGame = {
  pause() {
    held = true;
    stopTimer();
  },
  resume() {
    held = false;
    if (afterReport) {
      const fn = afterReport;
      afterReport = null;
      fn();
    }
    schedule();
  },
  state() {
    const context = voyage?.snapshot() || {};
    const { run, exercise, scenario } = context;
    const result = {};
    if (['course','training','battle'].includes(scenario) && run) {
      result.voyage = { seed:run.seed, daily:run.daily, wins:run.wins, phase:run.phase,
        rival:run.encounter?.rival, leader:run.leader, picks:run.picks.map(p=>p.ids), deck:describeDeck(run.deck) };
    }
    if (root.dataset.view==='trial' && exercise) {
      result.trial = { puzzle:exercise.index, card:exercise.id, steps:exercise.path.slice(-32) };
    }
    if (rulebook && !rulebook.hidden) return result;
    if (root.querySelector('.basics')) result.step = cardStep;
    if (lesson) result.lesson = lessonPath.slice();
    if (game && record) {
      const index = playback?.index ?? record.actions.length;
      result.battle = {
        mode:lesson?'tutorial':playback?'replay':alternate?'what if':onBattleChange?'voyage':'practice',
        seed:record.seed, turn:game.turn, phase:game.phase, actor:game.actor, active:game.active,
        rival:record.rival, hard:record.hard, decks:record.pair.map(describeDeck),
        players:game.players.map(p=>({life:p.life.length, handSize:p.hand.length, don:p.don,
          ready:p.ready, field:p.units.map(u=>({id:u.id,rested:u.rested,don:u.don}))})),
        index, version:record.version ?? 1,
        actions:record.actions.slice(Math.max(0,index-300),index).map(move=>Number.isInteger(move)?move:
          Object.fromEntries(Object.entries(move).filter(([key,v])=>
            ['type','kind','side','index','from','to','hand','count','cost','pick'].includes(key) &&
            (Number.isInteger(v) || (typeof v==='string' && /^[\w-]{1,32}$/.test(v))))))
      };
    } else if (root.querySelector('.intro')) result.decks = pair.map(describeDeck);
    return structuredClone(result);
  },
  privateNames() {
    return [...pair,...(record?.pair || []),...history.flatMap(r=>r.pair),...(saved?.pair||[])]
      .map(d=>d.workshopName).filter(Boolean);
  }
};
