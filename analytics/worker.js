import { DurableObject } from 'cloudflare:workers';
import dashboard from './dashboard.html';

const VERCEL = 'https://open-island-lac.vercel.app';
const categories = ['bug', 'feature', 'place'];
const statuses = ['New', 'In review', 'Planned', 'Fixed'];
const modelName = /^[a-zA-Z0-9][a-zA-Z0-9 ._()+-]{0,63}$/;
const browsers = ['Chrome', 'Edge', 'Firefox', 'Safari', 'Samsung Internet', 'Opera', 'Other'];
const launches = ['pressed', 'started', 'other'];
const failures = ['load-init', 'load-gpu', 'start-js', 'start-stall', 'start-gpu', 'game-js', 'game-stall', 'game-gpu'];
const day = ms => new Date(ms + 19800000).toISOString().slice(0, 10); // Raipur, UTC+05:30
const headers = {
  'Cache-Control': 'private, no-store',
  'Content-Security-Policy': `default-src 'none'; img-src 'self' ${VERCEL}; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'`,
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff'
};

function authorized(key, secret) {
  if (!/^[a-f0-9]{64}$/.test(secret) || !/^[a-f0-9]{64}$/.test(key)) return false;
  const encode = new TextEncoder();
  return crypto.subtle.timingSafeEqual(encode.encode(key), encode.encode(secret));
}

export default {
  async fetch(request, env) {
    const { pathname, origin, searchParams } = new URL(request.url);
    // Euphron serves the game and API together. Vercel uses a separate Worker.
    const GAME = env.ASSETS ? origin : VERCEL;
    const world = env.WORLDS.getByName('raipur');
    const deny = status => new Response(null, { status, headers });
    const page = (html, status = 200) => new Response(env.ASSETS ? html.replaceAll(VERCEL, '') : html, {
      status, headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' }
    });
    if (pathname === '/live') {
      if (request.headers.get('Origin') !== GAME) return deny(403);
      if (request.method !== 'GET' || request.headers.get('Upgrade') !== 'websocket') return deny(426);
      const { success } = await env.CONNECTIONS.limit({ key: request.headers.get('CF-Connecting-IP') || 'unknown' });
      return success ? world.fetch(request) : deny(429);
    }
    if (pathname === '/feedback' && request.method === 'POST') {
      if (request.headers.get('Origin') !== GAME) return deny(403);
      const reply = status => new Response(null, {status, headers:{...headers, 'Access-Control-Allow-Origin':GAME}});
      const length = Number(request.headers.get('Content-Length'));
      if (!(length > 0 && length <= 8192)) return reply(413);
      const { success } = await env.FEEDBACK.limit({key:request.headers.get('CF-Connecting-IP') || 'unknown'});
      if (!success) return reply(429);
      const { token, category, message, model = '', browser = '' } = await request.json().catch(() => null) || {};
      if (typeof token !== 'string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(token) ||
          !categories.includes(category) || typeof message !== 'string' || !message.trim() ||
          message.length > 1200 || message.includes('\0') ||
          ((model !== '' || browser !== '') && (category !== 'bug' || typeof model !== 'string' ||
            !modelName.test(model) || !browsers.includes(browser)))) return reply(400);
      await world.submitFeedback(token, category, message.trim(), model, browser);
      return reply(204);
    }
    if (pathname === '/logout' && request.method === 'POST') {
      return new Response(null, { status: 303, headers: { ...headers, Location: '/dashboard',
        'Set-Cookie': '__Host-verse=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0' } });
    }
    if (pathname === '/login' && request.method === 'POST') {
      if (!(Number(request.headers.get('Content-Length')) > 0 && Number(request.headers.get('Content-Length')) <= 128)) return deny(413);
      const key = new URLSearchParams(await request.text()).get('key');
      if (!authorized(key, env.OWNER_KEY)) return page(dashboard.replace('id="error" hidden', 'id="error" role="alert"'), 401);
      return new Response(null, { status: 303, headers: { ...headers, Location: '/dashboard',
        'Set-Cookie': `__Host-verse=${key}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=2592000` } });
    }
    const key = request.headers.get('Cookie')?.match(/(?:^|; *)__Host-verse=([a-f0-9]{64})(?:;|$)/)?.[1];
    const owner = authorized(key, env.OWNER_KEY);
    if (pathname === '/inbox') {
      if (!owner) return deny(401);
      if (request.method === 'POST') {
        if (request.headers.get('Origin') !== origin) return deny(403);
        const length = Number(request.headers.get('Content-Length'));
        if (!(length > 0 && length <= 128)) return deny(413);
        const { id, status } = await request.json().catch(() => null) || {};
        if (!Number.isSafeInteger(id) || id < 1 || !statuses.includes(status)) return deny(400);
        return await world.setStatus(id, status) ? new Response(null, {status:204, headers}) : deny(404);
      }
      if (request.method !== 'GET') return deny(405);
      const category = searchParams.get('category') || '', status = searchParams.get('status') || '';
      const before = Number(searchParams.get('before') || Number.MAX_SAFE_INTEGER);
      if ((category && !categories.includes(category)) || (status && !statuses.includes(status)) ||
          !Number.isSafeInteger(before) || before < 1) return deny(400);
      return Response.json(await world.inbox(category, status, before), {headers});
    }
    if (request.method !== 'GET') return deny(405);
    if (pathname === '/stats') return owner ? Response.json(await world.stats(), { headers }) : deny(401);
    if (pathname !== '/dashboard' && pathname !== '/') return deny(404);
    return page(owner ? dashboard.replace('data-view="login"', 'data-view="owner"') : dashboard);
  }
};

