import { decks } from './decks.mjs';
import { art, esc } from './views.mjs';
import { dailySeed, offers, routes, upgrades } from './voyage.mjs';
import { unlocked } from './logbook.mjs';
import { counterValue } from './engine.mjs';

const seas = ['Lantern Shoals','The Broken Reach','Tempest Crown'];
const taunts = {
  raider: '“Think fast. The tide turns on my first attack.”',
  admiral: '“I’ve already picked the first card you’ll lose.”',
  merchant: '“You can have your crew back. Can you pay for them twice?”',
  fortress: '“Getting me down to one Life is the easy part.”',
  duelist: '“Count my attackers. Now count again.”',
  emperor: '“Three seas, one crown. Let’s see what you learned.”',
};
const roman = ['I','II','III'];
const symbols = {
  sail:'M12 2v15m-9 0h18l-3 4H6zm7-13L4 14h6m5-8 5 8h-5',
  star:'M12 1l2.5 8.5L23 12l-8.5 2.5L12 23l-2.5-8.5L1 12l8.5-2.5z',
  day:'M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2M18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0',
  fight:'M5 21 20 6l1-3-3 1L3 19m10-4 6 6 2-2-6-6M9 11 4 6 3 3l3 1 5 5M4 14l6 6m10-6-6 6',
  compass:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M17 7l-3 7-7 3 3-7z',
  crown:'M2 6l5 5 5-8 5 8 5-5-3 11H5zm4 14h12',
  sound:'M3 9h4l5-5v16l-5-5H3zm13-1q4 4 0 8m3-11q7 7 0 14',
  arrow:'M4 12h16m-7-7 7 7-7 7',
  book:'M4 5q5-3 8 0 3-3 8 0v15q-5-3-8 0-3-3-8 0zM12 5v15',
  check:'M4 13l5 5L20 6',
  lock:'M5 10h14v11H5zm3 0V7a4 4 0 0 1 8 0v3'
};
export const mark = id => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${symbols[id]}"/></svg>`;
const leader = (id,cards) => id ? esc(cards[id]?.n || id) : 'No Leader';
const day = n => new Date(n).toLocaleDateString('en', {month:'short',day:'numeric'});
const color = c => ({R:'Red',B:'Black',Y:'Yellow',G:'Green',U:'Blue',P:'Purple'})[c] || 'Multi';
const seaIndex = run => Math.min(2,Math.floor((run?.wins || 0)/2));
const desc = [
  'A beacon guides you through the shallows. Scout both rivals and decide which reward your crew needs.',
  'Bridges span a maze of cliffs. Tougher rivals punish a weak opening hand.',
  'The Emperor holds the last passage. One more rival stands between you and the final battle.'
];

function compass(index) {
  return `<svg class="rose" viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="50" r="43"/><circle cx="50" cy="50" r="39" stroke-dasharray="1 3.08"/>
    <circle cx="50" cy="50" r="32"/>
    <path d="M50 9l5 36 36 5-36 5-5 36-5-36-36-5 36-5z"/>
    <path d="M27 27l23 17 23-17-17 23 17 23-23-17-23 17 17-23z" opacity=".5"/>
    <g transform="rotate(${[67,55,46][index]} 50 50)"><path fill="currentColor" d="M50 9l6 41H44z"/>
    <path d="M50 91l6-41H44z"/></g><circle cx="50" cy="50" r="4" fill="#092135"/></svg>`;
}

function atlas(run) {
  const sea = seaIndex(run);
  return `<div class="atlas" aria-label="Sea chart">
    <div class="mist"></div>
    <svg class="current" viewBox="0 0 1000 562" preserveAspectRatio="none" aria-hidden="true">
      <path d="M270 506Q411 547 475 440C575 375 709 408 670 273S836 306 851 142" />
    </svg>
    ${seas.map((name,i) => `<button data-exp="island" data-i="${i}" class="isle isle-${i} ${i===sea?'selected':''}" aria-label="Scout ${name}">
      <i>${i<sea ? mark('check') : i>sea ? mark('lock') : mark('sail')}</i><span>${name}</span></button>`).join('')}
    <div class="sailor sailor-${sea}">${mark('sail')}</div>
    ${compass(sea)}
  </div>`;
}

