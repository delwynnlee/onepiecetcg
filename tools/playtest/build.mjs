import { mkdir, cp } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.',import.meta.url));
const root = resolve(here,'../..');

// Pages can publish either the default branch or the Actions artifact.
// Both serve the same static application without source transformations.
export async function build(out) {
  await mkdir(out,{recursive:true});
  for (const asset of ['index.html','tutorial.html','theme.css','ui.js','workshop.css','workshop.mjs','arena','data','img','feedback'])
    await cp(join(root,asset),join(out,asset),{recursive:true});
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url))
  await build(join(root,'_site'));
