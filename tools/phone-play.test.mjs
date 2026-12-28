import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import raipur from '../src/raipur/plugin.js';

globalThis.location = { search: '?touch' };
const { UI } = await import('../src/raipur/ui.js');

test('a stale animation callback after a slow boot cannot rewind Raipur physics', () => {
  const plugin = raipur();
  const { code } = plugin.load(fileURLToPath(new URL('../src/main.js', import.meta.url)) + '?raipur');
  // Run the transformed game loop without constructing the WebGL world.
  const source = code.slice(code.indexOf('class Game {'), code.indexOf('\nconst V ='));
  const ticks = [];
  let next;
  const loop = runInNewContext(source + '\nGame.prototype.loop', {
    performance: { now: () => 20000 }, window: {}, document: {},
    requestAnimationFrame(fn) { next = fn; }
  });
  loop.call({ tick: dt => ticks.push(dt) });
  next(2000);
  next(20016);
  next(20010);
  next(20032);
  assert.deepEqual(ticks, [.016, .016]);
});

test('Android shows driving controls only after a completed frame', t => {
  const hud = { hidden: true };
  const g = { state: 'play', frame: 8, G: { renderer: { getContext: () => ({ isContextLost: () => false }) } } };
  globalThis.window = Object.assign(new EventTarget(), { ready: 4 });
  globalThis.document = { querySelector: () => hud };
  let check;
  t.mock.method(globalThis, 'setInterval', fn => { check = fn; });
  UI.prototype.waitForPlay.call({ g });
  g.frame++;
  check();
  assert.equal(hud.hidden, true);
  window.ready++;
  check();
  assert.equal(hud.hidden, false);
});
