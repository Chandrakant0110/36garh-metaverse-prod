import assert from 'node:assert/strict';

globalThis.location = { search: '?touch=0' };
const { Crew } = await import('../src/raipur/crew.js');
const net = { room: {} };
const crew = Object.assign(Object.create(Crew.prototype), { g: { net, ui: { toast() {} } }, mic: null, mc: { hidden: true } });
let requests = 0, stops = 0;
const stream = { getTracks: () => [{ stop() { stops++; } }] };
navigator.mediaDevices = { async getUserMedia() { requests++; return stream; } };

// The player leaves while the browser's permission prompt is open.
const pending = crew.voice();
const duplicate = crew.voice();
net.room = null;
await Promise.all([pending, duplicate]);
assert.equal(requests, 1);
assert.equal(stops, 1);
assert.equal(crew.mic, null);
assert.ok(crew.mc.hidden);

net.room = {};
await crew.voice();
assert.equal(crew.mic, stream);
await crew.voice();
assert.equal(stops, 2);
assert.equal(crew.mic, null);

// A round can end before the police countdown expires.
net.mates = new Map();
crew.bar = {};
crew.g.lock = 1;
crew.cp = { lk: 1 };
crew.stop();
assert.equal(crew.g.lock, 0);
assert.equal(crew.cp, null);
