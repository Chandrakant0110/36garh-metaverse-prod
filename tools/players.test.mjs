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
    constructor(url) { socket = this; this.url = url; this.readyState = 1; }
    send(data) { updates.push(JSON.parse(data)); }
    close() { this.readyState = 3; }
  }
});
Date.now = () => now;
const renderer = {domElement:{addEventListener:listen}, getContext:() => ({isContextLost:()=>false})};
const game = {state:'menu', frame:1, G:{renderer}};
livePlayers(game);
assert.equal(socket, undefined);
location.hostname = 'open-island-lac.vercel.app';
livePlayers(game);
assert.equal(socket.url, 'wss://cg-verse-live.chandrakant-21-07-2003.workers.dev/live');
socket.onopen();
assert.equal(updates.at(-1).active, false);
events.click();
game.started = 1;
game.state = 'play';
await Promise.resolve();
assert.ok(updates.at(-1).play && !updates.at(-1).active);
assert.equal(updates.at(-1).launch, 'pressed');
game.frame++;
tick();
assert.equal(updates.at(-1).active, false);
game.playFrame = game.frame;
tick();
assert.equal(updates.at(-1).launch, 'started');
assert.equal(updates.at(-1).active, true);
socket.onmessage({data:'ack:pressed'});
tick();
assert.equal(updates.at(-1).launch, 'started');
socket.onmessage({data:'ack:started'});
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
  game.playFrame = ++game.frame; now += 20000; tick(); socket.onmessage({data:'0'});
}
assert.equal(updates.at(-1).active, false);
events.keydown();
tick();
assert.equal(updates.at(-1).active, true);
document.hidden = true;
events.visibilitychange();
assert.ok(label.hidden && socket.readyState === 3);

document.hidden = false;
Object.defineProperty(navigator, 'userAgentData', {value:{platform:'Android', getHighEntropyValues:async () => ({model:'motorola edge 60 pro'})}});
const start = {state:'menu', G:{renderer}};
location.hostname = '36garhmetaverse.euphron.in';
livePlayers(start);
assert.equal(socket.url, 'wss://36garhmetaverse.euphron.in/live');
socket.onopen();
events.click();
start.started = 1;
start.state = 'play';
await Promise.resolve();
socket.onmessage({data:'ack:pressed'});
events.error({message:'private message'});
now += 11000;
tick();
await new Promise(resolve => setImmediate(resolve));
assert.deepEqual(updates.at(-1).issue, {kind:'start-js',model:'motorola edge 60 pro'});
assert.equal(updates.at(-1).active, false);
socket.onmessage({data:'ack:issue'});
const sent = updates.length;
tick();
assert.equal(updates.length, sent);

const invite = {state:'menu', G:{renderer}};
livePlayers(invite);
socket.onopen();
Object.assign(invite, {started:1, state:'play', playFrame:42});
tick();
assert.equal(updates.at(-1).launch, 'other');
assert.equal(updates.at(-1).play, false);
socket.onmessage({data:'ack:other'});
navigator.userAgentData.getHighEntropyValues = async () => { throw Error('denied'); };
await invite.reportFailure('gpu');
assert.deepEqual(updates.at(-1).issue, {kind:'game-gpu', model:'Android (unknown model)'});
