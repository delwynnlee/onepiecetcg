import { create, apply, legal, power, restedDon, counterValue } from './engine.mjs';
import { decks, poolFor, validateDeck } from './decks.mjs';
import { art, esc } from './views.mjs';

export const puzzles = [
  {
    title: 'Two hits. One turn.',
    text: 'Kaido has one Life. Hit him twice to win. Each attacker needs 5,000 power. Give one ready (active) DON!! for +1,000. Brook can reuse two spent (rested) DON!! when he attacks.',
    hint: 'Give the active DON!! to Brook. Attack with him first and give both rested DON!! to Karoo. Then attack again with Karoo.',
    lesson: 'You spent one ready DON!! and reused two spent ones. Both attacks won a tie.',
  },
  {
    title: 'Survive at zero',
    text: 'Two attacks are coming, first for 5,000 and then 8,000. You lose the next time your Leader takes damage. Chopper can block once. Guard Point adds 3,000 for one battle.',
    hint: 'Pass on blocking the first hit, use Guard Point, then let Chopper take the 8,000 attack. A tie goes to the attacker.',
    lesson: 'You saved your Blocker for the attack that a Counter couldn’t stop.',
  },
  {
    title: 'Break the blockade',
    text: 'Land three hits in one turn. Black Maria can intercept an attack. Zoro can rest her before she blocks, and your Leader can attack a second time.',
    hint: 'Give Zoro one DON!! and attack the Leader. Rest Black Maria. Attack with your Leader, spend the remaining three DON!! and discard to ready him, then strike again.',
    lesson: 'You disabled the Blocker before defense and saved exactly enough DON!! for a second Leader attack.',
  },
];

function unit(id, props) {
  return { id, rested: false, played: 2, don: 0, bonus: 0, ...props };
}

// The catalog trial is a staged practice position. The button for a full
// game uses a validated 50-card version of the chosen Leader’s deck.
export function practiceDeck(id, cards) {
  const base = decks.find(d => d.leader === id || d.cards.some(row => row[1] === id)) ||
    decks.find(d => poolFor(d.leader, cards).includes(id));
  if (!base) return null;
  const deck = structuredClone(base);
  if (id !== base.leader && !base.cards.some(row => row[1] === id)) {
    const slot = deck.cards.find(row => row[0] >= 2);
    slot[0]--;
    deck.cards.push([1, id]);
    deck.custom = true;
  }
  validateDeck(deck, cards);
  return deck;
}

function position(cards, index, deck, id) {
  const g = create([deck || decks[index === 2 ? 1 : 0], decks[3]], cards, 8);
  Object.assign(g, { phase: 'main', turn: 8, log: [] });
  const [you, enemy] = g.players;
  Object.assign(you, { hand: [], life: [], ready: 1, don: 4 });
  Object.assign(enemy, { hand: [], life: ['ST04-017'], ready: 0, don: 6 });
  if (id) {
    const c = cards[id];
    const friend = deck.cards.find(([,x]) => x !== id && cards[x].k === 'C' && cards[x].pow >= 4000)?.[1];
    if (friend) you.units.push(unit(friend, { rested: true }));
    Object.assign(you, { don: 10, ready: Math.max(7, c.cost || 0), life: [deck.cards[0][1]] });
    if (c.k === 'C') you.units.push(unit(id));
    if (c.k === 'L') you.hand = deck.cards.slice(0, 2).map(row => row[1]);
    else you.hand = [id];
    enemy.units.push(unit('ST04-011'), unit('ST04-007', { rested: true }));
    enemy.life.push('ST04-017');
    if (c.fx?.startsWith('[Counter]') || c.fx?.startsWith('[Blocker]')) {
      g.active = g.actor = 1;
      enemy.units[0].don = 1;
    }
  } else if (index === 0) {
    you.used = true;
    Object.assign(you.units[0], { rested: true, don: 1 });
    you.units.push(unit('ST21-012'), unit('ST01-003'));
  } else if (index === 1) {
    g.active = g.actor = 1;
    you.hand.push('ST01-014');
    you.units.push(unit('ST01-006'));
    enemy.units.push(unit('ST04-013'), unit('ST04-012', {don: 2}));
    enemy.units[0].rested = true;
  } else {
    you.ready = 4;
    you.hand = ['ST02-012'];
    you.units.push(unit('ST12-008'));
    enemy.life.push('ST04-017');
    enemy.units.push(unit('ST04-011'));
  }
  return g;
}

export function trial(cards, index = 0, id, path = []) {
  const deck = id ? practiceDeck(id, cards) : null;
  if (id && !deck) return null;
  const g = position(cards, index, deck, id);
  let count = 0;
  for (;;) {
    if (g.phase === 'over' || g.turn !== 8) return { g, deck, moves: [], success: g.winner === 0 || g.turn !== 8 && g.active === 0 };
    const moves = legal(g, cards);
    let move;
    if (g.actor === 1) {
      if (g.phase === 'main') {
        move = moves.find(m => m.type === 'attack' && m.to === 0);
        if (!move) return { g, deck, moves: [], success: true };
      } else move = moves.find(m => m.type === 'take' || m.type === 'pass');
    } else {
      move = moves[path[count++]];
      if (!move) return { g, deck, moves };
    }
    apply(g, cards, move);
  }
}

