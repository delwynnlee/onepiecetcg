import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { build } from '../tools/playtest/build.mjs';
import { list, readReport, resolveReport, store, sync } from '../tools/playtest/inbox.mjs';
import { server } from '../tools/playtest/server.mjs';

const pixel='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
const sample = () => ({ id:crypto.randomUUID(), note:'Review this turn', scene:{page:'Arena',turn:2}, png:pixel });
async function temporaryInbox(t) {
  const dir=await mkdtemp(join(tmpdir(),'logpose-inbox-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  return dir;
}

test('Concurrent delivery, a lost acknowledgement and retries keep one immutable report and its resolution',async t=>{
  const dir=await temporaryInbox(t);
  const report=sample();
  const ack={id:report.id,delivered:true};
  const writes=await Promise.all([store(dir,report),store(dir,report)]);
  assert.deepEqual(writes,[ack,ack]);
  await resolveReport(dir,report.id,'Replayed and fixed');
  assert.deepEqual(await store(dir,report),ack);
  const rows=await list(dir);
  assert.equal(rows.length,1);
  assert.equal(rows[0].result,'Replayed and fixed');
  assert.equal(rows[0].page,'Arena');
  assert.deepEqual((await readReport(dir,report.id)).scene,report.scene);
  await assert.rejects(store(dir,{...report,note:'Another note'}),RangeError);
  await assert.rejects(store(dir,{...report,png:pixel.replace('P8/x','Q8/x')}),RangeError);
});

test('A note can omit its image. Malformed IDs, excessive data and non-PNG attachments stay out',async t=>{
  const dir=await temporaryInbox(t);
  const report=sample();
  for (const change of [{id:'../test'},{note:' '},{note:'x'.repeat(3001)},{scene:{}},
    {scene:{page:'Arena',extra:'x'.repeat(65536)}},{png:'data:image/png;base64,AAAA'},{png:'https://example.org'}])
    await assert.rejects(store(dir,{...report,...change}),RangeError);
  await assert.rejects(readReport(dir,'../test'),RangeError);
  assert.deepEqual(await list(dir),[]);
  await store(dir,{...report,png:null});
  assert.equal((await readReport(dir,report.id)).image,false);
  await assert.rejects(readFile(join(dir,report.id,'screen.png')),{code:'ENOENT'});
});

// Exercise the real request handler without binding a port in CI.
function send(app,url,input,headers={}) {
  const req=Readable.from([Buffer.from(JSON.stringify(input || {}))]);
  Object.assign(req,{method:input?'POST':'GET',url,socket:{localPort:3000},headers:{
    host:'test--3000--preview.chatgpt.site',origin:'https://test--3000--preview.chatgpt.site',
    'content-type':'application/json','x-log-pose':'playtest',...headers}});
  return new Promise(resolve=>{
    let status;
    app.emit('request',req,{setHeader(){},writeHead(code){status=code;},end(data){resolve({status,data:String(data)});}});
  });
}

test('Private endpoints require the exact origin and header. Inbox files are never static assets',async t=>{
  const app=server(await temporaryInbox(t),'test--3000--preview.chatgpt.site');
  const report=sample();
  for (const override of [{host:'elsewhere'},{origin:'https://elsewhere.test'},{origin:undefined},
    {'x-log-pose':undefined},{'content-type':'text/plain'}]) {
    assert.equal((await send(app,'/__inbox/send',report,override)).status,403);
    assert.equal((await send(app,'/__inbox/list',{},override)).status,403);
  }
  assert.equal((await send(app,'/__inbox/list')).status,403);
  assert.equal((await send(app,'/__inbox/send',report)).status,200);
  const read=await send(app,'/__inbox/read',{id:report.id});
  assert.equal(JSON.parse(read.data).png,pixel);
  for (const path of ['/.playtest-inbox/'+report.id+'/screen.png','/tools/playtest/server.mjs','/arena/../.git/config'])
    assert.equal((await send(app,path)).status,404);
});

test('Private server keeps the authenticated inbox alongside the shared overlay',async t=>{
  const app=server(await temporaryInbox(t),'test--3000--preview.chatgpt.site');
  for (const path of ['index.html','arena/index.html','tutorial.html','arena/app.mjs','arena/expedition.mjs']) {
    const original=await readFile(new URL('../'+path,import.meta.url),'utf8');
    assert.doesNotMatch(original,/__test\/|__inbox\//);
    const privatePage=await send(app,'/'+path);
    assert.equal(privatePage.status,200);
    assert.equal(privatePage.data,original);
    assert.match(privatePage.data,path.endsWith('.html')?/feedback\/overlay.mjs/:
      path.endsWith('app.mjs')?/window.playtestGame/:/window.playtestTransition/);
    if (path.endsWith('expedition.mjs')) assert.match(privatePage.data,/snapshot: /);
  }
  const privateApi=await send(app,'/feedback/transport.mjs');
  assert.match(privateApi.data,/publicGame=false/);
  assert.match(privateApi.data,/__inbox/);
  const workflow=await readFile(new URL('../.github/workflows/deploy.yml',import.meta.url),'utf8');
  assert.doesNotMatch(workflow,/cp .*?(?:tools|playtest|\s\.\s)/);
});
test('Pages includes the overlay on all entry points and contains only the submission transport',async t=>{
  const site=await temporaryInbox(t);
  await build(site);
  const asset=name=>readFile(join(site,name),'utf8');
  for(const path of ['index.html','tutorial.html','arena/index.html']) {
    const html=await asset(path);
    const link=html.match(/src="([^"]*feedback\/overlay.mjs)"/)[1];
    assert.equal(new URL(link,'https://example.org/onepiecetcg/'+path).pathname,'/onepiecetcg/feedback/overlay.mjs');
  }
  assert.match(await asset('arena/app.mjs'),/window.playtestGame/);
  assert.match(await asset('arena/expedition.mjs'),/window.playtestTransition/);
  const queue=await asset('feedback/transport.mjs');
  assert.match(queue,/publicGame=true/);
  assert.match(queue,/chatgpt\.site\/submit/);
  assert.match(queue,/credentials:'omit'/);
  for (const file of ['queue.mjs','overlay.mjs','capture.mjs','style.css','transport.mjs']) {
    assert.doesNotMatch(await asset('feedback/'+file),/__inbox|__test|\/review|X-Log-Pose-Reader/i);
  }
  const renderer=await readFile(new URL('../tools/playtest/node_modules/modern-screenshot/dist/index.mjs',import.meta.url),'utf8');
  assert.equal(await asset('feedback/renderer.mjs'),renderer);
  for (const file of ['feedback/inbox.mjs','feedback/server.mjs','.playtest-inbox','tools/playtest/private.mjs'])
    await assert.rejects(asset(file),{code:'ENOENT'});
});

test('Public sync follows cursors and preserves previous local resolutions',async t=>{
  const dir=await temporaryInbox(t);
  const first=sample(),second=sample();
  const received='2026-01-01T00:00:00.000Z';
  let downloads=0;
  const read=async({id,cursor})=>{
    if(id) {
      downloads++;
      return id===first.id?first:second;
    }
    return {reports:[{id:cursor?second.id:first.id,received}],cursor:cursor?undefined:'next'};
  };
  await sync(dir,read);
  await resolveReport(dir,first.id,'Fixed');
  await sync(dir,read);
  assert.equal(downloads,2);
  assert.equal((await readReport(dir,first.id)).result,'Fixed');
  assert.equal((await readReport(dir,second.id)).source,'public');
  assert.equal((await readReport(dir,second.id)).received,received);
});
