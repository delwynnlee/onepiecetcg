import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const code = html.slice(html.indexOf('function bindOptions('), html.indexOf('const KIND_GROUP'));

function picker() {
  const viewport = Object.assign(new EventTarget(), { height: 666, offsetTop: 0 });
  const input = Object.assign(new EventTarget(), {
    select() {}, blur() {}, setAttribute() {}, removeAttribute() {},
    getBoundingClientRect: () => ({ top: 424, bottom: 466 }),
  });
  const list = Object.assign(new EventTarget(), {
    hidden: true, scrollHeight: 2408,
    closest: () => ({ dataset: { i: '1' } }),
    classList: { toggle: (_, value) => { list.above = value; } },
    style: { setProperty: (_, value) => { list.room = parseFloat(value); } },
  });
  const elements = { input, '.pklist': list, '.pk-clear': new EventTarget(),
    '.sheet-head': { getBoundingClientRect: () => ({ bottom: 159 }) } };
  const { makePicker } = runInNewContext(code+'\n({ makePicker })', {
    window: { visualViewport: viewport }, $: key => elements[key],
    E: { rail: { getBoundingClientRect: () => ({ top: 93, bottom: 666 }) } },
    nf: new Intl.NumberFormat(), norm: s => s, stateChanged() {},
  });
  const chosen = [];
  makePicker('set', {
    items: () => ['OP16','OP15'].map(v => ({ v, html: v, count: 100 })),
    apply: value => chosen.push(value),
  }).bind();
  input.dispatchEvent(new Event('focus'));
  return { list, input, viewport, chosen };
}

test('swiping across a set leaves the menu open until a completed click selects an option', () => {
  const { list, chosen } = picker();
  for (const type of ['pointerdown','pointermove','pointercancel','scroll']) {
    assert.ok(list.dispatchEvent(new Event(type, { cancelable: true })));
  }
  assert.deepEqual(chosen, []);
  assert.equal(list.hidden, false);
  const mouse = Object.assign(new Event('mousedown', { cancelable: true }), { button: 0 });
  list.dispatchEvent(mouse);
  assert.ok(mouse.defaultPrevented);
  assert.deepEqual(chosen, []);
  list.dispatchEvent(new Event('click'));
  assert.deepEqual(chosen, ['OP15']);
  assert.equal(list.hidden, true);
});

test('the set list fits between the sheet header and field and adapts to viewport changes', () => {
  const { list, input, viewport } = picker();
  assert.equal(list.above, true);
  assert.ok(list.room > 200 && list.room < 424 - 159);
  input.getBoundingClientRect = () => ({ top: 178, bottom: 220 });
  viewport.height = 410;
  viewport.dispatchEvent(new Event('resize'));
  assert.equal(list.above, false);
  assert.ok(list.room > 150 && list.room < viewport.height - 220);
});
