// Only requested on a failure or when included in a player bug report.
export async function device() {
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad/.test(ua)) return /iPad/.test(ua) ? 'iPad' : 'iPhone';
  if (!/Android/i.test(ua) && navigator.userAgentData?.platform !== 'Android') return 'Desktop or other';
  let model;
  try { model = (await navigator.userAgentData?.getHighEntropyValues?.(['model']))?.model; } catch {}
  model ||= ua.match(/Android[^;)]*;\s*(?:[a-z]{2}-[A-Z]{2};\s*)?([^;)]+)/)?.[1]?.split(' Build/')[0];
  model = model?.trim().replace(/\s+/g, ' ');
  return model && model !== 'K' && /^[a-zA-Z0-9][a-zA-Z0-9 ._()+-]{0,63}$/.test(model) ? model : 'Android (unknown model)';
}

export function apiHost() {
  const host = location.hostname;
  if (host === 'open-island-lac.vercel.app') return 'cg-verse-live.chandrakant-21-07-2003.workers.dev';
  if (host === '36garhmetaverse.euphron.in' || host === 'cg-verse-test-7d2ecd7.chandrakant-21-07-2003.workers.dev') return host;
}
function browserId() {
  if (!apiHost() || !globalThis.WebSocket || !crypto.randomUUID) return;
  let id = crypto.randomUUID();
  try {
    const saved = localStorage.getItem('cgPlayer');
    if (/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(saved)) id = saved;
    else localStorage.setItem('cgPlayer', id);
  } catch {}
  return id;
}

// Loading can fail before the menu opens its presence socket.
export async function loadFailure(kind) {
  const id = browserId();
  if (!id || document.hidden) return;
  try {
    const model = await device();
    const ws = new WebSocket(`wss://${apiHost()}/live`);
    ws.onopen = () => ws.send(JSON.stringify({ id, active:false, play:false, issue:{kind, model} }));
    setTimeout(() => ws.close(), 5000);
  } catch {}
}

// Presence is shared across Raipur, independently of the private WebRTC rooms.
export function livePlayers(g) {
  const id = browserId();
  if (!id) return;
  const labels = document.querySelectorAll('.live-players');
  let count;
  function display(n) {
    count = n;
    for (const label of labels) {
      label.hidden = n == null;
      if (n != null) label.textContent = n.toLocaleString('en-IN') + (innerWidth < 390 ? ' live' : n === 1 ? ' player live' : ' players live');
    }
  }

  let socket, sent, launch, issue, lastInput = Date.now(), lastSend, lastReply, retry = 0, backoff = 1000;
  let pressed = false, confirmed = false, reported = false, playing = false, errorFrame = null;
  let frame, lastFrame = lastInput;
  const failed = () => { if (g.state === 'play') errorFrame = g.playFrame; };
  addEventListener('error', failed);
  addEventListener('unhandledrejection', failed);
  g.reportFailure = async reason => {
    if (reported || document.hidden || g.state !== 'play') return;
    reported = true;
    const kind = (g.playFrame ? 'game-' : 'start-') + reason;
    issue = { kind, model: await device() };
    update();
  };
  function disconnect() {
    const old = socket;
    socket = null;
    old?.close();
    display(null);
  }
  function update() {
    if (document.hidden) return;
    const now = Date.now();
    if (socket && now - lastReply > 50000) disconnect();
    if (!socket) {
      if (now < retry) return;
      retry = now + backoff + 1000*Math.random();
      backoff = Math.min(60000, backoff*2);
      let ws;
      try { ws = new WebSocket(`wss://${apiHost()}/live`); } catch { return; }
      socket = ws;
      lastReply = now;
      sent = undefined;
      ws.onopen = () => { if (ws === socket) update(); };
      ws.onclose = () => { if (ws === socket) disconnect(); };
      ws.onmessage = e => {
        if (ws !== socket) return;
        lastReply = Date.now();
        retry = 0;
        backoff = 1000;
        if (e.data === 'ack:issue') issue = undefined;
        else if (launch && e.data === 'ack:' + launch) launch = undefined;
        else if (/^\d+$/.test(e.data)) display(Number(e.data));
      };
    }
    const running = !!g.started && g.state === 'play' && !g.photo;
    if (!running || !playing || g.playFrame !== frame) {
      if (!running) errorFrame = null;
      frame = g.playFrame;
      lastFrame = now;
    }
    playing = running;
    const lost = running && g.G.renderer.getContext().isContextLost();
    if (!confirmed && frame && !lost) {
      confirmed = true;
      launch = pressed ? 'started' : 'other';
    }
    const stalled = now - lastFrame >= 10000;
    if (running && stalled) g.reportFailure(errorFrame === frame ? 'js' : 'stall');
    const active = running && confirmed && !lost && !stalled && now - lastInput < 120000;
    if (socket.readyState === WebSocket.OPEN && (sent !== active || now - lastSend >= 20000 || launch || issue)) {
      socket.send(JSON.stringify({ id, active, play: launch === 'pressed' || launch === 'started', launch, issue }));
      lastSend = now;
      sent = active;
    }
  }

  const input = () => { lastInput = Date.now(); };
  for (const type of ['pointerdown', 'pointermove', 'keydown', 'touchmove', 'click']) addEventListener(type, input, { passive: true, capture: true });
  document.getElementById('go').addEventListener('click', () => {
    if (!g.started && !g.net?.guest) { pressed = true; launch = 'pressed'; queueMicrotask(update); }
  }, true);
  document.addEventListener('visibilitychange', () => {
    playing = false;
    if (document.hidden) disconnect(); else update();
  });
  addEventListener('resize', () => display(count));
  addEventListener('pagehide', disconnect);
  addEventListener('pageshow', update);
  setInterval(update, 1000);
  update();
}
