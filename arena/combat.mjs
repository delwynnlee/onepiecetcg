import { battleDelay, cue } from './sound.mjs';

// Render the transition without delaying the engine. A guided turn can cover
// several replies. Read the combat score from the new lines only, since the
// units involved may already have left the board or lost their power bonus.
export function battleEvents(before, after, move) {
  const events = [];
  const emit = (type, values = {}) => events.push({ type, ...values });
  const side = before.actor;
  const enemy = 1 - before.active;
  const log = after.log.slice(before.log.length);
  const score = log.join('\n').match(/^(\d+) vs (\d+) · (Hit|Defended)\./m);
  const battle = move.type === 'attack' ? move : before.battle;
  const actor = after.players[side];
  const was = before.players[side];
  const placed = actor.units.length > was.units.length;
  const placement = placed ? actor.units.length - 1 : null;
  if (move.type === 'play' || move.type === 'replace') emit('play', { side, index: placement });
  if (move.type === 'attach' || move.type === 'leader' || move.type === 'stage' || move.type === 'effect') {
    const target = move.side ?? side;
    const index = move.to;
    const gain = actor.units[index]?.don - was.units[index]?.don;
    if (side === target && gain > 0) emit('charge', { side, index, gain });
    else if (index != null) emit('effect', { side: target, index });
  }
  if (move.type === 'attack') emit('attack', { side, from: move.from, to: move.to });
  if (move.type === 'block') emit('block', { side, from: before.battle.to, to: move.from });
  if (move.type === 'counter') {
    const bonus = log.join(' ').match(/\(\+(\d+)\)/);
    emit('counter', { side, index: battle.to, bonus: bonus?.[1] });
  }
  if (score && battle) {
    let target = move.type === 'block' ? move.from : battle.to;
    const guarded = score[3] === 'Defended' || log.some(l => l.endsWith('survives the battle.'));
    const removed = target > 0 && !guarded;
    if (move.type === 'effect' && move.side === enemy && move.to < target &&
        after.players[enemy].units.length < before.players[enemy].units.length) target--;
    const damage = before.players[enemy].life.length - after.players[enemy].life.length;
    const label = guarded ? (score[3] === 'Defended' ? 'Defended' : 'Survived') :
      removed ? 'K.O.' : damage ? `−${damage} Life` : 'Final hit';
    emit('result', { side: enemy, index: removed ? null : target, label, guarded, removed,
      attack: Number(score[1]), defense: Number(score[2]) });
  } else if (move.type === 'effect' && !after.battle &&
      after.players[move.side]?.units.length < before.players[move.side]?.units.length) {
    emit('removed', { side: move.side, returned: log.some(l => l.endsWith('returns to hand.')) });
  }
  if (after.battle && move.type !== 'attack' && (!before.battle || score)) {
    emit('attack', { side: after.active, from: after.battle.from, to: after.battle.to, delay: score ? 490 : 0 });
  }
  if (after.phase === 'trigger' && before.phase !== 'trigger') emit('trigger', { side: after.actor });
  if (before.phase !== 'mulligan' && after.players[0].hand.length > before.players[0].hand.length) {
    emit('draw', { side: 0, fromLife: after.players[0].life.length < before.players[0].life.length });
  }
  if (after.phase === 'over') emit('finish', { won: after.winner === 0 });
  return events;
}

