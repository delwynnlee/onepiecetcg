import { choices, actionLabel, esc, icon } from './views.mjs';
import { power } from './engine.mjs';
import { audioSettings, cue, soundtrack } from './sound.mjs';
export { battleDelay } from './sound.mjs';

// Every shortcut maps back to the legal move in the current position. Never
// commit a target automatically if the card has two distinct ways to use it.
function selection(button, { game, cards, moves }) {
  if (!game || !moves.length || game.actor !== 0) return;
  if (button.matches('.supply')) return { button, actions: moves.filter(m => m.type === 'attach'), area: 'supply' };
  const [side, area, pos] = button.dataset.ref.split(' '), index = Number(pos);
  if (side !== '0') return;
  const p = game.players[0];
  const card = cards[area === 'hand' ? p.hand[index] : area === 'stage' ? p.stage.id : p.units[index].id];
  return { button, actions: choices(moves, area, index), card, area, index };
}

function targets({ actions, area }, el) {
  const ref = el?.closest('.piece')?.dataset.ref;
  if (area === 'supply') return actions.filter(m => ref === '0 units ' + m.to);
  return actions.filter(m => {
    if (m.type === 'attach' || m.to == null) return false;
    const side = m.side ?? (m.type === 'attack' ? 1 : 0);
    return ref === side + ' units ' + m.to;
  });
}

function preview(sel, move, { game, cards }) {
  if (move.type === 'attack') {
    const a = power(game, cards, 0, move.from), b = power(game, cards, 1, move.to);
    return `${a} vs ${b} · ${a >= b ? 'On target' : 'Below defense'}`;
  }
  if (move.type === 'attach') {
    const n = power(game, cards, 0, move.to);
    const projected = structuredClone(game);
    projected.players[0].units[move.to].don++;
    return `${n} → ${power(projected, cards, 0, move.to)} power`;
  }
  return actionLabel(game, cards, move, sel.card, sel.index);
}

function palette(sel, state) {
  const { card, area, actions, index, button } = sel;
  const { game, cards, moves } = state;
  const label = area === 'supply' ? '<b>Give 1 DON!!</b>' :
    `<button class="inspect plain" data-act="card" data-ref="${button.dataset.ref}">${icon('watch')} ${esc(card.n)}</button>`;
  const caption = area === 'supply' ? 'Choose an ally to boost' :
    actions.some(m => m.type === 'attack') ? 'Choose a highlighted defender or action' : '';
  return `<div class="tactic-header">${label}<small>${caption}</small>
    <button class="cancel plain" aria-label="Cancel selection">${icon('close')}</button></div>
    <div class="tactics">${actions.map(m => {
      const label = area === 'supply' ? esc(cards[game.players[0].units[m.to].id].n) + (m.to ? ' #' + m.to : ' · Leader') :
        actionLabel(game, cards, m, card, index);
      return `<button class="pill" data-act="move" data-n="${moves.indexOf(m)}">${label}</button>`;
    }).join('')}</div>`;
}

