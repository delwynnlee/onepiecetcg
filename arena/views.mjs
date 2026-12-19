import { decks } from './decks.mjs';
import { power, counterValue, restedDon, blocker, fieldCost, doubleAttack } from './engine.mjs';

const icons = {
  sliders: 'M3 6h5m4 0h9M3 18h10m4 0h4M10 4v4m5 8v4M3 12h14m4 0h0M19 10v4',
  bolt: 'M14 2 4 14h7l-1 8 10-13h-7z',
  play: 'M5 3l15 9-15 9z',
  watch: 'M2 12S6 4.5 12 4.5 22 12 22 12s-4 7.5-10 7.5S2 12 2 12z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  chart: 'M4 20V10m8 10V4m8 16v-7',
  swap: 'M3 8h18l-5-5M21 16H3l5 5',
  shuffle: 'M3 6h3c5 0 7 12 12 12h3l-3-3m0 6 3-3M3 18h3c1.5 0 2.6-1.2 3.5-2.5M14 9c1.5-2 2.5-3 4-3h3l-3-3m0 6 3-3',
  list: 'M8 5h13M8 12h13M8 19h13M3 5h.2M3 12h.2M3 19h.2',
  close: 'M5 5l14 14M5 19 19 5',
  back: 'M20 12H4l7-7M4 12l7 7',
  check: 'M4 12l5 5L20 6',
  pause: 'M8 5v14m8-14v14',
  previous: 'M18 5 7 12l11 7zM5 5v14',
  next: 'M6 5l11 7-11 7zM19 5v14',
  heart: 'M12 21 3 12C-2 5 7 0 12 7c5-7 14-2 9 5z',
};
export const icon = key => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[key]}"/></svg>`;
export const esc = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const colors = { R: 'Red', G: 'Green', U: 'Blue', P: 'Purple', B: 'Black', Y: 'Yellow' };
const tint = c => `style="--tint:var(--${(colors[c.col] || 'Multi').toLowerCase()})"`;
const pip = c => [...c.col].map(col => `<i class="dot" ${tint({col})}></i>${colors[col]}`).join(' / ');
const tag = (d, c) => `<span class="meta">${pip(c)} · ${esc(d.style || 'Custom')}${d.custom ? ' · Edited' : ''}</span>`;
const inspect = id => new URL(`../#card=${encodeURIComponent(id)}`,import.meta.url).href;
export function art(c, preferred) {
  const print = preferred && c.p.some(p => p[0] === preferred) ? preferred : c.p[0][0];
  return `<span class="art" ${tint(c)}><span>${esc(c.id)}</span><img alt="" draggable="false" src="https://static.dotgg.gg/onepiece/card/${encodeURIComponent(print)}.webp" referrerpolicy="no-referrer"></span>`;
}
const segment = (key, labels, value) => `<div class="seg" role="group" aria-label="${key === 'level' ? 'AI difficulty' : 'Choose a deck for'}">${labels.map((label, i) =>
  `<button data-act="${key}" data-n="${i}" aria-pressed="${i === value}">${label}</button>`).join('')}</div>`;