export function home(book, run, cards, daily) {
  const date = String(dailySeed());
  const code = date.slice(0,4)+' · '+date.slice(4,6)+' · '+date.slice(6);
  const stage = run && {leader:'Choose Leader',draft:'Resume draft',battle:'Resume battle',map:'Choose a route',port:'Visit port'}[run.phase];
  return `<section class="horizon">
      ${atlas(run)}
      <div class="setting"><button class="sea-btn" data-exp="sound" aria-label="Sound and motion">${mark('sound')}</button></div>
      <div class="departure">
        <div class="overline">${mark('star')} ${daily?'Daily challenge':'Solo adventure'}</div>
        <h1>${daily?'Daily':'The Grand'}<br><em>Voyage</em></h1>
        ${run ? `<p class="resume-detail">${leader(run.leader,cards)} · ${run.wins} of 6 wins<br>${seas[seaIndex(run)]} ${run.phase==='draft'?'· Pick '+(run.picks.length+1)+'/10':''} ${run.daily?'· #'+run.seed:''}</p>` :
          `<p>Draft your crew. Chart a course through three seas. Defeat six rivals before a single loss ends your voyage.</p>`}
        <button class="gold" data-exp="launch">${mark('sail')}${stage || (daily?'Draft today’s crew':'Start voyage')}${mark('arrow')}</button>
        <span class="departure-meta">${run ? 'Progress saved on this device' : daily ? 'Shared draft and routes · Resets at 00:00 UTC' : '45–60 min · Save and resume anytime'}</span>
        ${run ? '<button class="retire" data-exp="retire">Abandon this voyage</button>' : ''}
      </div>
      <div class="chart-strip">
        <a href="${daily?'#voyage':'#daily'}">${mark(daily?'compass':'day')}<span><strong>${daily?'Free voyage':'Daily voyage'}</strong><small>${daily?'Random seed':code+' UTC'}</small></span></a>
        <a href="../tutorial.html#challenge">${mark('fight')}<span><strong>Win in one turn</strong><small>Three tactical challenges</small></span></a>
        <a href="../tutorial.html">${mark('book')}<span><strong>Learn to play</strong><small>Card guide & coached match</small></span></a>
        <a href="../#workshop">${mark('crown')}<span><strong>Deck workshop</strong><small>Build & test in Arena</small></span></a>
      </div>
    </section>`;
}

export function encounterIntro(run) {
  const {name,rival,boss}=run.encounter;
  const i=seaIndex(run);
  return `<div class="reveal-band">
    <div class="overline">${mark(boss?'crown':'fight')} ${seas[i]} · ${boss?'Boss':'Battle'} ${run.wins+1}</div>
    <h2>${esc(name)}</h2><p>${taunts[rival]}</p>
  </div>`;
}

export function scout(run,cards,i) {
  const rivals = run ? routes(run,cards,i*2) : [];
  const boss = run && routes(run,cards,i*2+1)[0];
  return { title:seas[i], html:`<div class="vista sea-${i}"></div><p>${desc[i]}</p>
    ${boss ? `<p>Rivals · ${rivals.map(r=>r.name).join(' or ')}</p><p>Boss · ${boss.name}</p>` : '<p>Start a voyage to reveal this sea’s captains and rewards.</p>'}
    ${run && seaIndex(run)===i ? '<button class="pill pill-solid" data-exp="launch">Continue voyage →</button>':''}` };
}

export function heading(run, kicker, title, subtitle) {
  const count = run.deck ? 50 : run.picks.length*5;
  return `<div class="line ship-bar">
    <a href="${run.daily?'#daily':'#voyage'}">← Chart</a><span>${run.daily ? 'Daily · ' : ''}#${run.seed}</span>
    ${run.leader ? `<button class="plain" data-exp="manifest">${mark('book')} Crew · ${count}/50</button>` : ''}
    <button class="plain" data-exp="sound" aria-label="Sound and motion">${mark('sound')}</button>
  </div>
  <header class="chapter-head"><div class="overline">${kicker}</div>
  <h1 tabindex="-1">${title}</h1><p>${subtitle}</p></header>`;
}

