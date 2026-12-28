import { DurableObject } from 'cloudflare:workers';
import dashboard from './dashboard.html';

const GAME = 'https://open-island-lac.vercel.app';
const day = ms => new Date(ms + 19800000).toISOString().slice(0, 10); // Raipur, UTC+05:30
const headers = {
  'Cache-Control': 'private, no-store',
  'Content-Security-Policy': `default-src 'none'; img-src ${GAME}; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'`,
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
    const { pathname } = new URL(request.url);
    const world = env.WORLDS.getByName('raipur');
    const deny = status => new Response(null, { status, headers });
    const page = (html, status = 200) => new Response(html, {
      status, headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' }
    });
    if (pathname === '/live') {
      if (request.headers.get('Origin') !== GAME) return deny(403);
      if (request.method !== 'GET' || request.headers.get('Upgrade') !== 'websocket') return deny(426);
      const { success } = await env.CONNECTIONS.limit({ key: request.headers.get('CF-Connecting-IP') || 'unknown' });
      return success ? world.fetch(request) : deny(429);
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
    if (request.method !== 'GET') return deny(405);
    const key = request.headers.get('Cookie')?.match(/(?:^|; *)__Host-verse=([a-f0-9]{64})(?:;|$)/)?.[1];
    const owner = authorized(key, env.OWNER_KEY);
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
    const played = active || play ? today : old.played || null;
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

  webSocketMessage(ws, raw) {
    let message;
    if (typeof raw === 'string' && raw.length <= 110) {
      try { message = JSON.parse(raw); } catch {}
    }
    const { id, active, play } = message || {}, prev = ws.deserializeAttachment();
    if (typeof id !== 'string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id) ||
        (prev.id && prev.id !== id) || typeof active !== 'boolean' || typeof play !== 'boolean') {
      return ws.close(1008, 'Invalid update');
    }
    const time = Date.now(), today = day(time);
    if (prev.id && time - prev.time < 250 && active === prev.active && (!play || prev.pressed)) return;
    const sameDay = prev.day === today;
    const played = active || play || (sameDay && prev.played);
    const pressed = play || (sameDay && prev.pressed);
    if (!sameDay || played !== prev.played || pressed !== prev.pressed) this.record(id, today, active, play);
    ws.serializeAttachment({ id, active, time, day: today, played, pressed });
    if (play) ws.send('ack');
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
    const get = date => rows.find(row => row.day === date) || {day:date, visitors:0, players:0, presses:0, peak:0};
    return { live, online, days: dates.map(get), total: get('all'), now };
  }
}