export function lobby(cards, pair, seat, hard, saved) {
  return `
    <section class="intro line">
      <div><h1>Arena</h1><p>New to the game? <a href="../tutorial.html">Learn to play</a> with an interactive card guide and coached match.</p></div>
      <div class="line level"><strong>AI difficulty</strong>${segment('level', ['Normal', 'Hard'], +hard)}</div>
    </section>
    ${saved ? `<div class="line save"><span>Game in progress · ${saved.pair.map(d => esc(d.name)).join(' vs ')}</span><button class="pill" data-act="resume">Resume game</button></div>` : ''}
    <div class="seats">
      ${pair.map((d, i) => {
        const c = cards[d.leader];
        return `<article class="seat" ${tint(c)}>
          <button class="choose" data-act="seat" data-n="${i}" aria-pressed="${seat === i}">
            ${art(c,d.preferred?.[c.id])}
            <span class="seat-body">
              <span class="kicker">${i ? 'Opponent' : 'Your deck'}</span>
              <strong>${esc(d.name)}</strong>${tag(d, c)}
              <span class="leader">${esc(c.n)}</span>
            </span>
          </button>
          <button data-act="edit" data-n="${i}" class="plain edit">${icon('list')} Deck list</button>
        </article>`;
      }).join('')}
      <span class="versus" aria-hidden="true">VS</span>
    </div>
    <div class="line controls">
      <button class="pill pill-solid" data-act="play">${icon('play')} Play vs AI</button>
      <button class="pill" data-act="watch">${icon('watch')} Watch AI vs AI</button>
      <button class="pill" data-act="simulate">${icon('chart')} Simulate 100 games</button>
      <button class="plain" data-act="random">${icon('shuffle')} Random</button>
      <a class="plain" href="../#workshop">Deck workshop</a>
      <button class="plain" data-act="glossary">Game terms</button>
      <button class="plain" data-act="swap">${icon('swap')} Swap seats</button>
    </div>
    <section id="simulation" aria-live="polite"></section>
    <section class="library">
      <div class="line"><h2>Choose a deck</h2>${segment('seat', ['Your deck', 'Opponent'], seat)}</div>
      <div class="grid">${decks.map((d, i) => {
        const c = cards[d.leader], picked = pair[seat].id === d.id;
        return `<button class="tile" ${tint(c)} data-act="pick" data-n="${i}" aria-pressed="${picked}">
          ${art(c)}
          <span><strong>${esc(d.name)}</strong>${tag(d, c)}<span class="blurb">${esc(d.blurb || '')}</span></span>
          ${picked ? icon('check') : ''}
        </button>`;
      }).join('')}</div>
    </section>
    <footer>Practice with ${decks.length} curated decks. Edit card counts in <b>Deck list</b>. The Arena automates some optional effects, DON!! returns and Counter targets. It doesn’t check tournament legality.
    <a href="../tutorial.html">Learn how to play</a><br>Unofficial fan project. Card data via Punk Records, images via DotGG. ONE PIECE ©Eiichiro Oda/Shueisha, Toei Animation. Card game ©Bandai.</footer>`;
}

export function deckList(cards, draft) {
  const d = draft, c = cards[d.leader];
  return `<div class="lead-card">${art(c)}<div>${tag(d, c)}
    <h3><a href="${inspect(c.id)}" target="_blank">${esc(c.n)}</a></h3>
    <p>${esc(c.fx || '')}</p></div></div>
    <p>${esc(d.blurb || '')} Adjust the counts for this seat. Each card name opens in the browser.</p>
    <div class="counts">${d.cards.map(([, id], i) => {
      const card = cards[id];
      return `<div class="count-row">
        <span class="cost">${card.cost}</span>
        <a target="_blank" href="${inspect(id)}" title="${esc(card.fx || card.n)}">${esc(card.n)} <small>${id}</small></a>
        <button class="icon-btn" data-act="minus" aria-label="Remove a copy of ${id}" data-n="${i}">−</button>
        <b id="qty${i}"></b>
        <button class="icon-btn" data-act="plus" aria-label="Add a copy of ${id}" data-n="${i}">+</button>
      </div>`;
    }).join('')}</div>
    <div class="line sticky"><b id="total" role="status"></b><button class="plain" data-act="reset">Reset list</button><button class="pill pill-solid" data-act="save">Use deck</button></div>`;
}

