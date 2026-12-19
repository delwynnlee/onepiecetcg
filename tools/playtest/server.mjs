import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inbox, list, readReport, store } from './inbox.mjs';

const here = fileURLToPath(new URL('.',import.meta.url));
const root = resolve(here,'../..');
const types = {'.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.mjs':'text/javascript',
  '.svg':'image/svg+xml', '.webp':'image/webp', '.png':'image/png', '.json':'application/json'};
const special = new Map([
  ['/__test/overlay.mjs','overlay.mjs'], ['/__test/style.css','style.css'],
  ['/__test/capture.mjs','capture.mjs'], ['/__test/queue.mjs','queue.mjs'],
  ['/__test/renderer.mjs','node_modules/modern-screenshot/dist/index.mjs']
]);

// The public Pages artifact has no overlay, hotkey, hooks or API client.
// Serve only game assets and the private client's explicit entry points.
async function asset(path) {
  if (path === '/' || path === '/arena/') path += 'index.html';
  const extra = special.get(path);
  if (!extra && !/^\/(?:index\.html|tutorial\.html|ui\.js|theme\.css|workshop\.(?:css|mjs)|data\/cards\.json|(?:arena|img)\/[\w-]+\.(?:html|css|mjs|png|svg|webp))$/.test(path)) return;
  let data = await readFile(extra ? join(here,extra) : join(root,path));
  if (path.endsWith('.html')) {
    data = data.toString().replace('</head>', '<script type="module" src="/__test/overlay.mjs"></script></head>');
  } else if (path === '/arena/app.mjs') {
    data = data.toString() + '\n' + await readFile(join(here,'game-hook.js'),'utf8');
  } else if (path === '/arena/expedition.mjs') {
    // Delay the automatic return to the chart if a result is being reported.
    data = data.toString().replace('endTimer=setTimeout(', 'endTimer=window.playtestTransition(')
      .replace('return {route};','return {route, snapshot: () => ({run: active(), exercise, scenario})};');
  }
  return { data, type:types[extname(path)] };
}

async function payload(req) {
  let length=0;
  const chunks=[];
  for await (const chunk of req) {
    length+=chunk.length;
    if (length > 9*1024*1024) throw new RangeError();
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString());
}

export function server(dir=inbox, preview='') {
  return createServer(async (req,res)=>{
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    const end = (status, body='', type='text/plain')=>{
      res.writeHead(status,{'Content-Type':type});
      res.end(body);
    };
    try {
      const port = req.socket.localPort;
      const allowed = ['localhost','127.0.0.1',req.socket.localAddress].filter(Boolean).map(h=>h+':'+port);
      if (preview) allowed.push(preview);
      if (!allowed.includes(req.headers.host)) return end(403);
      const path = req.url.split('?')[0];
      if (path.startsWith('/__inbox/')) {
        // Hosted deployments rely on the owner-authenticated Cloud gateway.
        // JSON plus a custom header and an exact Origin prevent cross-site use.
        const origin = preview ? 'https://'+preview : 'http://'+req.headers.host;
        if (req.method!=='POST' || req.headers.origin!==origin ||
            req.headers['x-log-pose']!=='playtest' || req.headers['content-type']!=='application/json') return end(403);
        const input=await payload(req);
        if (!input || typeof input!=='object') return end(400);
        let result;
        if (path==='/__inbox/send') result=await store(dir,input);
        else if (path==='/__inbox/list') result=await list(dir);
        else if (path==='/__inbox/read') {
          const report=await readReport(dir,input.id);
          const png = report.image ? 'data:image/png;base64,' + (await readFile(join(dir,input.id,'screen.png'))).toString('base64') : null;
          result={...report,png};
        } else return end(404);
        return end(200,JSON.stringify(result),'application/json');
      }
      if (!['GET','HEAD'].includes(req.method)) return end(405);
      const found = await asset(path);
      if (!found) return end(404);
      end(200,found.data,found.type);
    } catch (error) {
      if (error.code==='ENOENT') return end(404);
      if (error instanceof RangeError || error instanceof SyntaxError) return end(400);
      end(500);
    }
  });
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const host=process.env.CODEX_PREVIEW_HOST || '';
  if (host && !/^[a-z0-9-]+\.chatgpt\.site$/.test(host)) throw Error('Expected an authenticated Cloud preview host');
  server(inbox,host).listen(3000,host?'0.0.0.0':'127.0.0.1',()=>console.log('Private playtest ready on port 3000'));
}