export function leaders(run,cards) {
  return `${heading(run, 'Departure · 01', 'Choose your Leader', 'Your Leader sets your colors and strategy. Draft ten packs of five cards to build a crew.')}
    <div class="destinations">${run.leaderChoices.map((id,i) => {
      const c=cards[id], d=decks.find(d=>d.leader===id);
      return `<article class="portfolio hero-choice">
        <span class="overline">${c.col.split('').map(color).join(' / ')} · ${c.life} Life</span>
        <button data-exp="info" data-id="${id}" aria-label="Inspect ${esc(c.n)}">${art(c)}</button>
        <h2>${esc(c.n)}</h2><p>${esc(c.fx || d.blurb)}</p>
        <button data-exp="leader" data-i="${i}" class="gold">Choose ${esc(d.style)} ${mark('arrow')}</button>
      </article>`;
    }).join('')}</div>`;
}

function cardList(ids,cards) {
  return `<div class="crew-list" data-size="${ids.length}">${ids.map(id => {
    const c=cards[id];
    const note = c.fx?.includes('[When Attacking]')?'Attack effect':c.fx?.split(']')[0].replace('[','').slice(0,17);
    const stats = [c.k==='L'?'Leader':'Cost '+c.cost,c.pow!=null && c.pow+' power',c.ctr && '+'+c.ctr+' Counter'].filter(Boolean).join(' · ');
    return `<button data-exp="info" data-id="${id}" aria-label="Inspect ${esc(c.n)} · ${stats}${note?' · '+esc(note):''}">
      ${art(c)}<span><strong>${esc(c.n)}</strong>
      <small>${stats}</small>
      ${note ? '<em>'+esc(note)+'</em>':''}</span></button>`;
  }).join('')}</div>`;
}

function deckStats(ids,cards) {
  const values = ids.map(id=>cards[id]), attack = values.filter(c=>c.fx?.includes('[When Attacking]')).length;
  const curve = [0,0,0,0,0,0,0,0];
  values.forEach(c=>curve[Math.min(7,c.cost)]++);
  return `<div class="crew-stats">
    <div class="costbars" title="Cards per cost">${curve.map((n,i)=>`<div><b>${n}</b><i style="height:${Math.round(25*n/Math.max(1,...curve))+1}px"></i>${i===7?'7+':i}</div>`).join('')}</div>
    <span><small>Crew</small> ${ids.length} / 50</span>
    <span><small>Counter cards</small> ${values.filter(c=>counterValue(c)).length}</span>
    <span><small>Attack effects</small> ${attack}</span>
  </div>`;
}
const crewIds = run => run.deck ? run.deck.cards.flatMap(([n,id])=>Array(n).fill(id)) : run.picks.flatMap(p=>p.ids);
export function manifest(run,cards) {
  const ids=crewIds(run);
  return deckStats(ids,cards)+cardList([run.leader,...ids],cards);
}

export function draft(run,cards) {
  const ids = crewIds(run), n=run.picks.length;
  return `${heading(run, 'Draft · '+(n+1)+' / 10', 'Recruit your crew', leader(run.leader,cards)+' · Inspect cards, then choose one pack.')}
    ${deckStats(ids,cards)}
    <div class="destinations draft-packs">${offers(run,cards).map((pack,i) => {
      const together = [...ids,...pack.ids].map(id=>cards[id]);
      const sync = together.some(c=>c.fx?.includes('[When Attacking]')) && together.some(c=>c.fx?.includes('rested DON!!'));
      const cheap = together.filter(c=>c.k==='C' && c.cost<=2).length;
      return `<article class="portfolio pack"><h2>${pack.name}</h2><p>${pack.description}</p>
        ${cardList(pack.ids,cards)}
        <small>${sync?'Attack effects + DON!! reuse':cheap+' early Characters'} · ${together.filter(c=>counterValue(c)).length} Counters</small>
        <button class="gold" data-exp="pick" data-i="${i}">Take pack ${i+1} ${mark('arrow')}</button></article>`;
    }).join('')}</div>`;
}

