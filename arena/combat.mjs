// A guided move may include a whole defense and the opponent's next attack.
// Read only the new part of the log, never hold up input or change game state.
export function combat(root, before, after, move) {
  const attack = move.type === 'attack' ? move : null;
  const battle = attack || before.battle;
  if (!battle && !after.battle) return;
  const log = after.log.slice(before.log.length);
  const score = log.join('\n').match(/^(\d+) vs (\d+) · (Hit|Defended)\./m);
  const incoming = !attack && after.battle && (!before.battle || score);
  if (!incoming && !score && move.type === 'pass') return;

  const board = root.querySelector('.match, .lesson');
  const bounds = board.getBoundingClientRect();
  const layer = document.createElement('div');
  layer.className = 'combat-layer';
  layer.setAttribute('aria-hidden', 'true');
  board.append(layer);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  function point(side, index) {
    const row = board.querySelector(side ? '.opponent .row' : '.player .row');
    const area = row.getBoundingClientRect();
    const art = row.querySelector(`[data-ref="${side} units ${index}"] .art`);
    // A K.O. can leave an empty slot. Avoid pointing at the next card.
    const rect = art?.getBoundingClientRect() || area;
    return {
      x: clamp(rect.left + rect.width / 2, area.left + 8, area.right - 8) - bounds.left,
      y: rect.top + rect.height / 2 - bounds.top,
    };
  }
  function overlay(name, { x, y }, delay) {
    const el = document.createElement('div');
    el.className = 'combat-' + name;
    Object.assign(el.style, { left: x + 'px', top: y + 'px', animationDelay: delay + 'ms' });
    el.addEventListener('animationend', () => el.remove(), { once: true });
    layer.append(el);
    return el;
  }
  function strike(side, { from, to }, delay) {
    if (attack && to && after.players[1 - side].units.length < before.players[1 - side].units.length) to = null;
    const start = point(side, from), end = point(1 - side, to);
    const dx = end.x - start.x, dy = end.y - start.y;
    const slash = overlay('slash', start, delay);
    slash.style.width = Math.hypot(dx, dy) + 'px';
    slash.style.rotate = Math.atan2(dy, dx) + 'rad';
    overlay('spark', end, delay + 155);
  }
  function badge(side, index, label, guard, delay = 0) {
    const at = point(side, index);
    const el = overlay('badge', at, delay);
    el.classList.toggle('guard', guard);
    el.textContent = label;
    if (score) {
      const detail = document.createElement('small');
      detail.textContent = `${(+score[1]).toLocaleString('en-US')} vs ${(+score[2]).toLocaleString('en-US')}`;
      el.append(detail);
    }
    const half = el.offsetWidth / 2;
    el.style.left = clamp(at.x, half, bounds.width - half) + 'px';
  }

  const defender = 1 - before.active;
  if (attack) strike(before.active, attack, 0);
  if (incoming) strike(after.active, after.battle, score ? 480 : 0);

  if (score && battle) {
    let target = move.type === 'block' ? move.from : battle.to;
    const defended = score[3] === 'Defended';
    const survived = log.includes('Kaido survives the battle.');
    const removed = target && !defended && !survived;
    // A removal effect can shift a surviving target before the battle.
    if (move.type === 'effect' && move.side === defender && move.to < target &&
        after.players[defender].units.length < before.players[defender].units.length) target--;
    const label = defended ? 'Defended' : survived ? 'Survived' : removed ? 'K.O.' :
      before.players[defender].life.length ? '−1 Life' : 'Final hit';
    badge(defender, removed ? null : target, label, defended || survived, attack ? 165 : 0);
  } else if (move.type === 'block') {
    badge(defender, move.from, 'Blocked', true);
  } else if (move.type === 'counter') {
    const bonus = log.join(' ').match(/\(\+(\d+)\)/);
    if (bonus) badge(defender, battle.to, '+' + bonus[1], true);
  } else if (move.type === 'effect' && !after.battle) {
    badge(move.side, null, log.some(l => l.endsWith('returns to hand.')) ? 'To hand' : 'K.O.', false);
  }
}
