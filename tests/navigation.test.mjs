import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');

// Run the actual pre-paint script with a minimal header and shared storage.
function page(file, store, light = true) {
  const section = read(file).match(/UI\.header\('([a-z]+)'\)/)[1];
  const button = { setAttribute() {}, addEventListener() {} };
  let markup = '';
  const bar = {
    insertAdjacentHTML(where, html) { markup += html; },
    querySelector: () => button,
  };
  const document = {
    documentElement: { dataset: {} },
    querySelector: selector => selector === '.site-header' ? bar : null,
    querySelectorAll: () => [],
    addEventListener() {},
  };
  const window = { addEventListener() {}, matchMedia: () => ({ matches: light, addEventListener() {} }) };
  const localStorage = { getItem: k => store.get(k), setItem: (k,v) => store.set(k,v) };
  runInNewContext(read('ui.js'), { document, window, history: { pushState() {}, replaceState() {} }, localStorage });
  window.UI.header(section);
  return { markup, theme: window.UI.theme };
}

test('every entry page links to the same five sections within the Pages subdirectory', () => {
  for (const file of ['index.html','arena/index.html','tutorial.html']) {
    const { markup } = page(file, new Map());
    const base = new URL(file.replace('index.html',''), 'https://example.org/onepiecetcg/');
    const links = Array.from(markup.matchAll(/data-section="(\w+)" href="([^"]+)"/g),
      ([,id,href]) => [id, new URL(href, base).href.slice(base.origin.length)]);
    assert.deepEqual(links, [
      ['voyage','/onepiecetcg/arena/#voyage'],
      ['arena','/onepiecetcg/arena/'],
      ['cards','/onepiecetcg/#cards'],
      ['learn','/onepiecetcg/tutorial.html'],
      ['logbook','/onepiecetcg/arena/#logbook'],
    ], file);
  }
});

test('appearance persists across pages including a deliberate device preference', () => {
  const store = new Map();
  const first = page('arena/index.html',store);
  assert.equal(first.theme.now(),'dark');
  first.theme.set('light');
  const learn = page('tutorial.html',store,false);
  assert.equal(learn.theme.now(),'light');
  learn.theme.set('auto');
  assert.equal(page('index.html',store,false).theme.now(),'dark');
  assert.equal(page('arena/index.html',store,true).theme.now(),'light');
});
