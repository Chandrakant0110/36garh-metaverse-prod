// Local Wrangler only. The owner key here is a dummy, never a deployment credential.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';

const origin = 'https://open-island-lac.vercel.app';
const base = 'http://127.0.0.1:8798';
const login = key => fetch(base + '/login', {method:'POST', body:new URLSearchParams({key}), redirect:'manual'});
assert.equal((await fetch(base + '/stats')).status, 401);
assert.equal((await fetch(base + '/live')).status, 403);
const rejected = await login('invalid');
assert.equal(rejected.status, 401);
assert.match(await rejected.text(), /data-view="login"[\s\S]*id="error" role="alert"/);
const res = await login('a'.repeat(64));
assert.equal(res.status, 303);
const cookie = res.headers.get('set-cookie');
assert.match(cookie, /Secure; HttpOnly/);
const dashboard = await fetch(base + '/dashboard', {headers: {Cookie:cookie.split(';')[0]}});
assert.match(await dashboard.text(), /data-view="owner"/);
const stats = async () => (await fetch(base + '/stats', {headers: {Cookie:cookie.split(';')[0]}})).json();
async function open() {
  const ws = new WebSocket(base.replace('http:', 'ws:') + '/live', {headers:{Origin:origin}});
  ws.addEventListener('message', e => {
    if (e.data === 'ack') ws.confirmed = true;
    else { assert.match(e.data, /^\d+$/); ws.count = +e.data; }
  });
  await once(ws, 'open', { signal: AbortSignal.timeout(5000) });
  return ws;
}
const send = (ws,id,active,play=false) => ws.send(JSON.stringify({id,active,play}));
const before = await stats();
const first = crypto.randomUUID(), second = crypto.randomUUID();
const a = await open(), b = await open(), duplicate = await open();
try {
  send(a, first, true, true);
  send(duplicate, first, true, true);
  send(b, second, false);
  await wait(2100);
  assert.equal(b.count, 1);
  assert.ok(a.confirmed);
  send(b, second, true);
  await wait(2100);
  assert.equal(a.count, 2);
  duplicate.close();
  send(a, first, false);
  await wait(2100);
  assert.equal(b.count, 1);
  b.close();
  await wait(2100);
  assert.equal(a.count, 0);
  const after = await stats();
  assert.equal(after.live, 0);
  assert.equal(after.total.players, before.total.players+2);
  assert.equal(after.total.visitors, before.total.visitors+2);
  assert.equal(after.total.presses, before.total.presses+1);
  assert.ok(after.days.at(-1).peak >= 2);
} finally { a.close(); b.close(); duplicate.close(); }
