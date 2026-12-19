import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

// Exercise the rulebook's actual selection handler with controlled image events.
function rulebook() {
  const html = readFileSync(new URL('../tutorial.html',import.meta.url),'utf8');
  const code = html.slice(html.indexOf('const example ='),html.indexOf('function explainZone'));
  class Element {
    children = [];
    classList = { toggle() {} };
    append(...nodes) { this.children.push(...nodes); }
    replaceChildren(...nodes) {
      for (const node of this.children) node.isConnected = false;
      this.children = nodes;
      for (const node of nodes) node.isConnected = true;
    }
  }
  const sample = new Element(), retry = new Element();
  const fields = {h3:{textContent:'Monkey.D.Luffy'},p:{textContent:'Leader'},a:{}};
  const elements = {'.sample':sample, '#retry-art':retry, '.example':{querySelector:key=>fields[key]},
    '.example h3':fields.h3, '.example p':fields.p, '#types button':{textContent:'Leader'}};
  let select;
  runInNewContext(code,{
    document:{createElement:()=>new Element(),querySelectorAll:()=>[]},
    Image:Element, $:key=>elements[key], choose:(_,handler)=>{select=handler;}
  });
  return {sample, retry, select, link:fields.a};
}

test('Character example requests art immediately and remains readable through failure and retry',()=>{
  const {sample,retry,select,link} = rulebook();
  select({textContent:'Character'},1);
  const [face,image] = sample.children;
  assert.equal(image.loading,'eager');
  assert.match(image.src,/ST01-009\.webp$/);
  assert.equal(link.href,'./#card=ST01-009');
  image.onerror();
  assert.equal(retry.hidden,false);
  assert.equal(face.children[1].textContent,'Nefeltari Vivi');
  assert.deepEqual(face.children.slice(2,-1).map(row=>[row.textContent,row.children[0].textContent]),
    [['Cost',2],['Power','4,000'],['Counter','+1,000']]);
  retry.onclick();
  const replacement = sample.children[1];
  assert.notEqual(replacement,image);
  replacement.onload();
  assert.equal(replacement.hidden,false);
  assert.equal(retry.hidden,true);
});

test('A late art failure cannot replace the next selection or cover DON!!',()=>{
  const {sample,retry,select,link} = rulebook();
  select({textContent:'Character'},1);
  const old = sample.children[1];
  select({textContent:'Event'},2);
  old.onerror();
  assert.equal(retry.hidden,true);
  assert.match(sample.children[1].src,/ST01-014\.webp$/);
  select({textContent:'DON!!'},4);
  old.onload();
  assert.equal(link.hidden,true);
  assert.equal(sample.children.length,1);
  assert.equal(sample.children[0].textContent,'DON!!');
});
