import { mkdir, readFile, writeFile, cp, copyFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.',import.meta.url));
const root = resolve(here,'../..');

function change(source, from, to) {
  if (!source.includes(from)) throw Error('Missing playtest integration point: '+from);
  return source.replace(from,to);
}

// Both versions use the same game hooks. Only the private server serves the
// transport that knows how to read the review inbox.
export async function instrument(path, data, base) {
  if (path.endsWith('.html')) {
    return change(data.toString(),'</head>', '<script type="module" src="'+base+'overlay.mjs"></script></head>');
  }
  if (path==='/arena/app.mjs') return data.toString()+'\n'+await readFile(join(here,'game-hook.js'),'utf8');
  if (path==='/arena/expedition.mjs') {
    const src=change(data.toString(),'endTimer=setTimeout(', 'endTimer=window.playtestTransition(');
    return change(src,'return {route};','return {route, snapshot: () => ({run: active(), exercise, scenario})};');
  }
  return data;
}

export async function build(out) {
  const feedback=join(out,'feedback');
  await mkdir(feedback,{recursive:true});
  for (const asset of ['index.html','tutorial.html','theme.css','ui.js','workshop.css','workshop.mjs','arena','data','img'])
    await cp(join(root,asset),join(out,asset),{recursive:true});
  for (const path of ['index.html','tutorial.html','arena/index.html','arena/app.mjs','arena/expedition.mjs']) {
    const target=join(out,path);
    const base=path.startsWith('arena/')?'../feedback/':'./feedback/';
    await writeFile(target,await instrument('/'+path,await readFile(target),base));
  }
  for (const asset of ['overlay.mjs','style.css','capture.mjs'])
    await copyFile(join(here,asset),join(feedback,asset));
  const queue=await readFile(join(here,'queue.mjs'),'utf8');
  const marker='// Private transport';
  if (!queue.includes(marker)) throw Error('Private transport boundary missing');
  const transport=await readFile(join(here,'public.mjs'),'utf8');
  await writeFile(join(feedback,'queue.mjs'),queue.slice(0,queue.indexOf(marker))+transport);
  const renderer=join(here,'node_modules/modern-screenshot');
  await copyFile(join(renderer,'dist/index.mjs'),join(feedback,'renderer.mjs'));
  await copyFile(join(renderer,'LICENSE'),join(feedback,'LICENSE.txt'));
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url))
  await build(join(root,'_site'));
