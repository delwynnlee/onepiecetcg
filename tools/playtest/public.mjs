// The game never fetches the review inbox. Keep only receipts on this device.
export const publicGame=true;
const receiptsKey='logpose.feedback.receipts.v1';
function receipts() {
  try {
    const rows=JSON.parse(localStorage.getItem(receiptsKey));
    if (Array.isArray(rows)) return rows.filter(row=>typeof row?.id==='string' && typeof row.page==='string');
  } catch {}
  return [];
}
export async function request(action,body) {
  if (action==='list') return receipts();
  if (action!=='send') throw Error('Unsupported action');
  const res=await fetch('https://log-pose-feedback.delwynnlee.chatgpt.site/submit',{
    method:'POST',body:JSON.stringify(body),credentials:'omit',referrerPolicy:'no-referrer',
    signal:AbortSignal.timeout(20000),redirect:'error'
  });
  if (!res.ok) throw Error('Report not accepted');
  const ack=await res.json();
  if (ack.delivered===true && ack.id===body.id) {
    const row={id:body.id,page:body.scene.page,received:new Date().toISOString()};
    try {
      const items=[row,...receipts().filter(r=>r.id!==row.id)].slice(0,20);
      localStorage.setItem(receiptsKey,JSON.stringify(items));
    } catch {}
  }
  return ack;
}
