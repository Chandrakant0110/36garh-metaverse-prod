// Run after npm run build. Exercise the shipped loader without sending a visit.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync('dist/index.html', 'utf8');
const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const boot = inline.find(s => s.includes('sessionStorage.boot'));
const analytics = inline.filter(s => s.includes('/_vercel/insights/script.js'));
assert.equal(analytics.length, 1);
assert.ok(!readFileSync('dist/raipur.html', 'utf8').includes('/_vercel/insights/'));

const scripts = [], timers = [], window = {};
const document = { createElement: tag => ({ tagName: tag.toUpperCase() }), head: { append: s => scripts.push(s) } };
for (const hostname of ['localhost', 'open-island-preview.vercel.app', '36garhmetaverse.euphron.in', 'open-island-lac.vercel.app']) {
  const location = new URL('https://' + hostname + '/?touch=1#play=abcdefghijkl');
  runInNewContext(analytics[0], { window, document, location });
  assert.equal(scripts.length, hostname === 'open-island-lac.vercel.app' ? 1 : 0);
}
const [name, beforeSend] = window.vaq[0];
assert.equal(name, 'beforeSend');
assert.equal(beforeSend({ url: 'https://open-island-lac.vercel.app/?touch=1#play=abcdefghijkl' }).url, 'https://open-island-lac.vercel.app/');

let onError;
runInNewContext(boot, {
  addEventListener(type, fn) { if (type === 'error') onError = fn; },
  setInterval() {}, setTimeout(fn, delay) { timers.push(delay); }
});
const initial = timers.length;
onError({ target: scripts[0] });
assert.equal(timers.length, initial);
onError({ target: { tagName: 'SCRIPT', id: 'cgmain' } });
assert.equal(timers.length, initial + 1);
