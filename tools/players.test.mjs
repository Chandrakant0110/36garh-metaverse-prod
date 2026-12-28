import assert from 'node:assert/strict';
import { livePlayers } from '../src/raipur/live.js';

Object.defineProperty(globalThis, 'localStorage', {value: {getItem: () => null, setItem() {}}});
const events = {}, updates = [], label = {};
const listen = (type, fn) => { events[type] = fn; };
let tick, socket, now = 1000;
Object.assign(globalThis, {
  innerWidth: 800, location: {hostname:'localhost'}, addEventListener:listen,
  document:{addEventListener:listen, querySelectorAll:()=>[label], getElementById:()=>({addEventListener:listen})},
  setInterval(fn) { tick = fn; },
  WebSocket:class {
    static OPEN = 1;
    constructor() { socket = this; this.readyState = 1; }
    send(data) { updates.push(JSON.parse(data)); }
    close() { this.readyState = 3; }
  }
});
Date.now = () => now;
const game = {state:'menu', frame:1};
livePlayers(game);
assert.equal(socket, undefined);
location.hostname = 'open-island-lac.vercel.app';
livePlayers(game);
socket.onopen();
assert.equal(updates.at(-1).active, false);
events.click();
game.started = 1;
game.state = 'play';
await Promise.resolve();
assert.ok(updates.at(-1).play && updates.at(-1).active);
socket.onmessage({data:'ack'});
socket.onmessage({data:'1'});
assert.equal(label.textContent, '1 player live');
game.state = 'pause';
tick();
assert.ok(!updates.at(-1).active && !updates.at(-1).play);
events.click();
game.state = 'play';
tick();
assert.ok(updates.at(-1).active && !updates.at(-1).play);
for (let i=0; i<6; i++) {
  game.frame++; now += 20000; tick(); socket.onmessage({data:'0'});
}
assert.equal(updates.at(-1).active, false);
events.keydown();
tick();
assert.equal(updates.at(-1).active, true);
document.hidden = true;
events.visibilitychange();
assert.ok(label.hidden && socket.readyState === 3);
