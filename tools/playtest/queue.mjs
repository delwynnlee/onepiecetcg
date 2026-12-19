// Keep the image and scene together until the server acknowledges this exact ID.
// IndexedDB transactions resolve only once the write is durable.
const memory = new Map();
let db;
function open() {
  return db ||= new Promise((resolve,reject)=>{
    const req = indexedDB.open(publicGame?'logpose-public-feedback':'logpose-private-feedback',1);
    req.onupgradeneeded = () => req.result.createObjectStore('pending',{keyPath:'id'});
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function transaction(method,arg) {
  const database=await open();
  return new Promise((resolve,reject)=>{
    const tx=database.transaction('pending',method==='getAll'?'readonly':'readwrite');
    const table=tx.objectStore('pending');
    const req=method==='getAll'?table.getAll():table[method](arg);
    tx.oncomplete=()=>resolve(req.result);
    tx.onabort=()=>reject(tx.error);
  });
}
export async function pending() {
  const rows=new Map(memory);
  try { for (const row of await transaction('getAll')) rows.set(row.id,row); } catch {}
  return [...rows.values()];
}
export async function deliver(report) {
  memory.set(report.id,report);
  let stored=false;
  try { await transaction('put',report); stored=true; } catch {}
  try {
    const ack=await request('send',report);
    if (ack.delivered!==true || ack.id!==report.id) throw Error('No acknowledgement');
    memory.delete(report.id);
    if (stored) await transaction('delete',report.id);
    return 'Delivered';
  } catch {
    return stored?'Queued':'Failed';
  }
}
export async function retry() {
  const rows=await pending();
  for (const row of rows) await deliver(row);
}

// Private transport
export const publicGame=false;
export async function request(action,body={}) {
  const res=await fetch('/__inbox/'+action,{
    method:'POST', headers:{'Content-Type':'application/json','X-Log-Pose':'playtest'},
    body:JSON.stringify(body),signal:AbortSignal.timeout(15000),redirect:'error'
  });
  if (!res.ok) throw Error('Could not reach inbox');
  return res.json();
}
