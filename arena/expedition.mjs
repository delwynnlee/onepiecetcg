import { art, esc } from './views.mjs';
import { combat } from './combat.mjs';
import { soundtrack, cue, audioSettings, battleDelay } from './sound.mjs';
import { trial, trialView } from './trials.mjs';
import { key, blankBook, readBook, openVoyage, decide, retire, noteBattle, unlocked } from './logbook.mjs';
import { encounterIntro, home, leaders, draft, port, chart, manifest, scout, logbook, report } from './navigation.mjs';

export function mountVoyage({ root, cards, modal, playBattle, watch, whatIf, practice }) {
  const dialog = document.querySelector('dialog');
  const html = document.documentElement;
  let book, error, locked, daily, exercise, current, scenario, endTimer;
  let reportIndex = 0;
  try { book = readBook(localStorage.getItem(key), cards); }
  catch {
    book = blankBook();
    locked = true;
    error = 'This device’s voyage log could not be opened. You can play in memory. The original save will be preserved.';
  }
  function save() {
    if (locked) return;
    try { localStorage.setItem(key, JSON.stringify(book)); }
    catch { error = 'Storage full or disabled. Your latest progress is in memory until you leave.'; }
  }
  function gear() {
    for (const slot of ['ship','mat','sleeve','compass','title']) {
      html.dataset[slot] = unlocked(book).find(([v,,ready])=>ready && v===book.gear[slot])?.[0] || 'standard';
    }
  }
  gear();
  const active = () => book[book.active];
  const slot = () => daily ? 'daily':'free';
  function show(content, screen='panel') {
    root.dataset.view = screen;
    root.innerHTML = (error ? `<p class="storage-warning" role="alert">${esc(error)}</p>` : '') + content;
    const h = root.querySelector('h1');
    if (h) {
      document.title = h.innerText.replaceAll('\n',' ') + ' · Log Pose';
      h.tabIndex = -1;
      h.focus({preventScroll:true});
    }
    if (screen!=='trial') window.scrollTo(0,0);
  }
  function go(hash,replace=false) {
    if (replace || location.hash==='#'+hash) {
      window.history.replaceState(null,'','#'+hash);
      route();
    } else location.hash=hash;
  }
  function page() {
    const run=active();
    if (run) html.dataset.sea=String(Math.floor(run.wins/2));
    if (!run) { go('voyage',true); return; }
    const draw = {leader:leaders,draft,map:chart,port,battle:chart}[run.phase];
    show(draw(run,cards));
  }
  function finish(record,game,before) {
    const run=active();
    if (run?.phase!=='battle') return;
    const end = noteBattle(book,record,game,cards,before);
    save();
    if (game.phase==='over') {
      reportIndex=0;
      endTimer=setTimeout(()=>{
        if(location.hash==='#battle') go(end?'report':'course',true);
      },battleDelay(1900));
    }
  }
  function drawTrial(move) {
    const before = current?.g;
    current=trial(cards,exercise.index,exercise.id,exercise.path);
    if (!current) {
      show('<div class="chapter-head"><h1>Card unavailable</h1><p>This card is outside the current practice pool.</p><a class="gold" href="../#cards">Browse cards</a></div>');
      return;
    }
    show(trialView(cards,current,exercise),'trial');
    if (move) {
      combat(root,before,current.g,move);
      cue(current.success ? 'victory' : move.type);
      root.querySelector('.test-choices').scrollIntoView({block:'nearest'});
    } else if (exercise.path.length===0) window.scrollTo(0,0);
  }
  function landfall(run) {
    if (run.record.actions.length || html.dataset.pace==='fast' || html.dataset.pace==='reduced' ||
        matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const scene = document.createElement('div');
    scene.className='arrival';
    scene.setAttribute('aria-hidden','true');
    scene.innerHTML=encounterIntro(run);
    document.body.append(scene);
    const dismiss = () => scene.remove();
    scene.addEventListener('animationend',dismiss,{once:true});
    document.addEventListener('pointerdown',dismiss,{once:true});
    setTimeout(dismiss,2400);
  }
  function route() {
    clearTimeout(endTimer);
    delete root.dataset.view;
    scenario=location.hash.slice(1);
    delete html.dataset.sea;
    if (scenario==='basics') {
      window.history.replaceState({step:0},'','#tutorial');
      scenario='tutorial';
    }
    // A fresh visit opens a real puzzle. Returning students resume their
    // card walkthrough or coached match at the last saved instruction.
    if (scenario==='tutorial' && window.history.state?.step==null &&
        !Array.isArray(window.history.state?.tutorialPath)) scenario='challenge';
    if (active() && ['course','battle','training'].includes(scenario))
      html.dataset.sea=String(Math.floor(active().wins/2));
    const id = scenario.startsWith('try=') ? scenario.slice(4) : '';
    const isTrial = scenario==='challenge' || scenario==='training' || !!id;
    const isVoyage = ['voyage','daily','logbook','course','report','battle'].includes(scenario) || isTrial;
    const nav = document.querySelector('.top .nav');
    nav.querySelector('[aria-current]')?.removeAttribute('aria-current');
    const tab = scenario==='logbook' ? '#logbook' : isVoyage ? '#voyage' : scenario==='tutorial' ? '../tutorial.html' : './';
    nav.querySelector(`[href="${tab}"]`)?.setAttribute('aria-current','page');
    if (!isVoyage) {
      soundtrack('off');
      return false;
    }
    if (scenario!=='battle') soundtrack('chart');
    if (isTrial) {
      const training = scenario==='training' && active()?.phase==='port' && active().encounter.port==='training';
      exercise = {port:training,index:training ? Math.floor(active().wins/2) : 0,id,path:[],hint:false};
      drawTrial();
    } else if (scenario==='battle') {
      if (active()?.phase!=='battle') go('voyage',true);
      else {
        document.title = active().encounter.name+' · Grand Voyage';
        playBattle(active().record,finish);
        landfall(active());
      }
    } else if (scenario==='logbook') show(logbook(book,cards));
    else if (scenario==='course') page();
    else if (scenario==='report' && book.reports.length) {
      show(report(book,cards,reportIndex),'report');
    } else {
      daily=scenario==='daily';
      show(home(book,book[slot()],cards,daily),'chart');
    }
    return true;
  }
  function info(id) {
    const c=cards[id];
    if (!c) return;
    modal(c.n, `<div class="detail">${art(c)}<div>
      <div class="kicker">${c.id}</div>
      <h3>${c.k==='L'?c.life+' Life':'Cost '+c.cost}${c.pow!=null?' · '+c.pow+' power':''}</h3>
      <p>${c.ctr?'+'+c.ctr+' Counter':''}</p>
      <p>${esc(c.fx || 'No printed effect.')}</p><p>${esc(c.tr || '')}</p>
      <a href="../#card=${id}" target="_blank" rel="noopener">Open in catalog ↗</a></div></div>
      ${dialog.querySelector('.crew-list') ? '<button class="pill" data-exp="manifest">← Back to crew</button>' : ''}`);
  }
  function archive(i, fork) {
    const record=book.battles[i];
    if (!record) return;
    delete root.dataset.view;
    soundtrack('off');
    if (scenario!=='logbook') window.history.replaceState(null,'','#logbook');
    if (fork) whatIf(record);
    else watch(record);
  }
  function handle(b) {
    const {exp:act,id}=b.dataset, i=Number(b.dataset.i);
    if (act==='info') return info(id);
    if (act==='manifest') return modal('Your crew',manifest(active(),cards));
    if (act==='sound') return modal('Sound & motion',audioSettings());
    if (act==='island') {
      const preview=scout(scenario==='course'?active():book[slot()],cards,i);
      return modal(preview.title,preview.html);
    }
    if (act==='retire') return modal('Abandon this voyage?',
      '<p>You will lose this draft and start over. Discoveries and earned rewards stay in your log.</p><div class="line"><button class="pill" data-act="close">Keep sailing</button><button class="pill" data-exp="abandon">Abandon voyage</button></div>');
    if (dialog.open) dialog.close();
    switch (act) {
      case 'abandon':
        book.active=slot(); retire(book,'retired'); save(); route(); return;
      case 'launch': {
        const run = scenario==='course' ? active() : openVoyage(book,daily,crypto.getRandomValues(new Uint32Array(1))[0]);
        save(); cue('sail');
        go(run.phase==='battle'?'battle':'course');
        return;
      }
      case 'leader': case 'pick': case 'sail': case 'swap': case 'skip': {
        const run=decide(book,{type:act,index:i,solved:active().solved},cards);
        save(); cue(act==='sail'?'sail':run.phase==='map'?'treasure':'draft');
        if (run.phase==='battle') go('battle');
        else page();
        return;
      }
      case 'train': go('training'); return;
      case 'switch-trial': exercise.index=i; exercise.path=[]; exercise.hint=false; break;
      case 'hint': exercise.hint=!exercise.hint; break;
      case 'trial-undo': exercise.path.pop(); break;
      case 'trial-reset': exercise.path=[]; break;
      case 'trial-move': {
        const move=current.moves[i];
        if (!move) return;
        exercise.path.push(i);
        drawTrial(move);
        return;
      }
      case 'reward':
        if (!exercise.port || !current.success || active()?.phase!=='port') return;
        active().solved=true; save(); cue('treasure'); go('course',true); return;
      case 'practice':
        practice(current.deck);
        if (!location.hash) {delete root.dataset.view; soundtrack('off');}
        return;
      case 'report': reportIndex=i; go('report'); return;
      case 'branch': case 'replay': archive(i,act==='branch'); return;
      default: return;
    }
    drawTrial();
  }
  document.addEventListener('click',e=>{
    const button=e.target.closest('[data-exp]');
    if (!button || button.disabled) return;
    e.preventDefault();
    try {handle(button);}
    catch (err) { console.error(err); modal('Unable to continue',`<p>${esc(err.message)}</p><a href="#voyage">Return to chart</a>`); }
  });
  root.addEventListener('change',e=>{
    const slot=e.target.dataset.gear;
    if (!slot) return;
    book.gear[slot]=e.target.value; gear(); save();
    if (slot==='title') show(logbook(book,cards));
  });
  return {route};
}