export function chart(run,cards) {
  const i=seaIndex(run);
  const waiting = run.phase==='battle';
  const next = waiting ? [run.encounter] : routes(run,cards);
  return `${heading(run, 'Sea '+roman[i]+' · Battle '+(run.wins+1)+' / 6',seas[i], desc[i])}
    <div class="plot">
      <div class="landings">${next.map((r,i)=>`<article class="portfolio landing">
        <span class="overline">${r.boss?'Boss battle':'Passage '+(i+1)}</span>
        <button data-exp="info" data-id="${r.deck.leader}" aria-label="Inspect ${leader(r.deck.leader,cards)}">${art(cards[r.deck.leader])}</button>
        <h2>${r.name}</h2><small>${leader(r.deck.leader,cards)} · ${esc(r.deck.style)}</small>
        <p class="rival-quote">${taunts[r.rival]}</p><p>${r.description}</p>
        <small>${r.reward}</small>
        <button class="gold" data-exp="${waiting?'launch':'sail'}" data-i="${i}">${waiting?'Resume battle':r.boss?'Challenge boss':'Sail this route'} ${mark('arrow')}</button>
      </article>`).join('')}</div>
      <div class="world">${atlas(run)}</div>
    </div>`;
}

export function port(run,cards) {
  const training = run.encounter.port==='training' && !run.solved;
  return `<div class="port-view" aria-hidden="true"></div>${heading(run, run.encounter.name+' defeated · '+run.wins+' / 6', run.encounter.reward.split(' · ')[0], training ? 'Clear a tactical challenge to unlock a three-card trade. Your voyage is safe while training.' : 'Each offer trades an equal number of cards. Inspect the crew before committing.')}
    ${training ? '<button class="gold unlock" data-exp="train">Play challenge →</button>' :
    `<div class="destinations">${upgrades(run,cards).map((pack,i)=>`<article class="portfolio pack"><h2>${pack.name}</h2>
      <span class="overline">Recruit</span>${cardList(pack.ids,cards)}
      <span class="overline">Release</span>${cardList(pack.remove,cards)}
      <button class="gold" data-exp="swap" data-i="${i}">Make trade ${mark('arrow')}</button></article>`).join('')}</div>`}
    <button class="plain unlock" data-exp="skip">Keep crew and face the boss →</button>`;
}

function gear(book) {
  return `<div class="gear">${['mat','sleeve','ship','compass','title'].map((slot,i)=>`<label>${['Playmat','Sleeve','Ship','Compass','Title'][i]}
    <select data-gear="${slot}">${unlocked(book).map(([value,name,ready,goal]) =>
      `<option value="${value}" ${ready?'':'disabled'} ${value===book.gear[slot]?'selected':''}>${name}${ready?'':' · '+goal}</option>`).join('')}</select></label>`).join('')}</div>`;
}