export function combat(root, before, after, move) {
  const board = root.querySelector('.match, .lesson');
  if (!board || !before || !move) return;
  const events = battleEvents(before, after, move);
  const bounds = board.getBoundingClientRect();
  const layer = document.createElement('div');
  layer.className = 'combat-layer';
  layer.setAttribute('aria-hidden', 'true');
  board.append(layer);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  function at(el, row = board) {
    const limit = row.getBoundingClientRect();
    const rect = el?.getBoundingClientRect() || limit;
    return {
      x: clamp(rect.left + rect.width / 2, limit.left + 8, limit.right - 8) - bounds.left,
      y: rect.top + rect.height / 2 - bounds.top,
    };
  }
  function field(side) { return board.querySelector(side ? '.opponent' : '.player'); }
  function unit(side, index) {
    const row = field(side).querySelector('.row');
    return at(row.querySelector(`[data-ref="${side} units ${index}"] .art`), row);
  }
  function overlay(name, {x, y}, delay = 0) {
    const el = document.createElement('div');
    el.className = 'combat-' + name;
    Object.assign(el.style, { left: x + 'px', top: y + 'px', animationDelay: battleDelay(delay) + 'ms' });
    el.addEventListener('animationend', () => el.remove(), { once: true });
    layer.append(el);
    return el;
  }
  function streak(name, start, end, delay) {
    const ray = overlay(name, start, delay);
    const dx = end.x - start.x, dy = end.y - start.y;
    ray.style.width = Math.hypot(dx, dy) + 'px';
    ray.style.rotate = Math.atan2(dy, dx) + 'rad';
  }
  function badge(pos, label, guard, delay = 0, detail = '') {
    const el = overlay('badge', pos, delay);
    el.classList.toggle('guard', guard);
    el.textContent = label;
    if (detail) {
      const note = document.createElement('small');
      note.textContent = detail;
      el.append(note);
    }
    const half = el.offsetWidth / 2;
    el.style.left = clamp(pos.x, half, bounds.width - half) + 'px';
  }
  if (!board.matches('.trial')) {
    const result = events.find(e => e.type === 'result');
    const sound = after.phase === 'over' ? (after.winner ? 'defeat' : 'victory') :
      result ? (result.guarded ? 'block' : 'hit') : events[0]?.type === 'draw' ? 'draw' : move.type;
    cue(sound);
  }
  for (const e of events) {
    const { side, index } = e;
    switch (e.type) {
      case 'play':
        overlay('landing', unit(side, index));
        break;
      case 'draw': {
        const hand = field(0).querySelector('.hand');
        const art = hand?.lastElementChild?.querySelector('.art');
        if (!art?.offsetWidth) break;
        const from = at(field(0).querySelector(e.fromLife ? '.hearts' : '.draw-stack'), field(0));
        const to = at(art, hand);
        const sleeve = overlay('draw', from);
        sleeve.style.setProperty('--dx', to.x - from.x + 'px');
        sleeve.style.setProperty('--dy', to.y - from.y + 'px');
        break;
      }
      case 'charge':
        streak('pulse', at(field(side).querySelector('.supply, .energy'), field(side)), unit(side,index));
        badge(unit(side,index), '+' + e.gain + ' DON!!', true, 100);
        break;
      case 'effect': overlay('landing', unit(side,index)); break;
      case 'attack': {
        const dest = e.to && after.players[1-side].units.length < before.players[1-side].units.length ? null : e.to;
        streak('slash', unit(side,e.from), unit(1-side,dest), e.delay);
        overlay('spark', unit(1-side,dest), (e.delay || 0) + 155);
        break;
      }
      case 'block':
        streak('pulse', unit(side, e.to), unit(side, e.from));
        overlay('shield', unit(side, e.to));
        if (!events.some(e => e.type === 'result')) badge(unit(side,e.to), 'Blocked', true);
        break;
      case 'counter':
        overlay('shield', unit(side,index));
        if (e.bonus && !events.some(e => e.type === 'result')) badge(unit(side,index), '+' + e.bonus, true);
        break;
      case 'result': {
        const pos = unit(side, index);
        if (e.removed) overlay('shards', pos);
        const label = e.attack.toLocaleString('en-US') + ' vs ' + e.defense.toLocaleString('en-US');
        badge(pos, e.label, e.guarded, move.type === 'attack' ? 165 : 0, label);
        break;
      }
      case 'removed':
        overlay('shards', unit(side,null));
        badge(unit(side,null), e.returned ? 'To hand' : 'K.O.', false);
        break;
      case 'trigger':
        overlay('trigger', at(field(side).querySelector('.hearts'),field(side))).textContent = 'Trigger';
        break;
      case 'finish':
        if (e.won) overlay('finale', at(board.querySelector('.finish, .coach h1')));
        break;
    }
  }
}
