export const publicGame=false;
export async function request(action,body={}) {
  const res=await fetch('/__inbox/'+action,{
    method:'POST', headers:{'Content-Type':'application/json','X-Log-Pose':'playtest'},
    body:JSON.stringify(body),signal:AbortSignal.timeout(15000),redirect:'error'
  });
  if (!res.ok) throw Error('Could not reach inbox');
  return res.json();
}