export function summary(pair, results, cards) {
  const wins = results.filter(r => !r.winner).length;
  return `<section class="results">
    <div class="line"><h2>100 games</h2><span>${(results.reduce((n,r) => n + r.turn, 0) / results.length).toFixed(1)} turns on average</span></div>
    <div class="bar" style="grid-template-columns:${wins}fr ${100-wins}fr">${pair.map((d, i) => `<i ${tint(cards[d.leader])}></i>`).join('')}</div>
    <div class="line">${pair.map((d, i) => `<b>P${i+1} · ${esc(d.name)} · ${i ? 100-wins : wins}%</b>`).join('')}</div>
    <button class="link-btn export" data-act="csv">Download CSV</button>
    <details><summary>Watch a simulated game</summary><div class="games">${results.map((r,i) =>
      `<button data-act="sample" class="pill" data-n="${i}">#${i+1} · P${r.winner+1} won in ${r.turn} turns</button>`).join('')}</div></details>
  </section>`;
}

export function historyList(entries) {
  if (!entries.length) return '<p>Finish a game against the AI to see your record and replay it here.</p>';
  const wins = entries.filter(e => !e.winner).length;
  return `<p>${wins} wins · ${entries.length - wins} losses · Last ${entries.length} games on this device</p>${entries.map((e,i) => `
    <button data-act="history" data-n="${i}" class="line record">
      <span><b>${e.winner ? 'Loss' : 'Win'} · ${e.pair.map(d => esc(d.name)).join(' vs ')}</b>
      <small>${new Date(e.time).toLocaleDateString()} · ${e.hard ? 'Hard' : 'Normal'} · ${e.turn} turns</small></span>
      ${icon('play')}
    </button>`).join('')}`;
}


const onAttack = c => c.fx?.includes('[When Attacking]');
const effectBanner = text => text ? `<div class="effect-banner">${icon('bolt')}<span>${esc(text)}</span></div>` : '';

// Card clicks always open the inspector. Only highlighted cards offer actions.
export function choices(moves, area, index) {
  return moves.filter(m => {
    if (area === 'hand') return m.hand === index && m.type !== 'leader';
    if (area === 'stage') return m.type === 'stage';
    if (area === 'units') return m.from === index || (m.type === 'attach' && m.to === index) || (!index && m.type === 'leader');
    return m.type === 'trigger';
  });
}

export function actionLabel(g, cards, m, c, index) {
  if (m.label) return esc(m.label);
  const p = g.players[0], id = c.id;
  const target = m.to == null ? '' : g.players[m.side ?? 1].units[m.to];
  const which = target ? `${m.side === 0 ? 'your ' : ''}${esc(cards[target.id].n)} (${m.to ? '#' + m.to : 'Leader'})` : '';
  switch (m.type) {
    case 'attack': return `Attack ${which} · ${power(g, cards, 0, index)} vs ${power(g, cards, 1, m.to)}`;
    case 'attach': return 'Give 1 DON!!';
    case 'block': return 'Block attack';
    case 'replace': return 'Trash to make room';
    case 'stage': return which ? `Give +1000 to ${which}` : 'Add 1 rested DON!!';
    case 'leader':
      if (m.hand != null) return `Ready Leader · Trash ${esc(cards[p.hand[m.hand]].n)}`;
      if (id === 'ST01-001') return `Give 1 rested DON!! to ${which}`;
      return which ? `Return ${which} to hand` : 'Trash 1 opposing Life';
    default: {
      const action = m.type === 'play' ? `Play · ${c.cost} DON!!` : m.type === 'trigger' ? 'Trigger' : `Counter +${counterValue(c)}`;
      if (id === 'ST29-002' && m.type === 'play')
        return which ? `${action} → Rest ${which}` : `${action} · Skip effect`;
      return which ? `${action} → ${which}` : action;
    }
  }
}

export function cardPanel(g, cards, moves, side, area, index, guide) {
  const p = g.players[side];
  const id = area === 'trigger' ? g.trigger : area === 'stage' ? p.stage.id : area === 'units' ? p.units[index].id : p.hand[index];
  const c = cards[id];
  const unit = area === 'units' && p.units[index];
  const cost = unit && index ? fieldCost(cards, unit) : c.cost;
  const strength = unit ? power(g, cards, side, index) : c.pow;
  const actions = side === 0 ? choices(moves, area, index) : [];
  let tip = guide?.text;
  if (guide && !side && area === 'units' && guide.hint) {
    if (p.units[index].rested) tip = 'This card has already attacked. Select an active attacker or use the hint.';
    else if (power(g, cards, side, index) < power(g, cards, 1, 0))
      tip = 'This card has less power than Kaido. Look for an attacker with at least 5,000 power.';
  }
  return [c.n, `<div class="detail">${art(c)}<div>${pip(c)} · ${id}
    <h3>${c.k === 'L' ? c.life + ' Life' : 'Cost ' + cost}${strength != null ? ' · ' + strength + ' power' : ''}${c.ctr ? ' · +' + c.ctr + ' Counter' : ''}</h3>
    ${unit ? `<p>${unit.rested ? 'Rested' : 'Active'} · ${unit.don} attached DON!!${unit.costDown ? ' · Reduced from cost ' + c.cost : ''}</p>` : ''}
    <p>${esc(c.fx || '').replace('[When Attacking]', '<strong class="timing">When Attacking</strong>')}</p><p>${esc(c.tr || '')}</p><a href="${inspect(id)}" target="_blank">Open in card browser</a></div></div>
    ${guide && !actions.length && g.phase !== 'over' ? `<p class="tip">${esc(tip)}</p>` : ''}
    <div class="options">${actions.map(m => `<button class="pill" data-act="move" data-n="${moves.indexOf(m)}">${actionLabel(g,cards,m,c,index)}</button>`).join('')}</div>`];
}

function attackPrompt(g, cards, moves) {
  const source = cards[g.players[g.active].units[g.battle.from].id];
  if (source.id === 'ST21-012') {
    const rows = g.players[g.active].units.map((unit, i) => {
      const name = esc(cards[unit.id].n) + (i ? ' #' + i : ' (Leader)');
      const amounts = moves.filter(m => m.to === i).map(m =>
        `<button class="pill" data-act="move" data-n="${moves.indexOf(m)}"
          aria-label="Give ${m.count} rested DON!! to ${name}">+${m.count}</button>`);
      return `<div class="boost-row"><span>${name}</span><small>${power(g,cards,g.active,i)}</small>${amounts.join('')}</div>`;
    });
    return `<div class="attack-prompt"><b>${icon('bolt')} Brook · When Attacking</b>
      Give rested DON!! to one card
      <div class="boost-list">${rows.join('')}</div>
      <button class="plain" data-act="move" data-n="${moves.findIndex(m => m.type === 'pass')}">Skip effect</button></div>`;
  }
  const verbs = { 'ST12-008': 'Rest', 'ST29-002': 'Rest', 'ST06-005': '−4 cost', 'OP02-105': '−3 cost',
    'OP08-042': 'Return to hand', 'OP07-106': 'K.O.' };
  return `<div class="attack-prompt"><b>${icon('bolt')} ${esc(source.n)} · When Attacking</b>
    <div class="effect-options">${moves.map((m,i) => {
      if (m.type === 'pass') return `<button class="plain" data-act="move" data-n="${i}">Skip effect</button>`;
      const unit = g.players[m.side].units[m.to];
      const target = (m.side ? '' : 'Your ') + esc(cards[unit.id].n) + (m.to ? ' #' + m.to : ' (Leader)');
      const label = m.label ? esc(m.label) : `${verbs[source.id]} · ${target} (cost ${fieldCost(cards, unit)})`;
      return `<button class="pill" data-act="move" data-n="${i}">${label}</button>`;
    }).join('')}</div></div>`;
}

function prompt(g, cards, moves) {
  const action = (type, title) => `<button class="pill pill-solid" data-act="move" data-n="${moves.findIndex(m => m.type === type)}">${title}</button>`;
  if (!moves.length) return '<b class="thinking">Opponent is playing…</b>';
  if (g.phase === 'onAttack') return attackPrompt(g, cards, moves);
  const { battle } = g;
  const strength = battle ? `${power(g, cards, 1, battle.from)} vs ${power(g, cards, 0, battle.to)}` : '';
  switch (g.phase) {
    case 'search': return `<div class="search-choice">
      <b>${g.search.order ? 'Order remaining cards, first drawn to last.' :
        `Reveal one ${esc(g.search.group)} card to put in your hand. ${g.search.bottom ? 'Put the rest under your deck.' : 'Trash the rest.'}`}</b>
      <div>${g.search.look.map((id, pick) => {
        const card = cards[id], move = moves.findIndex(m => m.type === 'search' && m.pick === pick);
        return `<button title="${esc(card.fx || card.id)}" ${move < 0 ? 'disabled' : `data-act="move" data-n="${move}"`}>
          ${art(card)}<span>${move < 0 ? esc(card.n) : esc(moves[move].label)}</span>
        </button>`;
      }).join('')}</div>${action('pass', g.search.order ? 'Keep this order' : g.search.bottom ? 'Take none' : 'Trash all')}
    </div>`;
    case 'mulligan': return `<b>Keep your five cards or redraw once.</b>${action('keep','Keep hand')}${action('mulligan','Mulligan')}`;
    case 'main': return `<b>${g.turn <= 2 ? 'Play a card or give DON!! · No attacks on your first turn.' : 'Select or drag a card to play, boost or attack.'}</b>${action('end','End turn')}`;
    case 'block': return `<b>${strength} · Select a Blocker or pass to Counters.</b>${action('pass','Don’t block')}`;
    case 'counter': return `<b>${strength} · Select a Counter in hand or resolve the battle.</b>${action('pass','Resolve battle')}`;
    case 'trigger': return `<b>Life · ${esc(cards[g.trigger].n)}</b><button class="pill" data-act="card" data-ref="0 trigger 0">View Trigger</button>${action('take','Take into hand')}`;
    case 'replace': return `<b>Select a Character to trash and make room for ${esc(cards[g.pending.id].n)}.</b>`;
  }
}

// Use the names from the instructions on small cards. The inspector shows full names.
const tutorialNames = {
  'ST01-001': 'Luffy', 'ST01-006': 'Chopper', 'OP01-025': 'Zoro', 'ST01-012': 'Luffy',
  'ST01-008': 'Robin',
};

function donSummary(p) {
  const rested = restedDon(p);
  const attached = p.don - p.ready - rested;
  return `<div class="don-summary">
    <b>DON!!</b>
    <span><b>${p.ready}</b> active</span>
    <span><b>${rested}</b> rested</span>
    <span><b>${attached}</b> attached</span>
  </div>`;
}

function supply(p, moves) {
  const spent = restedDon(p);
  const active = moves.some(m => m.type === 'attach');
  return `<button class="supply" data-act="boost" ${active ? '' : 'disabled'}
    aria-label="Give 1 DON!! · ${p.ready} active, ${spent} rested, ${p.don - p.ready - spent} attached"
    title="Choose a card to give 1 active DON!!">
      <span class="don-cards" aria-hidden="true">${Array.from({length:p.don},(_, i) =>
        `<i class="${i < p.ready ? 'ready' : i < p.ready + spent ? 'spent' : 'given'}"></i>`).join('')}</span>
      <span>DON!! <b>${p.ready}</b>/${p.don}</span>
      <small>${active ? 'Give 1' : spent + ' rested'}</small>
    </button>`;
}

function stacks(p, life) {
  return `<div class="stacks" aria-hidden="true">
    <div class="stack draw-stack" style="--count:${Math.min(5,p.deck.length)}"><b>${p.deck.length}</b></div><small>Deck</small>
    <div class="life-stack">${'<i></i>'.repeat(life)}</div>
  </div>`;
}

function field(g, cards, pair, moves, side, replay, guided = false, options = {}) {
  const p = g.players[side];
  function tile(area, i, id, stat, info) {
    const c = cards[id], enabled = !side && choices(moves, area, i).length;
    const rested = area === 'units' ? p.units[i].rested : area === 'stage' && p.stage.rested;
    const attached = area === 'units' && p.units[i].don;
    const name = guided ? tutorialNames[id] || c.n : c.n;
    const battle = g.battle && area === 'units' && (g.active === side ? g.battle.from : g.battle.to) === i;
    const desc = [name, area === 'hand' && !guided ? 'Cost ' + stat : stat, info];
    if (attached && !guided) desc.push(attached + ' attached DON!!');
    if (onAttack(c)) desc.push('When Attacking');
    if (enabled) desc.push('Actions available');
    return `<button aria-label="${esc(desc.join(' · '))}" class="piece ${rested ? 'rested' : ''} ${enabled ? 'enabled' : ''} ${battle ? 'fighting' : ''} ${area === 'units' && !i ? 'captain' : ''}" data-act="card" data-ref="${side} ${area} ${i}" title="${esc(c.n)} · ${esc(info)}${attached ? ' · ' + attached + ' attached DON!!' : ''}">
        ${art(c,pair[side].preferred?.[id])}<b>${stat}</b>
        ${!guided && attached ? `<i class="charge" aria-hidden="true">+${attached}</i>` : ''}
        ${onAttack(c) ? `<i class="attack-bolt" aria-label="When Attacking" title="When Attacking">${icon('bolt')}</i>` : ''}
        <span>${esc(name)}</span><small>${info}</small></button>`;
  }
  const hand = replay && !options.hideHands || side === 0 ? p.hand.map((id,i) => {
    const c = cards[id];
    if (guided) {
      const detail = c.pow != null ? c.pow + ' power' : counterValue(c) ? '+' + counterValue(c) + ' Counter' : 'Event';
      return tile('hand', i, id, 'Cost ' + c.cost, detail);
    }
    return tile('hand', i, id, c.cost, (c.pow ?? (c.k === 'S' ? 'Stage' : 'Event')) + (counterValue(c) ? ' · +'+counterValue(c) : ''));
  }).join('') : '';
  const label = replay ? 'P' + (side+1) : side ? (guided ? 'Opponent' : esc(options.rival || 'AI')) : 'You';
  const life = !g.turn ? cards[p.units[0].id].life : p.life.length;
  return `<section class="field ${side ? 'opponent' : 'player'}" ${tint(cards[p.units[0].id])} aria-label="${label} · ${esc(pair[side].name)}">
    <div class="stats"><b><i class="dot"></i>${label} · ${esc(pair[side].name)}</b>
      <strong class="hearts ${life <= 1 ? 'danger' : ''}">${icon('heart')}${life}${!g.turn && guided ? ' starting' : ''} Life</strong>
      <strong class="energy" title="${p.ready} active · ${restedDon(p)} rested · ${p.don - p.ready - restedDon(p)} attached">${p.ready}/${p.don} DON!!</strong>
      <span>Hand ${p.hand.length}</span><span class="deck-count">Deck ${p.deck.length}</span>
      <button class="link-btn" data-act="trash" data-n="${side}">Trash ${p.trash.length}</button>
    </div>
    ${guided && !side && p.don ? donSummary(p) : ''}
    <div class="lineup">
    ${guided ? '' : stacks(p, life)}
    <div class="row units">${p.units.map((u,i) => {
      if (guided) {
        const role = i === 0 ? 'Leader' : blocker(cards[u.id], p, u) ? 'Blocker' : 'Character';
        const status = u.rested ? 'Rested' : role;
        return tile('units', i, u.id, power(g,cards,side,i), u.don ? status + ' · ' + u.don + ' DON!!' : status);
      }
      const kind = !i ? 'Leader' : '#' + i + (doubleAttack(u) ? ' Double' : '') + (blocker(cards[u.id], p, u) ? ' Blocker' : '') +
        (u.costDown ? ' · Cost ' + fieldCost(cards,u) : '');
      return tile('units', i, u.id, power(g,cards,side,i), kind + (u.rested ? ' · Rested' : ''));
    }).join('')}${p.stage ? tile('stage', 0, p.stage.id, 'Stage', p.stage.rested ? 'Rested' : 'Active') : ''}</div>
    ${!guided && !side && !replay && g.phase !== 'over' ? supply(p,moves) : ''}
    </div>
    ${guided && !side ? '<h3 class="hand-title">Your hand</h3>' : ''}
    ${replay && !(options.hideHands && side) ? `<details><summary>Hand (${p.hand.length})</summary><div class="row hand">${hand}</div></details>` :
      side ? '' : `<div class="row hand">${hand || 'Empty hand'}</div>`}
  </section>`;
}

export function table(g, cards, pair, moves, playback, options = {}) {
  const replay = !!playback;
  const over = g.phase === 'over';
  const turn = !g.turn ? 'Opening hands' : `Turn ${g.turn} · ${replay ? 'Player ' + (g.active+1) : g.active ? 'Opponent' : 'Your turn'}`;
  return `<div class="match" data-phase="${g.phase}" data-active="${g.active}">
    <div class="line toolbar">
      ${options.back ?? `<button class="plain" data-act="lobby">${icon('back')} Lobby</button>`}
      <b>${turn}</b>
      <div class="line resources">
        <button class="plain" data-act="glossary">Game terms</button>
        <button class="plain" data-act="mixer" aria-label="Sound and battle pace" title="Sound and battle pace">${icon('sliders')}</button>
        <button class="plain" data-act="log">${icon('list')} Log</button>
      </div>
    </div>
    ${options.banner || ''}
    ${replay ? `<div class="line playback">
      <button class="icon-btn" data-act="prev" aria-label="Previous action">${icon('previous')}</button>
      <button class="icon-btn" data-act="toggle" aria-label="${playback.playing ? 'Pause' : 'Play'}">${icon(playback.playing ? 'pause' : 'play')}</button>
      <button class="icon-btn" data-act="next" aria-label="Next action">${icon('next')}</button>
      <input type="range" id="seek" min="0" max="${playback.last}" value="${playback.index}" aria-label="Replay position">
      <span>${playback.index}/${playback.last}</span>
      <button class="pill" data-act="speed">${playback.speed}×</button>
    </div>` : ''}
    ${over ? `<div class="finish ${g.winner ? 'loss' : 'win'}"><h2>${options.title ? esc(options.title) : replay ? 'Player ' + (g.winner+1) + ' wins' : g.winner ? 'Defeat' : 'Victory'}</h2><p>${esc(g.log.at(-1))}</p>
      ${options.finish ?? `<button class="pill pill-solid" data-act="rematch">Rematch</button>
      <button class="pill" data-act="replay">Watch replay</button>
      <button class="pill" data-act="lobby">Change decks</button>`}</div>` : ''}
    <div class="playmat">
    ${field(g,cards,pair,moves,1,replay,false,options)}
    <div class="center" aria-live="polite">
      <div class="feed">
      ${effectBanner(g.attackEffect)}
      <div>${esc(g.log.slice(-2).filter(line => line !== g.attackEffect).join('  ·  '))}</div>
      </div>
      ${over || replay ? '' : `<div class="line prompt">${prompt(g,cards,moves)}</div>`}
    </div>
    ${field(g,cards,pair,moves,0,replay,false,options)}
    </div>
  </div>`;
}

const chapters = ['Your first turn', 'DON!! and attacks', 'Block and counter', 'Choose your crew', 'Life and Triggers', 'Attack effects'];

function tutorialAction(g, guide) {
  if (g.phase === 'over') return '<button class="pill pill-solid" data-act="lobby">Choose a deck</button>';
  if (g.phase === 'onAttack')
    return '<button class="pill pill-solid" data-act="move" data-n="0">Give Karoo 2 rested DON!!</button>';
  const labels = { keep: 'Keep hand', end: 'End turn', pass: 'Resolve battle' };
  const action = labels[guide.moves[0].type];
  if (action) return `<button class="pill pill-solid" data-act="move" data-n="0">${action}</button>`;
  if (g.phase === 'trigger')
    return `<div class="trigger-choice">
      <button class="pill pill-solid" data-act="card" data-ref="0 trigger 0">View Trigger</button>
      <button class="plain" data-act="move" data-n="${guide.moves.findIndex(m => m.type === 'take')}">Take into hand</button>
    </div>`;
  if (guide.hint) return `<details class="hint"><summary>Show hint</summary>${esc(guide.hint)}</details>`;
  return `<span class="target-key">Select ${guide.moves.length > 1 ? 'a' : 'the'} highlighted card</span>`;
}

export function tutorialTable(session, cards) {
  const { game: g, path, guide, record } = session;
  const { pair } = record;
  const { chapter, title, text, moves } = guide;
  const done = g.phase === 'over';
  const turn = g.active ? 'Opponent’s turn' : 'Your turn';
  const battle = g.battle;
  return `<div class="lesson">
    <div class="line toolbar">
      <button class="plain" data-act="lobby">${icon('back')} Lobby</button>
      <b>${done ? 'Victory' : g.turn ? 'Turn ' + g.turn + ' · ' + turn : 'Opening hands'}</b>
      <div class="line resources">
        <button class="plain" data-act="glossary">Game terms</button>
        <button class="plain" data-act="mixer" aria-label="Sound and battle pace" title="Sound and battle pace">${icon('sliders')}</button>
        <button class="plain" data-act="log">${icon('list')} Log</button>
      </div>
    </div>
    <div class="lesson-grid">
      <section class="coach" aria-label="Tutorial">
        <div class="coach-body" aria-live="polite" aria-atomic="true">
          <div class="kicker">${done ? 'Tutorial complete' : 'Tutorial · ' + chapter + ' of ' + chapters.length}</div>
          <progress max="${chapters.length}" value="${chapter}" aria-label="Tutorial progress"></progress>
          <h1 tabindex="-1">${esc(title)}</h1>
          ${effectBanner(session.lastEffect)}
          <p>${esc(text)}</p>
          ${battle ? `<div class="clash">Attack <b>${power(g,cards,g.active,battle.from)}</b> vs <b>${power(g,cards,1-g.active,battle.to)}</b> Defense</div>` : ''}
          ${tutorialAction(g, guide)}
        </div>
        <ol class="chapters">${chapters.map((name, i) => {
          const complete = done || i + 1 < chapter;
          const current = !done && i + 1 === chapter;
          return `<li ${current ? 'aria-current="step"' : ''} class="${complete ? 'complete' : ''}">
            <span>${complete ? icon('check') : i + 1}</span>${name}</li>`;
        }).join('')}</ol>
        <button class="plain review-guide" data-act="learn" data-n="0">Review card &amp; DON!!</button>
        <div class="lesson-tools">
          <button class="plain" data-act="undo" ${path.length ? '' : 'disabled'}>Undo</button>
          <button class="plain" data-act="restart" ${path.length ? '' : 'disabled'}>${done ? 'Play again' : 'Restart'}</button>
        </div>
      </section>
      ${field(g, cards, pair, moves, 1, false, true)}
      ${field(g, cards, pair, moves, 0, false, true)}
    </div>
  </div>`;
}