export class World extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS people(id TEXT PRIMARY KEY, seen TEXT, played TEXT, pressed TEXT)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS totals(day TEXT PRIMARY KEY, visitors INTEGER, players INTEGER, presses INTEGER, peak INTEGER)');
    // Keep legacy entry estimates separate from starts verified by a rendered frame.
    this.sql.exec('CREATE TABLE IF NOT EXISTS milestones(id TEXT, metric TEXT, day TEXT, PRIMARY KEY(id, metric))');
    this.sql.exec('CREATE TABLE IF NOT EXISTS counts(day TEXT, metric TEXT, n INTEGER, PRIMARY KEY(day, metric))');
    this.sql.exec('CREATE TABLE IF NOT EXISTS problems(day TEXT, model TEXT, kind TEXT, reports INTEGER, last INTEGER, PRIMARY KEY(day, model, kind))');
    this.sql.exec(`CREATE TABLE IF NOT EXISTS feedback(
      id INTEGER PRIMARY KEY, token TEXT UNIQUE, created INTEGER, category TEXT,
      message TEXT, model TEXT, browser TEXT, status TEXT DEFAULT 'New')`);
    this.sql.exec('CREATE INDEX IF NOT EXISTS feedback_status ON feedback(status)');
  }

  submitFeedback(token, category, message, model, browser) {
    // A retry after a missing response must not create a second report.
    this.sql.exec(`INSERT INTO feedback(token,created,category,message,model,browser)
      VALUES (?,?,?,?,?,?) ON CONFLICT(token) DO NOTHING`, token, Date.now(), category, message, model, browser);
  }

  setStatus(id, status) {
    return this.sql.exec('UPDATE feedback SET status=? WHERE id=? RETURNING id', status, id).toArray().length > 0;
  }

  inbox(category, status, before) {
    const rows = this.sql.exec(`SELECT id,created,category,message,model,browser,status FROM feedback
      WHERE id < ? AND (? = '' OR category = ?) AND (? = '' OR status = ?)
      ORDER BY id DESC LIMIT 21`, before, category, category, status, status).toArray();
    return { items:rows.slice(0,20), more:rows.length > 20 };
  }

  fetch() {
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ time: Date.now() });
    this.schedule(15000);
    return new Response(null, { status: 101, webSocket: client });
  }

  // One row per browser. Only the last day of each action is needed to deduplicate.
  record(id, today, active, play) {
    const old = this.sql.exec('SELECT * FROM people WHERE id=?', id).toArray()[0] || {};
    const played = active ? today : old.played || null;
    const pressed = play ? today : old.pressed || null;
    if (old.seen === today && played === old.played && pressed === old.pressed) return;
    this.sql.exec('INSERT OR REPLACE INTO people VALUES (?,?,?,?)', id, today, played, pressed);
    const add = (date, visits, players, presses) => {
      if (visits || players || presses) this.sql.exec(`INSERT INTO totals VALUES (?,?,?,?,0)
        ON CONFLICT(day) DO UPDATE SET visitors=visitors+excluded.visitors,
        players=players+excluded.players, presses=presses+excluded.presses`, date, +visits, +players, +presses);
    };
    add(today, old.seen !== today, played === today && old.played !== today, play && old.pressed !== today);
    add('all', !old.seen, !!played && !old.played, play && !old.pressed);
  }

  measure(id, today, metric) {
    const prev = this.sql.exec('SELECT day FROM milestones WHERE id=? AND metric=?', id, metric).toArray()[0];
    if (prev?.day === today) return false;
    this.sql.exec('INSERT OR REPLACE INTO milestones VALUES (?,?,?)', id, metric, today);
    for (const date of prev ? [today] : [today, 'all']) {
      this.sql.exec('INSERT INTO counts VALUES (?,?,1) ON CONFLICT(day,metric) DO UPDATE SET n=n+1', date, metric);
    }
    return true;
  }

  webSocketMessage(ws, raw) {
    let message;
    if (typeof raw === 'string' && raw.length <= 256) {
      try { message = JSON.parse(raw); } catch {}
    }
    const { id, active, play, launch, issue } = message || {}, prev = ws.deserializeAttachment();
    if (typeof id !== 'string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id) ||
        (launch !== undefined && (!launches.includes(launch) || play !== (launch !== 'other'))) ||
        (issue !== undefined && (!failures.includes(issue?.kind) || typeof issue?.model !== 'string' ||
          !modelName.test(issue.model))) ||
        (prev.id && prev.id !== id) || typeof active !== 'boolean' || typeof play !== 'boolean') {
      return ws.close(1008, 'Invalid update');
    }
    const time = Date.now(), today = day(time);
    if (issue) {
      // First report per browser per day. The model is stored only in aggregate rows.
      if (this.measure(id, today, 'affected')) {
        for (const date of [today, 'all']) this.sql.exec(`INSERT INTO problems VALUES (?,?,?,1,?)
          ON CONFLICT(day,model,kind) DO UPDATE SET reports=reports+1, last=excluded.last`, date, issue.model, issue.kind, time);
      }
      if (issue.kind.startsWith('load-')) return ws.close(1000);
      ws.send('ack:issue');
    }
    if (!launch && !issue && prev.id && time - prev.time < 250 && active === prev.active && (!play || prev.pressed)) return;
    const sameDay = prev.day === today;
    const entered = active || launch === 'started' || launch === 'other';
    const played = entered || (sameDay && prev.played);
    const pressed = play || (sameDay && prev.pressed);
    if (!sameDay || played !== prev.played || pressed !== prev.pressed) this.record(id, today, entered, play);
    if (launch) {
      if (play) this.measure(id, today, 'attempts');
      if (launch === 'started') this.measure(id, today, 'starts');
      if (launch !== 'pressed') this.measure(id, today, 'entered');
      ws.send('ack:' + launch);
    }
    ws.serializeAttachment({ id, active, time, day: today, played, pressed });
    if (play && !launch) ws.send('ack');
    if (this.count !== undefined) ws.send(String(this.count));
    if (!sameDay || active !== prev.active || this.count === undefined) this.schedule(1000);
  }

  // Coalesce joins before broadcasting so a launch burst doesn't send N² messages.
  schedule(delay) {
    const due = Date.now() + delay;
    if (this.due <= due) return;
    this.due = due;
    this.ctx.waitUntil(this.ctx.storage.setAlarm(due));
  }
  webSocketClose() { this.schedule(1000); }
  webSocketError(ws) { ws.close(1011); this.schedule(1000); }

  snapshot() {
    const sockets = [], players = new Set(), online = new Set(), now = Date.now();
    for (const ws of this.ctx.getWebSockets()) {
      if (ws.readyState !== WebSocket.OPEN) continue;
      const { id, active, time } = ws.deserializeAttachment();
      if (now - time > 50000) { ws.close(1000, 'Expired'); continue; }
      sockets.push(ws);
      if (id) online.add(id);
      if (active) players.add(id);
    }
    return { sockets, live: players.size, online: online.size };
  }

  alarm() {
    this.due = undefined;
    const { sockets, live } = this.snapshot();
    if (live && (live !== this.count || this.day !== day(Date.now()))) {
      this.day = day(Date.now());
      this.sql.exec('UPDATE totals SET peak=? WHERE day IN (?,?) AND peak<?', live, this.day, 'all', live);
    }
    if (live !== this.count) {
      this.count = live;
      for (const ws of sockets) {
        try { ws.send(String(live)); } catch { ws.close(1011); }
      }
    }
    if (sockets.length) this.schedule(15000);
  }

  stats() {
    const { live, online } = this.snapshot(), now = Date.now();
    const dates = Array.from({length: 7}, (_, i) => day(now - (6-i)*86400000));
    const rows = this.sql.exec("SELECT * FROM totals WHERE day>=? OR day='all'", dates[0]).toArray();
    const counts = this.sql.exec("SELECT * FROM counts WHERE day>=? OR day='all'", dates[0]).toArray();
    const get = date => {
      const row = rows.find(row => row.day === date) || {day:date, visitors:0, players:0, presses:0, peak:0};
      const data = { ...row, attempts:0, starts:0, entered:0, affected:0, problems:[] };
      for (const item of counts) if (item.day === date) data[item.metric] = item.n;
      if (data.affected) data.problems = this.sql.exec(`SELECT model,kind,reports,last FROM problems
        WHERE day=? ORDER BY reports DESC, last DESC LIMIT 12`, date).toArray();
      return data;
    };
    const feedback = this.sql.exec(`SELECT (SELECT MAX(id) FROM feedback) AS latest,
      (SELECT COUNT(*) FROM feedback WHERE status='New') AS pending`).one();
    return { live, online, days: dates.map(get), total: get('all'), feedback, now };
  }
}
