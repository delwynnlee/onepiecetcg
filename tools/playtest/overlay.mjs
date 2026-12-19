import { context, capture } from './capture.mjs';
import { publicGame, pending, request, deliver, retry } from './queue.mjs';

const stylesheet = '<link rel="stylesheet" href="'+new URL('./style.css',import.meta.url).href+'">';
function mount(markup) {
  const host=document.createElement('div');
  host.dataset.playtest='';
  const shadow=host.attachShadow({mode:'open'});
  shadow.innerHTML=stylesheet+markup;
  document.body.append(host);
  return shadow;
}

const trigger=mount(`<button id="bubble" title="Playtest chat (F1)" aria-label="Playtest chat (F1)" aria-keyshortcuts="F1">
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true">
    <path d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10l-6 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z"/>
    <path d="M6 11h2m3 0h2m3 0h2"/>
  </svg><i hidden></i></button>`);
const bubble=trigger.querySelector('button');
// A native game dialog makes everything outside it inert, including the
// launcher. Move only the launcher so an inspector can itself be reported.
function place() {
  const parent=document.querySelector('dialog[open]') || document.body;
  if (trigger.host.parentElement!==parent) parent.append(trigger.host);
}
new MutationObserver(place).observe(document.body,{subtree:true,attributes:true,attributeFilter:['open'],childList:true});
place();

const ui=mount(`<dialog aria-labelledby="pt-title">
  <header><div><small>LOG POSE &nbsp; / &nbsp; PRIVATE</small><h1 id="pt-title">Playtest chat</h1></div>
  <button id="close" aria-label="Close">×</button></header>
  <nav><button id="write" aria-pressed="true">New report</button><button id="history">Inbox</button></nav>
  <section id="composer">
    <div id="summary"><button id="zoom" aria-label="Enlarge screenshot" disabled><img alt="" hidden><span>Capturing…</span></button>
    <div><b id="page"></b><p id="meta"></p>
    <label class="include"><input type="checkbox" id="include" checked> Include screenshot</label></div></div>
    <label for="note">What should change?</label>
    <textarea id="note" rows="4" maxlength="3000" placeholder="Describe the problem or idea…"></textarea>
    <p id="hint">Sends this note and game details to your private inbox. Review the image before sending.</p>
    <footer><button id="cancel">Cancel</button><button id="send" class="primary" disabled>Send report</button></footer>
  </section>
  <p id="status" role="status" hidden></p>
  <section id="reports" hidden></section>
</dialog>`);
const $=selector=>ui.querySelector(selector);
if (publicGame) {
  $('header small').textContent='LOG POSE  /  FEEDBACK';
  $('#pt-title').textContent='Game feedback';
  bubble.title='Game feedback (F1)';
  bubble.setAttribute('aria-label',bubble.title);
  $('#history').textContent='My reports';
  $('#hint').textContent='Your note, game details and any included image go privately to the game team. Leave out personal information.';
}
const panel=$('dialog'), note=$('#note'), reports=$('#reports'), send=$('#send');
let current, previous, busy=false, ready=false, tab='write', loading=0;

function status(text='') {
  $('#status').textContent=text;
  $('#status').hidden=!text;
}
function update() {
  send.disabled=busy || !note.value.trim() || (!ready && $('#include').checked);
  for (const id of ['close','cancel','history','include','note']) {
    $('#'+id).disabled=busy || (id==='include' && ready && !current?.png);
  }
}
function show(name) {
  loading++;
  tab=name;
  status();
  $('#composer').hidden=name!=='write';
  reports.hidden=name==='write';
  for (const id of ['write','history']) $('#'+id).setAttribute('aria-pressed',String(name===id));
  panel.scrollTop=0;
  if (name==='write') note.focus({preventScroll:true});
}
function size() {
  const vv=window.visualViewport;
  panel.style.setProperty('--room',(vv?.height || innerHeight)+'px');
  panel.style.setProperty('--offset',(vv?.offsetTop || 0)+'px');
}
window.visualViewport?.addEventListener('resize',size);
window.visualViewport?.addEventListener('scroll',size);