export function installBattle(root, state, onMove, modal) {
  let chosen, drag, suppress, keyboard;
  const get = selector => root.querySelector(selector);
  const all = selector => root.querySelectorAll(selector);
  const source = el => el?.closest('.match .piece.enabled, .match .supply:enabled');
  function clearSelection(focus = false) {
    all('.selected, .candidate, .aimed').forEach(el => el.classList.remove('selected','candidate','aimed'));
    const center = get('.selecting');
    if (center) {
      center.querySelector('.palette')?.remove();
      center.classList.remove('selecting');
    }
    if (focus) chosen?.button.focus({ preventScroll: true });
    chosen = null;
  }
  function highlight(sel) {
    sel.button.classList.add('selected');
    for (const tile of all('.match .piece')) {
      if (targets(sel, tile).length) tile.classList.add('candidate');
    }
  }
  function choose(sel, keyboard) {
    const center = get('.match .center');
    if (!center || !sel?.actions.length) return;
    clearSelection();
    chosen = sel;
    highlight(sel);
    center.classList.add('selecting');
    center.insertAdjacentHTML('beforeend', `<div class="palette">${palette(sel, state())}</div>`);
    cue('select');
    if (keyboard) center.querySelector('.tactics .pill')?.focus();
    center.scrollIntoView({ block: 'nearest' });
  }
  function commit(m) {
    const { moves } = state();
    const index = moves.indexOf(m);
    clearSelection();
    if (index !== -1) onMove(index);
  }
  function cancelDrag() {
    drag?.line?.remove();
    get('.drop-zone')?.classList.remove('drop-zone');
    drag = null;
  }
  // Read a printed card without covering the target or intercepting a drag.
  // Only use the face already visible in the row, including alternate prints.
  let lens, timer;
  function dismissLens() {
    clearTimeout(timer);
    lens?.remove();
    lens = null;
  }
  root.addEventListener('pointerover', event => {
    if (event.pointerType !== 'mouse' || event.buttons || !document.documentElement.hasAttribute('data-sea')) return;
    const tile = event.target.closest('.match .piece, .pack [data-exp=info]');
    if (!tile || tile.contains(event.relatedTarget) || chosen || drag) return;
    dismissLens();
    timer = setTimeout(() => {
      const face = tile.querySelector('.art img:not([hidden])');
      if (!face?.naturalWidth || !tile.matches(':hover') || document.querySelector('dialog[open]')) return;
      lens = face.cloneNode();
      lens.className = 'card-lens';
      lens.style[event.clientX < innerWidth/2 ? 'right' : 'left'] = '2vw';
      document.body.append(lens);
    }, 300);
  });
  root.addEventListener('pointerout', event => {
    const tile = event.target.closest('.piece, [data-exp=info]');
    if (tile && !tile.contains(event.relatedTarget)) dismissLens();
  });
  root.addEventListener('pointerdown', dismissLens);
  document.addEventListener('keydown', dismissLens);
  window.addEventListener('scroll', dismissLens, true);
  window.addEventListener('blur', dismissLens);
  function update() {
    dismissLens();
    cancelDrag();
    clearSelection();
    if (root.dataset.view) return;
    const game = state().game;
    if (keyboard && game && document.activeElement === document.body && get('.match:not(:has(.playback))')) {
      const first = game.phase === 'main' ? get('.piece.enabled') : null;
      (first || get('.prompt button:enabled, .finish .pill, .piece.enabled'))?.focus();
    }
    const playing = game && game.phase !== 'over' && get('.match, .lesson');
    const critical = playing && game.turn > 0 && game.players.some(p => p.life.length < 2);
    soundtrack(!playing ? 'off' : critical ? 'critical' : 'battle');
  }
  // Rendering a new step replaces the board. A pointer from the previous
  // position must never carry over and commit a choice in the new position.
  new MutationObserver(update).observe(root, { childList: true });

  root.addEventListener('click', e => {
    if (suppress) {
      e.preventDefault();
      e.stopPropagation();
      suppress = false;
      return;
    }
    if (e.target.closest('[data-act="mixer"]')) {
      e.stopPropagation();
      modal('Sound & battle pace', audioSettings());
      return;
    }
    if (!get('.match')) return;
    const tile = source(e.target);
    const selected = chosen && targets(chosen, e.target);
    if (e.target.closest('.cancel') || tile && chosen?.button === tile) {
      e.stopPropagation();
      clearSelection(true);
    } else if (selected?.length) {
      e.stopPropagation();
      if (selected.length === 1) commit(selected[0]);
      else choose({ ...chosen, actions: selected }, e.detail === 0);
    } else if (tile) {
      const sel = selection(tile, state());
      if (!sel?.actions.length) return;
      e.stopPropagation();
      choose(sel, e.detail === 0);
    } else if (!e.target.closest('.palette')) clearSelection();
  }, true);
  document.addEventListener('keydown', e => {
    keyboard = true;
    if (e.key === 'Escape' && !document.querySelector('dialog[open]')) {
      cancelDrag();
      clearSelection(true);
    }
  });

  root.addEventListener('pointerdown', e => {
    keyboard = false;
    suppress = false;
    const button = source(e.target);
    if (!button || !e.isPrimary || e.button !== 0) return;
    const sel = selection(button, state());
    if (!sel?.actions.some(m => ['attack','attach','play','leader','stage','counter'].includes(m.type))) return;
    drag = { sel, startX: e.clientX, startY: e.clientY, pointer: e.pointerId };
  });
  root.addEventListener('pointermove', e => {
    if (!drag || drag.pointer !== e.pointerId) return;
    const { sel, startX, startY } = drag;
    const dx = e.clientX - startX, dy = e.clientY - startY;
    if (!drag.line) {
      if (Math.hypot(dx, dy) < 9) return;
      if (e.pointerType !== 'mouse' && sel.button.closest('.row') && Math.abs(dx) > Math.abs(dy)) {
        cancelDrag(); // leave horizontal hand scrolling native
        return;
      }
      clearSelection();
      highlight(sel);
      root.setPointerCapture(e.pointerId);
      const line = drag.line = document.createElement('div');
      line.className = 'aim-line';
      line.setAttribute('aria-hidden','true');
      line.innerHTML = '<i></i><b></b>';
      document.body.append(line);
      line.style.left = startX + 'px';
      line.style.top = startY + 'px';
    }
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const zone = el?.closest('.player .lineup');
    const target = el?.closest('.piece');
    let matches = targets(sel, el);
    const fromHand = sel.area === 'hand';
    if (zone && fromHand && !matches.length) {
      matches = sel.actions.filter(m => m.type === 'play' || m.type === 'counter');
    }
    get('.aimed')?.classList.remove('aimed');
    get('.drop-zone')?.classList.remove('drop-zone');
    if (matches.length) {
      if (zone && fromHand && matches.some(m => m.to == null)) zone.classList.add('drop-zone');
      else target?.classList.add('aimed');
    }
    const { line } = drag;
    drag.matches = matches;
    const ray = line.firstChild, tag = line.lastChild;
    ray.style.width = Math.hypot(dx, dy) + 'px';
    ray.style.rotate = Math.atan2(dy, dx) + 'rad';
    line.classList.toggle('valid', matches.length > 0);
    tag.innerHTML = matches.length === 1 ? preview(sel, matches[0], state()) :
      matches.length > 1 ? 'Choose an effect' : fromHand ? 'Drop on your field' :
      sel.area === 'supply' ? 'Drag to an ally' : 'Drag to a target';
    tag.style.left = Math.max(8, Math.min(innerWidth - tag.offsetWidth - 8, e.clientX - tag.offsetWidth/2)) + 'px';
    tag.style.top = Math.max(8, e.clientY - 55) + 'px';
  });
  root.addEventListener('pointerup', e => {
    if (!drag || drag.pointer !== e.pointerId) return;
    const { sel, line, matches } = drag;
    cancelDrag();
    if (!line) return;
    suppress = true;
    setTimeout(() => { suppress = false; }, 180);
    clearSelection();
    if (matches?.length === 1) commit(matches[0]);
    else if (matches?.length) choose({ ...sel, actions: matches }, false);
  });
  root.addEventListener('pointercancel', () => {
    if (drag?.line) clearSelection();
    cancelDrag();
  });
}
