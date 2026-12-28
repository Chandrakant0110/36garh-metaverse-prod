// Presence is shared across Raipur, independently of the private WebRTC rooms.
export function livePlayers(g) {
  if (location.hostname !== 'open-island-lac.vercel.app' || !globalThis.WebSocket || !crypto.randomUUID) return;
  let id = crypto.randomUUID();
  try {
    const saved = localStorage.getItem('cgPlayer');
    if (/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(saved)) id = saved;
    else localStorage.setItem('cgPlayer', id);
  } catch {}
  const labels = document.querySelectorAll('.live-players');
  let count;
  function display(n) {
    count = n;
    for (const label of labels) {
      label.hidden = n == null;
      if (n != null) label.textContent = n.toLocaleString('en-IN') + (innerWidth < 390 ? ' live' : n === 1 ? ' player live' : ' players live');
    }
  }

  let socket, sent, pending = false, lastInput = Date.now(), lastSend, lastReply, retry = 0, backoff = 1000;
  let frame = g.frame, lastFrame = lastInput;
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
      try { ws = new WebSocket('wss://cg-verse-live.chandrakant-21-07-2003.workers.dev/live'); } catch { return; }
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
        if (e.data === 'ack') pending = false;
        else if (/^\d+$/.test(e.data)) display(Number(e.data));
      };
    }
    if (g.frame !== frame) { frame = g.frame; lastFrame = now; }
    const active = !!g.started && g.state === 'play' && !g.photo && now - lastInput < 120000 && now - lastFrame < 10000;
    if (socket.readyState === WebSocket.OPEN && (sent !== active || now - lastSend >= 20000 || pending)) {
      socket.send(JSON.stringify({ id, active, play: pending }));
      lastSend = now;
      sent = active;
    }
  }

  const input = () => { lastInput = Date.now(); };
  for (const type of ['pointerdown', 'pointermove', 'keydown', 'touchmove', 'click']) addEventListener(type, input, { passive: true, capture: true });
  document.getElementById('go').addEventListener('click', () => {
    if (!g.started && !g.net?.guest) { pending = true; queueMicrotask(update); }
  }, true);
  document.addEventListener('visibilitychange', () => document.hidden ? disconnect() : update());
  addEventListener('resize', () => display(count));
  addEventListener('pagehide', disconnect);
  addEventListener('pageshow', update);
  setInterval(update, 1000);
  update();
}