function open() {
  if (panel.open) return;
  previous=document.activeElement;
  window.playtestGame?.pause();
  trigger.host.hidden=true;
  const scene=context();
  const draft=current={id:crypto.randomUUID(),scene};
  // Start the capture before showing any chat UI. The shadow hosts are
  // also filtered from the asynchronous renderer, including the thumbnail.
  const shot=capture(scene,publicGame);
  ready=false;
  const {width,height}=scene.viewport;
  $('#page').textContent=scene.page;
  $('#meta').textContent=[width+' × '+height,scene.battle && 'Turn '+scene.battle.turn,
    scene.voyage && 'Seed '+scene.voyage.seed,scene.card].filter(Boolean).join(' · ');
  $('#zoom').disabled=true;
  $('#zoom').classList.remove('expanded');
  $('#zoom img').hidden=true;
  $('#zoom img').removeAttribute('src');
  $('#zoom span').hidden=false;
  $('#zoom span').textContent='Capturing…';
  $('#include').checked=!publicGame;
  note.value='';
  update();
  size();
  panel.showModal();
  show('write');
  shot.then(png=>{
    if (current!==draft) return;
    if (tab==='write' && !busy && $('#status').textContent.startsWith('Still capturing')) status();
    draft.png=png;
    $('#zoom img').src=png;
    $('#zoom img').hidden=false;
    $('#zoom span').hidden=true;
    $('#zoom').disabled=false;
  }).catch(()=>{
    if (current!==draft) return;
    $('#zoom span').textContent='No image';
    $('#include').checked=false;
    if (tab==='write') status('Screenshot unavailable. You can send the note and game details.');
  }).finally(()=>{if(current===draft) {ready=true; update();}});
}
function close() {
  if (busy || !panel.open) return;
  current=null;
  loading++;
  panel.close();
  reports.replaceChildren();
  note.value='';
  $('#zoom img').removeAttribute('src');
  trigger.host.hidden=false;
  window.playtestGame?.resume();
  if (previous?.isConnected) previous.focus({preventScroll:true});
}
function text(tag,value) {
  const node=document.createElement(tag);
  node.textContent=value;
  return node;
}
async function badge() {
  trigger.querySelector('i').hidden=!(await pending()).length;
}
function showRow(row,queued) {
  if (publicGame && !queued) {
    const receipt=text('div','');
    receipt.className='receipt';
    receipt.append(text('small','Delivered · '+row.id.slice(0,8)),text('b',row.page),
      text('p',new Date(row.received).toLocaleString()));
    reports.append(receipt);
    return;
  }
  const item=document.createElement('details');
  const head=document.createElement('summary');
  const state=row.result?'Resolved':queued?'Pending':'Delivered';
  head.append(text('small',(row.source==='public'?'Public game · ':'')+state+' · '+row.id.slice(0,8)),text('b',row.page || row.scene?.page),text('span',row.note));
  item.append(head);
  if (row.result) item.append(text('p',row.result));
  item.addEventListener('toggle',async()=>{
    if (!item.open || item.querySelector('pre')) return;
    try {
      const report=queued?row:await request('read',{id:row.id});
      if (report.png) {
        const image=new Image();
        image.alt='Screen at time of report';
        image.src=report.png;
        item.append(image);
      }
      item.append(text('pre',JSON.stringify(report.scene,null,2)));
    } catch {status('Could not load this report. Reopen it to retry.');}
  });
  reports.append(item);
}
async function inbox(message='') {
  show('history');
  const token=loading;
  reports.replaceChildren(text('p','Checking inbox…'));
  const queue=await pending();
  let rows;
  try { rows=await request('list'); } catch {}
  if (token!==loading) return;
  reports.replaceChildren();
  if (publicGame) reports.append(text('p','Only reports from this browser appear here. Up to 20 delivery receipts are saved.'));
  if (queue.length) {
    const again=text('button','Retry pending ('+queue.length+')');
    again.onclick=async()=>{
      again.disabled=true;
      await retry();
      badge();
      if (token===loading) inbox();
    };
    reports.append(again);
    for (const row of queue) showRow(row,true);
  }
  if (!rows) reports.append(text('p','Inbox unavailable. Reconnect to check delivered reports.'));
  else if (!rows.length && !queue.length) reports.append(text('p','No reports yet. Press F1 or tap the chat button while playing.'));
  else for(const row of rows) showRow(row,false);
  status(message);
}
async function submit() {
  if (!current || busy) return;
  if (send.disabled) {
    if (note.value.trim()) status('Still capturing. Send when the image appears or uncheck Include screenshot.');
    return;
  }
  busy=true;
  update();
  status('Sending…');
  const report={...current,note:note.value.trim(),png:$('#include').checked?current.png:null};
  const outcome=await deliver(report);
  busy=false;
  update();
  badge();
  if (outcome==='Failed') {
    status('Failed to deliver or save on this device. Keep this page open and retry.');
    return;
  }
  note.value='';
  current.id=crypto.randomUUID();
  update();
  const id=report.id.slice(0,8);
  const message=outcome==='Queued'?'Queued on this device · '+id+'. Will retry on reconnect or when you reopen the game.':
    publicGame?'Delivered · '+id+' · Thanks for helping improve Log Pose.':
    'Delivered · '+id+' · Ask Codex to review your inbox in the original chat.';
  inbox(message);
  status(message);
}
window.addEventListener('keydown',e=>{
  if (e.key==='F1') {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) panel.open?close():open();
    return;
  }
  if (!panel.open) return;
  e.stopImmediatePropagation();
  if (e.isComposing) return;
  if (e.key==='Escape') {e.preventDefault();close();}
  if (e.key==='Enter' && !e.shiftKey && e.composedPath()[0]===note) {e.preventDefault();submit();}
},true);
for (const event of ['click','pointerdown','pointerup','pointermove','input','change','keyup']) {
  for (const shadow of [ui,trigger]) shadow.addEventListener(event,e=>e.stopPropagation());
}
panel.oncancel=e=>{e.preventDefault();close();};
bubble.onclick=open;
$('#close').onclick=$('#cancel').onclick=close;
$('#zoom').onclick=()=>$('#zoom').classList.toggle('expanded');
$('#write').onclick=()=>show('write');
$('#history').onclick=()=>inbox();
note.oninput=$('#include').onchange=update;
send.onclick=submit;
async function flush() {
  await retry();
  badge();
  if (panel.open && tab==='history') inbox();
}
window.addEventListener('online',flush);
flush();