function moveLabel(g, cards, m) {
  if (m.label) return m.label;
  const [p] = g.players;
  const name = (side, i) => cards[g.players[side].units[i].id].n + (i === 0 ? ' (Leader)' : '');
  const target = m.to == null ? '' : name(m.side ?? (m.type === 'attack' ? 1 : 0), m.to);
  const card = cards[p.hand[m.hand]];
  switch (m.type) {
    case 'attack': return name(0, m.from) + ' → ' + target;
    case 'attach': return 'Give 1 DON!! to ' + name(0, m.to);
    case 'leader': return m.hand != null ? 'Ready Leader · Discard ' + card.n : 'Leader effect ' + target;
    case 'counter': return 'Counter · ' + card.n + ' +' + counterValue(card) + (target ? ' → ' + target : '');
    case 'pass': return g.phase === 'block' ? 'Don’t block' : g.phase === 'counter' ? 'Resolve battle' : 'Skip effect';
    case 'block': return 'Block with ' + name(0, m.from);
    case 'effect': return (m.count ? 'Give ' + m.count + ' rested DON!! to ' : 'Use effect on ') + target;
    case 'play': return 'Play ' + card.n + (target ? ' → ' + target : '');
    case 'stage': return 'Use Stage ' + target;
    case 'end': return 'End turn';
    case 'take': return 'Take into hand';
    case 'replace': return 'Replace ' + name(0,m.from);
    default: return m.type + ' ' + target;
  }
}

export function trialView(cards, state, {index, id, path, port, hint}) {
  const {g, moves, success} = state;
  const puzzle = puzzles[index], sample = cards[id];
  const done = success != null;
  const message = sample ? sample.fx || 'Compare its power and cost. Try attacking with the card or playing it from hand.' : puzzle.text;
  function field(p, side) {
    return `<section class="test-field ${side ? 'opponent' : 'player'}">
      <div class="line"><strong>${side ? 'Rival' : 'Your crew'} · ${p.life.length} Life</strong>
      ${side ? '' : `<span>${p.ready} active · ${restedDon(p)} rested DON!!</span>`}</div>
      <div class="row">${p.units.map((u,i) => `<button class="piece ${u.rested?'rested':''}" data-ref="${side} units ${i}" data-exp="info" data-id="${u.id}">
        ${art(cards[u.id])}<b>${power(g,cards,side,i)}</b><span>${esc(cards[u.id].n)}</span>
        <small>${u.rested ? 'Rested' : i ? 'Active' : 'Leader'}${u.don?' · +'+u.don+' DON!!':''}</small></button>`).join('')}</div>
      ${!side && p.hand.length ? `<div class="test-hand">Hand · ${p.hand.map(id => `<button class="link-btn" data-exp="info" data-id="${id}">${esc(cards[id].n)}</button>`).join(' ')}</div>` : ''}
    </section>`;
  }
  return `<div class="trial-wrap">
    <div class="line trial-head"><a href="${port ? '#course' : id ? '../#card='+id : 'arena/#voyage'}">← ${id ? 'Back to card' : 'Chart'}</a>
      ${!port && !id ? puzzles.map((p,i)=>`<button data-exp="switch-trial" class="icon-btn" data-i="${i}" aria-pressed="${i===index}" title="${p.title}">${i+1}</button>`).join('') : ''}
      <button class="plain" data-act="glossary">Game terms</button></div>
    <div class="lesson trial">
      <section class="trial-guide">
        <div class="kicker">${id ? 'Card trial · Staged position' : port ? 'Training island' : 'One-turn challenge · ' + (index+1) + ' / 3'}</div>
        <h1>${esc(sample?.n || puzzle.title)}</h1>
        ${id ? `<button data-exp="info" data-id="${id}" class="test-sample">${art(sample)}</button>` : ''}
        <p>${esc(message)}</p>
        ${!id ? `<button class="link-btn" data-exp="hint">${hint?'Hide hint':'Show hint'}</button>
          ${hint ? '<p>'+puzzle.hint+'</p>' : ''}` : ''}
        <div class="test-guide-links">
          ${id ? '<button class="pill" data-exp="practice">Play full match with deck</button>' : '<a href="#basics">Learn card basics →</a>'}
        </div>
      </section>
      <div class="trial-board">
        ${field(g.players[1],1)}
        <div class="test-log" role="status">${esc(g.attackEffect || g.log.slice(-2).join(' · ') || 'Select a card to inspect it, or choose an action below.')}</div>
        ${field(g.players[0],0)}
      </div>
      <section class="test-choices">
        <div class="line"><strong>${done ? (id ? 'Trial complete' : success ? 'Challenge cleared!' : 'Try another line') : g.battle ? 'Battle · '+power(g,cards,g.active,g.battle.from)+' vs '+power(g,cards,1-g.active,g.battle.to) : 'Your move'}</strong>
        <div><button class="plain" data-exp="trial-undo" ${path.length?'':'disabled'}>Undo</button>
        <button class="plain" data-exp="trial-reset">Reset</button></div></div>
        ${done && !id ? `<p>${success ? puzzle.lesson : 'Use Undo to try a different move. You can open the hint at any time.'}</p>` : ''}
        <div class="test-actions">${moves.map((m,i)=>`<button class="pill" data-exp="trial-move" data-i="${i}">${esc(moveLabel(g,cards,m))}</button>`).join('')}
          ${!id && success ? port ? '<button class="pill pill-solid" data-exp="reward">Claim training reward</button>' :
            `<a class="pill pill-solid" href="arena/#voyage">Go to Voyage</a><button class="pill" data-exp="switch-trial" data-i="${(index+1)%3}">Next challenge →</button>` : ''}
        </div>
      </section>
    </div></div>`;
}
