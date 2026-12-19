import { decks, poolFor, validateDeck } from './arena/decks.mjs';

const shelf = 'logpose.workshop.v1';
const total = deck => deck.cards.reduce((n, row) => n + row[0], 0);

export function playableIds(cards) {
  return new Set(decks.flatMap(d => [d.leader, ...poolFor(d.leader, cards)]));
}

// Preferences only select an existing print. The card number controls the
// rules, the four-copy limit and which Leader may use the card.
export function preferredPrints(deck, cards) {
  const safe = {};
  for (const id of [deck.leader, ...deck.cards.map(([, id]) => id)]) {
    const pid = deck.preferred?.[id];
    if (pid && cards[id]?.p?.some(([print]) => print === pid)) safe[id] = pid;
  }
  return safe;
}

function readShelf(cards) {
  try {
    const saved = JSON.parse(localStorage.getItem(shelf));
    if (!Array.isArray(saved)) return [];
    return saved.filter(d => {
      if (typeof d?.uid !== 'string' || !/^[a-f0-9-]+$/.test(d.uid) || typeof d.name !== 'string' ||
          !decks.some(s => s.leader === d.leader) || !Array.isArray(d.cards)) return false;
      const pool = new Set(poolFor(d.leader, cards));
      return d.cards.every(row => Array.isArray(row) && Number.isInteger(row[0]) &&
        row[0] >= 1 && row[0] <= 4 && pool.delete(row[1]));
    }).map(d => ({ ...d, preferred: preferredPrints(d, cards) }));
  } catch { return []; }
}

export function loadPracticeDeck(uid, cards) {
  const draft = readShelf(cards).find(d => d.uid === uid);
  if (!draft) throw new Error('This deck is no longer in the workshop on this device.');
  const stock = decks.find(d => d.leader === draft.leader);
  const name = draft.name.trim().slice(0, 40) || stock.name;
  const deck = { ...stock, name, workshopName: name, custom: true, cards: draft.cards, preferred: draft.preferred };
  validateDeck(deck, cards);
  return deck;
}

function drawFive(deck) {
  const pile = deck.cards.flatMap(([n, id]) => Array(n).fill(id));
  return Array.from({length: 5}, () => pile.splice(Math.floor(Math.random() * pile.length), 1)[0]);
}

