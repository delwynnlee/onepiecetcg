import { mkdir, readFile, readdir, rename, rm, writeFile, mkdtemp } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const inbox = fileURLToPath(new URL('../../.playtest-inbox/', import.meta.url));
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const valid = id => typeof id === 'string' && uuid.test(id);
const privateFile = { mode: 0o600, flag: 'wx' };

function check(value) {
  if (!value) throw new RangeError('Invalid playtest report');
}

export async function readReport(dir, id) {
  check(valid(id));
  return JSON.parse(await readFile(join(dir, id, 'report.json'), 'utf8'));
}

export async function list(dir) {
  const ids = await readdir(dir).catch(e => { if (e.code === 'ENOENT') return []; throw e; });
  const rows = [];
  for (const id of ids.filter(valid)) {
    const { scene, note, received, result, image, source } = await readReport(dir, id);
    rows.push({ id, received, note, result, image, source, page: scene.page });
  }
  return rows.sort((a,b) => b.received.localeCompare(a.received));
}

export async function store(dir, { id, note, scene, png }, publicReceived) {
  check(valid(id) && typeof note === 'string' && note.trim() && note.length <= 3000);
  check(typeof scene?.page === 'string' && scene.page.length <= 120 && JSON.stringify(scene).length <= 64000);
  let bytes;
  if (png != null) {
    check(typeof png === 'string' && png.startsWith('data:image/png;base64,'));
    bytes = Buffer.from(png.slice(22), 'base64');
    check(bytes.length > 44 && bytes.length <= 6*1024*1024 &&
      bytes.subarray(0,8).toString('hex') === '89504e470d0a1a0a' &&
      bytes.toString('ascii',12,16) === 'IHDR' && bytes.toString('ascii',bytes.length-8,bytes.length-4) === 'IEND' &&
      [16,20].every(offset => bytes.readUInt32BE(offset) > 0 && bytes.readUInt32BE(offset) <= 2048));
  }
  const report = { id, received: publicReceived || new Date().toISOString(), source: publicReceived ? 'public' : 'private', note: note.trim(), scene, image: !!bytes, result: null };
  await mkdir(dir, {recursive:true, mode:0o700});
  const tmp = await mkdtemp(join(dir,'.pending-'));
  try {
    if (bytes) await writeFile(join(tmp,'screen.png'), bytes, privateFile);
    await writeFile(join(tmp,'report.json'), JSON.stringify(report,null,2), privateFile);
    // A lost acknowledgement or two tabs resending the same report must
    // never overwrite an existing screenshot or a reviewer’s resolution.
    await rename(tmp,join(dir,id));
  } catch (e) {
    if (!['ENOTEMPTY','EEXIST'].includes(e.code)) throw e;
    const prior = await readReport(dir,id);
    check(prior.note === report.note && prior.image === report.image &&
      JSON.stringify(prior.scene) === JSON.stringify(scene));
    if (bytes) check(bytes.equals(await readFile(join(dir,id,'screen.png'))));
  } finally {
    await rm(tmp,{recursive:true,force:true});
  }
  return {id, delivered:true};
}

export async function resolveReport(dir,id,result) {
  const report = await readReport(dir,id);
  check(typeof result === 'string' && result.trim() && result.length <= 3000);
  const path = join(dir,id,'report.json');
  const tmp = path+'.'+crypto.randomUUID();
  await writeFile(tmp, JSON.stringify({...report,result:result.trim()},null,2),privateFile);
  await rename(tmp,path);
}

// Pull public submissions only from the review CLI. The reader credential
// belongs to this workspace and is never passed to either game client.
export async function sync(dir, read) {
  const existing=new Set((await list(dir)).map(row=>row.id));
  let cursor;
  do {
    const page=await read(cursor ? {cursor} : {});
    for (const {id,received} of page.reports) {
      check(valid(id));
      if (existing.has(id)) continue;
      const item=await read({id});
      check(item.id===id);
      await store(dir,item,new Date(received).toISOString());
      existing.add(id);
    }
    cursor=page.cursor;
  } while (cursor);
}

async function importPublic() {
  const key=await readFile(resolve(inbox,'../../.logpose/reader'),'utf8').catch(e=>{
    if (e.code!=='ENOENT') throw e;
  });
  if (!key) return;
  await sync(inbox,async params=>{
    const url=new URL('https://log-pose-feedback.delwynnlee.chatgpt.site/review');
    url.search=new URLSearchParams(params);
    const response=await fetch(url,{headers:{'X-Log-Pose-Reader':key.trim()},
      redirect:'error',signal:AbortSignal.timeout(15000)});
    if (!response.ok) throw Error('Feedback sync failed ('+response.status+')');
    return response.json();
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , command='list', id, ...args] = process.argv;
  if (command==='list') {
    try { await importPublic(); }
    catch (error) {
      console.error('Public sync incomplete. Showing local reports only.',error.message);
      process.exitCode=1;
    }
  }
  if (command==='list') console.log(JSON.stringify(await list(inbox),null,2));
  else if (command==='show') console.log(JSON.stringify(await readReport(inbox,id),null,2));
  else if (command==='resolve') await resolveReport(inbox,id,args.join(' '));
  else throw Error('Use list, show ID or resolve ID "result"');
}