export function logbook(book,cards) {
  const rank = unlocked(book).find(([val,,ready])=>val===book.gear.title && ready)?.[1] || 'Navigator';
  const combos = Object.entries(book.combos).sort((a,b)=>b[1]-a[1]).slice(0,5);
  const pairs = Object.entries(book.pairs || {}).sort((a,b)=>b[1]-a[1]).slice(0,5);
  return `<section class="captains">
    <div class="line ship-bar"><a href="#voyage">← Chart</a><button class="plain" data-act="journal">Arena history →</button></div>
    <header class="chapter-head"><div class="overline">${mark('crown')} ${rank}</div>
      <h1>Captain’s Log</h1><p>Voyage records and rewards on this device</p></header>
    <div class="book-stats">${[['Victories',book.wins],['Bosses beaten',book.bosses],['Voyages finished',book.clears],['Best run',book.best+' / 6'],['Discoveries',book.discoveries.length]].map(([label,n])=>`<div><strong>${n}</strong><small>${label}</small></div>`).join('')}</div>
    <div class="book-columns">
      <div>
        <h2>Battle highlights</h2>
        ${book.battles.length ? book.battles.map((r,i)=>`<article class="log-entry">
          ${art(cards[r.pair[0].leader])}
          <div><strong>${r.winner?'Lost to':'Defeated'} ${esc(r.captain)}</strong>
          <small>${r.daily?'Daily · ':''}${day(r.time)} · ${r.turn} turns · #${r.voyage}</small></div>
          <div class="book-buttons"><button class="pill" data-exp="replay" data-i="${i}">Replay</button>
          <button class="pill" data-exp="branch" data-i="${i}">What if?</button></div>
        </article>`).join('') : '<p>Your last 24 battles will appear here. Replay a close finish or change one decision in practice.</p><a class="gold" href="#voyage">Set sail →</a>'}
      </div>
      <div>
        <h2>Captain’s quarters</h2>
        <details open><summary>Ship & equipment</summary>${gear(book)}</details>
        <details><summary>Achievements</summary>
          ${[['First blood',book.wins,'Win a battle'],['Breaker of chains',book.bosses,'Defeat a boss'],['Cartographer',book.discoveries.length>=50,'Discover 50 cards'],['Crown of the Sea',book.clears,'Finish all three seas']].map(([label,n,req])=>`<p>${n?'✓':'○'} ${label} · ${req}</p>`).join('')}</details>
        <details><summary>Leader mastery</summary>
          ${Object.entries(book.mastery).map(([id,s])=>`<p>${leader(id,cards)} · ${s.won} wins in ${s.played} battles</p>`).join('')||'<p>Complete a battle to earn mastery.</p>'}</details>
        <details><summary>Favorite attack pairs</summary>
          ${pairs.map(([pair,count])=>`<p>${pair.split('|').map(id=>leader(id,cards)).join(' → ')} · ${count}×</p>`).join('')||'<p>Attack with two different cards in the same turn.</p>'}</details>
        <details><summary>Favorite attack effects</summary>
          ${combos.map(([id,count])=>`<p>${leader(id,cards)} · ${count} activations</p>`).join('')||'<p>Activate an attack effect during your voyage.</p>'}</details>
        <details><summary>Discovered cards · ${book.discoveries.length}</summary><a href="../#found=1">Browse discoveries →</a>${cardList(book.discoveries.filter(id=>cards[id]),cards)}</details>
        <details open><summary>Voyage history · ${book.attempts}</summary>
          ${book.reports.map((r,i)=>`<button class="record line" data-exp="report" data-i="${i}">${leader(r.leader,cards)} · ${r.wins}/6 <small>${day(r.time)} · ${esc(r.result)}</small></button>`).join('')||'<p>Finish a voyage to record its course.</p>'}</details>
      </div>
    </div>
  </section>`;
}

export function report(book,cards,index) {
  const r=book.reports[index];
  const last=book.battles.findIndex(b=>r.time===b.time && r.seed===b.voyage);
  return `<article class="journal-end portfolio"><div class="overline">${mark('compass')} ${r.daily?'Daily voyage':'Voyage'} #${r.seed}</div>
    <h1>${r.result==='won'?'Three seas conquered':r.result==='lost'?'Lost at sea':'Back at port'}</h1>
    <p>${leader(r.leader,cards)} · ${r.wins} of 6 battles won</p>
    ${r.route.map((enc,i)=>`<div class="line">${enc.boss?mark('crown'):mark('fight')} ${esc(enc.name)} <span>${enc.won?'Victory':'Defeat'}</span></div>`).join('')}
    ${last>=0?`<button class="gold" data-exp="branch" data-i="${last}">What if? · Retry a decision</button>`:''}
    <p>Every voyage starts with a fresh crew. Your discoveries and rewards stay in the Captain’s Log.</p>
    <div class="line"><a class="pill" href="#logbook">Captain’s Log</a><a class="pill pill-solid" href="#voyage">Back to chart</a></div>
    </article>`;
}