export function workshop({ dialog, cards, saved, curve, image, esc, copy }) {
  const $ = sel => dialog.querySelector(sel);
  const name = d => d.name.trim() || cards[d.leader].n;
  const leaders = decks.map(d => d.leader);
  const print = id => active?.preferred?.[id] || cards[id].p[0][0];
  const thumb = id => `<span class="wk-art" aria-hidden="true">${esc(cards[id].id)}<img alt="" loading="lazy"
    src="${image(print(id))}" referrerpolicy="no-referrer"></span>`;
  let list = readShelf(cards), active, pending, filter, query, persisted = true;

  function save() {
    try {
      localStorage.setItem(shelf, JSON.stringify(list));
      persisted = true;
    } catch { persisted = false; }
    status();
  }

  function status(msg) {
    const place = $('#wk-status');
    if (place) place.textContent = !persisted ? 'Storage unavailable. Edits will be lost when you leave.' : msg || 'Saved on this device';
  }

  function selectDeck(fromSaved = false) {
    active = null;
    const focusId = pending?.card.id;
    const compatible = id => !focusId || focusId === id || poolFor(id, cards).includes(focusId);
    const options = leaders.filter(compatible);
    if (fromSaved) {
      const savedIds = new Set(saved().map(p => p.card.id));
      const score = id => (savedIds.has(id) ? savedIds.size + 1 : 0) +
        poolFor(id, cards).filter(base => savedIds.has(base)).length;
      options.sort((a,b) => score(b) - score(a));
    }
    const drafts = list.filter(d => compatible(d.leader));
    const heading = pending ? 'Choose a deck for ' + esc(pending.card.n) : 'Practice decks';
    dialog.innerHTML = `
      <header class="wk-top"><h2 id="wk-title">Deck workshop</h2>
        <button type="button" class="icon-btn" data-wk="close" aria-label="Close workshop">×</button></header>
      <div class="wk-choose">
        ${drafts.length ? `<h3>${heading}</h3>
          <div class="wk-decks">${drafts.map(d => `<button class="wk-deck" data-wk="select" data-id="${d.uid}">
            ${thumb(d.leader)}<span><b>${esc(name(d))}</b>${esc(cards[d.leader].n)} · ${total(d)} / 50</span>
            <strong>${pending ? 'Add' : 'Edit'} →</strong></button>`).join('')}</div>` : ''}
        <h3>${focusId ? 'Start a deck with ' + esc(pending.card.n) : 'Build a new deck'}</h3>
        <p>Choose an Arena Leader. Start from a practice list or use compatible cards from Saved. Changes stay in this browser.</p>
        <form id="wk-new">
          <label>Deck name<input name="title" maxlength="40" placeholder="My crew"></label>
          <label>Leader<select name="leader">${options.map(id => {
            const l = cards[id];
            return `<option value="${id}">${esc(l.n)} · ${id}</option>`;
          }).join('')}</select></label>
          <label>Start with<select name="source">
            <option value="stock">Practice list · 50 cards</option>
            <option value="saved" ${fromSaved ? 'selected' : ''} ${saved().length ? '' : 'disabled'}>Saved cards</option>
            <option value="empty" ${focusId && pending.card.k !== 'L' ? 'selected' : ''}>Empty deck</option>
          </select></label>
          <button class="pill pill-solid">Create deck →</button>
        </form>
        <div id="wk-preview"></div>
        <p id="wk-status" role="status"></p>
      </div>`;
    preview();
    if (!persisted) status();
  }

  function preview() {
    const leader = $('#wk-new').elements.leader.value;
    const d = decks.find(d => d.leader === leader);
    const ids = new Set(poolFor(leader, cards));
    const matches = saved().filter(p => ids.has(p.card.id));
    const l = cards[leader];
    $('#wk-preview').innerHTML = `${thumb(leader)}<div><h3>${esc(d.name)}</h3>
      <p>${esc(l.fx || d.blurb)}</p>
      <small>${ids.size} compatible cards · ${matches.length} matching saved prints</small></div>`;
  }

  function change(id, n) {
    const row = active.cards.find(row => row[1] === id);
    if (!row) {
      if (n > 0) active.cards.push([1, id]);
    } else if (row[0] + n <= 0) active.cards.splice(active.cards.indexOf(row), 1);
    else row[0] = Math.min(4, row[0] + n);
  }

  function edit(d) {
    active = d;
    let message;
    if (pending) {
      const { id, card } = pending;
      const limit = active.cards.some(([n, base]) => n === 4 && base === card.id);
      if (card.id !== d.leader) change(card.id, 1);
      d.preferred[card.id] = id;
      message = limit ? 'Already at four copies. Updated the print.' : 'Added ' + card.n + ' · ' + id;
      pending = null;
    }
    save();
    filter = d.cards.length ? 'deck' : 'all';
    query = '';
    render();
    status(message);
  }

  function printPicker(id) {
    const c = cards[id];
    if (c.p.length < 2) return `<small>${id}</small>`;
    return `<select aria-label="Print for ${esc(c.n)} · ${id}" data-print-choice="${id}">${c.p.map(([pid]) =>
      `<option ${pid === print(id) ? 'selected' : ''}>${esc(pid)}</option>`).join('')}</select>`;
  }

  function render() {
    const leader = cards[active.leader];
    dialog.innerHTML = `
      <header class="wk-top">
        <button type="button" class="icon-btn" data-wk="back" aria-label="All decks">←</button>
        <h2 class="sr-only" id="wk-title">Edit practice deck</h2>
        <input aria-label="Deck name" maxlength="40" id="wk-name" placeholder="${esc(leader.n)}" value="${esc(active.name)}">
        <b id="wk-count" aria-live="polite"></b>
        <button type="button" class="icon-btn" data-wk="close" aria-label="Close workshop">×</button>
      </header>
      <div class="wk-editor">
        <div class="wk-overview">
          <div class="wk-leader">${thumb(leader.id)}<div><small>Leader</small>
            <b>${esc(leader.n)}</b>${printPicker(leader.id)}</div></div>
          <div id="wk-stats"></div>
          <div class="wk-primary"></div>
          <div class="wk-tools">
            <button class="link-btn" data-wk="copy">Copy list</button>
            <button class="link-btn" data-wk="reset">Use practice list</button>
            <button class="link-btn" data-wk="delete">Delete</button>
          </div>
          <small id="wk-status" role="status"></small>
        </div>
        <section class="wk-collection">
          <div class="wk-filter">
            <select aria-label="Cards to show" id="wk-source"><option value="deck">In deck</option><option value="all">All playable</option><option value="saved">Saved</option></select>
            <input id="wk-search" aria-label="Find compatible cards" placeholder="Search name, effect or number" type="search">
          </div>
          <div id="wk-list"></div>
        </section>
      </div>`;
    $('#wk-source').value = filter;
    $('#wk-search').value = query;
    update();
    status();
  }

  function update() {
    const n = total(active);
    $('#wk-count').textContent = `${n} / 50`;
    $('#wk-count').classList.toggle('complete', n === 50);
    const buckets = Array(11).fill(0);
    let sum = 0, counters = 0, attacks = 0;
    for (const [qty,id] of active.cards) {
      const c = cards[id];
      buckets[Math.min(10, c.cost)] += qty;
      sum += c.cost * qty;
      if (c.ctr || c.fx?.startsWith('[Counter]')) counters += qty;
      if (c.fx?.includes('[When Attacking]')) attacks += qty;
    }
    const curveOpen = $('#wk-stats details')?.open;
    $('#wk-stats').innerHTML = `<details${curveOpen ? ' open' : ''}><summary>Cost curve · ${n ? (sum/n).toFixed(1) : '0'} average</summary>${curve(buckets)}</details>
      <p>${counters} Counters · ${attacks} When Attacking</p>`;
    const ready = n === 50;
    $('.wk-primary').innerHTML = `${ready && persisted ? `<a class="pill pill-solid" href="arena/#deck=${active.uid}">Use in Arena →</a>` :
      `<small>${!persisted ? 'Couldn’t save. Copy your list before leaving.' : (n > 50 ? 'Remove ' : 'Add ') + Math.abs(n - 50) + ' to play'}</small>`}
      <button class="pill" data-wk="draw" ${ready ? '' : 'disabled'}>Practice hand</button>`;
    renderRows();
  }

  function renderRows() {
    const ids = new Set(saved().map(p => p.card.id));
    const chosen = new Map(active.cards.map(([n,id]) => [id,n]));
    const pool = poolFor(active.leader, cards)
      .filter(id => filter === 'all' || (filter === 'deck' ? chosen : ids).has(id))
      .map(id => cards[id])
      .filter(c => [c.id,c.n,c.fx,c.tr,c.ty?.join(' ')].some(t => t?.toLowerCase().includes(query)))
      .sort((c,d) => c.cost - d.cost || c.n.localeCompare(d.n) || c.id.localeCompare(d.id));
    $('#wk-list').innerHTML = pool.map(c => {
      const id = c.id, n = chosen.get(id) || 0;
      return `<article class="wk-row">
        ${thumb(id)}
        <div class="wk-info">
          <b>${esc(c.n)}</b>
          <small>Cost ${c.cost} · ${c.pow ?? (c.k === 'S' ? 'Stage' : 'Event')}${c.ctr ? ' · +' + c.ctr + ' Counter' : ''}</small>
          ${printPicker(id)}
          ${c.fx || c.tr ? `<details><summary>Effect</summary><p>${esc([c.fx,c.tr].filter(Boolean).join(' '))}</p></details>` : ''}
        </div>
        <div class="wk-qty">
          <button class="icon-btn" data-wk="minus" data-id="${id}" aria-label="Remove one ${id}" ${n ? '' : 'disabled'}>−</button>
          <strong>${n}</strong>
          <button class="icon-btn" data-wk="plus" data-id="${id}" aria-label="Add one ${id}" ${n === 4 ? 'disabled' : ''}>+</button>
        </div>
      </article>`;
    }).join('') || '<p>No matching cards. Choose All playable or clear your search.</p>';
  }

  function practice() {
    const hand = drawFive(active).map(id => cards[id]);
    const early = hand.filter(c => c.k === 'C' && c.cost <= 2).length;
    const defense = hand.filter(c => c.ctr || c.fx?.startsWith('[Counter]')).length;
    dialog.innerHTML = `<header class="wk-top">
      <button class="icon-btn" data-wk="edit" aria-label="Return to deck">←</button>
      <h2 id="wk-title">Practice hand</h2>
      <button class="icon-btn" data-wk="close" aria-label="Close workshop">×</button></header>
      <div class="wk-choose"><h3>${esc(name(active))}</h3>
        <p>${early} low-cost Character${early === 1 ? '' : 's'} (cost ≤2) · ${defense} Counter${defense === 1 ? '' : 's'} in hand</p>
        <div class="wk-hand">${hand.map(c => `<div>${thumb(c.id)}<b>${esc(c.n)}</b>
          <small>Cost ${c.cost}${c.ctr ? ' · +' + c.ctr + ' Counter' :
            c.fx?.startsWith('[Counter]') ? ' · Counter Event' : ''}</small></div>`).join('')}</div>
        <div class="wk-tools"><button class="pill pill-solid" data-wk="draw">Redraw five</button>
        <button class="pill" data-wk="edit">Edit deck</button></div>
      </div>`;
    $('[data-wk=draw]').focus({preventScroll:true});
  }

  dialog.addEventListener('error', e => {
    if (e.target.matches('img')) e.target.hidden = true;
  }, true);
  dialog.addEventListener('submit', e => {
    e.preventDefault();
    const {leader, title, source} = e.target.elements;
    const stock = decks.find(d => d.leader === leader.value);
    const d = { uid: crypto.randomUUID(), name: title.value.trim() || stock.name,
      leader: stock.leader, cards: [], preferred: {} };
    if (source.value === 'stock') d.cards = structuredClone(stock.cards);
    if (source.value === 'saved') {
      const allowed = new Set(poolFor(d.leader,cards));
      active = d;
      for (const p of saved()) {
        if (allowed.has(p.card.id)) change(p.card.id, 1);
        if (p.card.id === d.leader || allowed.has(p.card.id)) d.preferred[p.card.id] ??= p.id;
      }
    }
    list.unshift(d);
    edit(d);
  });
  dialog.addEventListener('input', e => {
    if (e.target.id === 'wk-name') { active.name = e.target.value; save(); }
    if (e.target.id === 'wk-search') { query = e.target.value.trim().toLowerCase(); renderRows(); }
  });
  dialog.addEventListener('change', e => {
    if (e.target.name === 'leader') preview();
    if (e.target.id === 'wk-source') { filter = e.target.value; renderRows(); }
    const id = e.target.dataset.printChoice;
    if (!id) return;
    active.preferred[id] = e.target.value;
    save();
    const img = e.target.closest('.wk-row, .wk-leader').querySelector('img');
    img.hidden = false;
    img.src = image(e.target.value);
  });
  dialog.addEventListener('click', async e => {
    const b = e.target.closest('[data-wk]');
    if (!b) { if (e.target === dialog) dialog.close(); return; }
    const {wk, id} = b.dataset;
    switch (wk) {
      case 'close': dialog.close(); break;
      case 'back': selectDeck(); break;
      case 'select': edit(list.find(d => d.uid === id)); break;
      case 'edit': render(); break;
      case 'delete':
        if (confirm('Delete “' + name(active) + '” from this device?')) {
          list.splice(list.indexOf(active), 1);
          save();
          selectDeck();
        }
        break;
      case 'reset':
        if (confirm('Replace the cards in this deck with the original practice list?')) {
          active.cards = structuredClone(decks.find(d => d.leader === active.leader).cards);
          save();
          render();
        }
        break;
      case 'copy': {
        const text = [[1,active.leader], ...active.cards].map(([n,id]) => n + 'x' + id).join('\n');
        status(await copy(text) ? 'Copied deck list' : 'Could not copy list');
        break;
      }
      case 'draw': practice(); break;
      case 'plus': case 'minus': {
        const scroll = $('.wk-collection').scrollTop;
        change(id, wk === 'plus' ? 1 : -1);
        save();
        update();
        $('.wk-collection').scrollTop = scroll;
        const same = $(`[data-wk="${wk}"][data-id="${id}"]`);
        if (same) (same.disabled ? same.parentElement.querySelector('button:enabled') : same).focus({ preventScroll: true });
        break;
      }
    }
  });
  dialog.addEventListener('close', () => {
    if (UI.overlay.has('workshop')) UI.overlay.closed('workshop');
  });
  return function open(card, fromSaved = false) {
    if (dialog.open) return;
    if (persisted) list = readShelf(cards);
    pending = card;
    selectDeck(fromSaved);
    dialog.showModal();
    UI.overlay.open('workshop', () => dialog.close());
  };
}
