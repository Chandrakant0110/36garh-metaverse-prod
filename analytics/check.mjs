// Local Wrangler only. The owner key here is a dummy, never a deployment credential.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';

const base = 'http://127.0.0.1:8798';
const origin = process.argv.includes('--same-origin') ? base : 'https://open-island-lac.vercel.app';
if (origin === base) {
  const game = await fetch(base);
  assert.match(await game.text(), /<title>CG Verse<\/title>/);
  assert.equal(game.headers.get('X-Robots-Tag'), 'noindex, nofollow');
}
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
    else if (e.data.startsWith('ack:')) (ws.acks ||= new Set()).add(e.data);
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

const baseline = await stats();
const pressed = await open(), crashed = await open(), invite = await open(), retry = await open();
const model = 'motorola edge 60 pro';
const report = (ws, id, launch, issue) => ws.send(JSON.stringify({
  id, active:launch === 'started' || launch === 'other', play:launch === 'pressed' || launch === 'started', launch, issue
}));
try {
  const player = crypto.randomUUID(), failed = crypto.randomUUID();
  report(pressed, player, 'pressed');
  report(crashed, failed, 'pressed');
  await wait(250);
  const pending = await stats();
  assert.equal(pending.live, 0);
  assert.equal(pending.total.players, baseline.total.players);
  assert.equal(pending.total.attempts, baseline.total.attempts + 2);
  assert.equal(pending.total.starts, baseline.total.starts);
  report(pressed, player, 'started');
  report(retry, player, 'started');
  report(invite, crypto.randomUUID(), 'other');
  for (let i=0; i<2; i++) report(crashed, failed, undefined, { kind:'start-js', model });
  await wait(350);
  const current = await stats();
  assert.equal(current.live, 2);
  assert.ok(crashed.acks.has('ack:issue') && pressed.acks.has('ack:started'));
  for (const [row, old] of [[current.total, baseline.total],[current.days.at(-1), baseline.days.at(-1)]]) {
    assert.equal(row.presses, old.presses + 2);
    assert.equal(row.attempts, old.attempts + 2);
    assert.equal(row.starts, old.starts + 1);
    assert.equal(row.entered, old.entered + 2);
    assert.equal(row.affected, old.affected + 1);
    const reports = r => r.problems.find(p => p.model === model && p.kind === 'start-js')?.reports || 0;
    assert.equal(reports(row), reports(old)+1);
  }
  assert.ok(!JSON.stringify(current).includes(failed));
  const loading = await open();
  const lost = once(loading, 'close', {signal:AbortSignal.timeout(3000)});
  report(loading, crypto.randomUUID(), undefined, {kind:'load-gpu', model:'Android (unknown model)'});
  assert.equal((await lost)[0].code, 1000);
  const boot = await stats();
  assert.equal(boot.total.visitors, current.total.visitors);
  assert.equal(boot.total.presses, current.total.presses);
  assert.equal(boot.total.affected, current.total.affected+1);
  const closed = once(crashed, 'close', { signal: AbortSignal.timeout(3000) });
  report(crashed, failed, undefined, {kind:'start-js',model:'<script>'});
  assert.equal((await closed)[0].code, 1008);
} finally { for (const ws of [pressed, crashed, invite, retry]) ws.close(); }

// Player submissions never grant read access. Only the owner can change status.
const owner = {Cookie:cookie.split(';')[0]};
const submit = (report, from = origin) => fetch(base+'/feedback', {
  method:'POST', headers:{Origin:from}, body:JSON.stringify(report)
});
const inbox = async query => (await fetch(base+'/inbox'+query, {headers:owner})).json();
const change = (id,status,from=base) => fetch(base+'/inbox', {
  method:'POST', headers:{...owner, Origin:from}, body:JSON.stringify({id,status})
});
assert.equal((await fetch(base+'/inbox')).status,401);
assert.equal((await fetch(base+'/inbox',{method:'POST'})).status,401);
const initial = (await stats()).feedback;
const bug = {token:crypto.randomUUID(),category:'bug',message:'  खेल शुरू नहीं हुआ  ',model,browser:'Chrome'};
assert.equal((await submit(bug,'https://example.org')).status,403);
assert.equal((await submit({...bug,message:'   '})).status,400);
assert.equal((await submit({...bug,category:'invalid'})).status,400);
assert.equal((await submit({...bug,message:'x'.repeat(1201)})).status,400);
assert.equal((await submit({...bug,category:'place'})).status,400);
const result = await submit(bug);
assert.equal(result.status,204);
assert.equal(result.headers.get('Access-Control-Allow-Origin'),origin);
assert.equal((await submit(bug)).status,204);
const {items:[entry]} = await inbox('?category=bug&status=New');
assert.equal(entry.message,bug.message.trim());
assert.equal(entry.model,model);
assert.equal(entry.browser,'Chrome');
assert.equal(entry.token,undefined);
assert.equal((await stats()).feedback.pending,initial.pending+1);
assert.equal((await change(entry.id,'Fixed','https://example.org')).status,403);
assert.equal((await change(entry.id,'unknown')).status,400);
assert.equal((await change(entry.id,'In review')).status,204);
assert.equal((await inbox('?status=In%20review')).items[0].id,entry.id);
for (const category of ['feature','place']) {
  assert.equal((await submit({category,token:crypto.randomUUID(),message:'Raipur '+category})).status,204);
  assert.equal((await inbox('?category='+category)).items[0].category,category);
}
const recent = await stats();
assert.equal(recent.feedback.pending,initial.pending+2);
assert.equal((await inbox('?before='+recent.feedback.latest)).items[0].category,'feature');
assert.equal(recent.total.attempts,baseline.total.attempts+2);
assert.ok(!JSON.stringify(recent).includes(entry.message));
