// Swami Vivekananda Airport: where it stands, its road, and what the rest of the city has to know about it.
// The layout (runway 06/24, taxiways, aprons, terminals, tower) follows OpenStreetMap. The real airport is about 12 km from Ghadi Chowk;
// here it stands right behind the eastern edge of the map, and GE Road leads to it.
// Frame: u along the runway towards the north-east, v away from it towards the terminal. 0,0 = middle of the old runway.
export const AO = [4000, 1450], AU = [.85718, -.51502], AV = [-.51502, -.85718], air = (u, v) => [AO[0]+AU[0]*u+AV[0]*v, AO[1]+AU[1]*u+AV[1]*v], airL = (x, z) => [(x-AO[0])*AU[0]+(z-AO[1])*AU[1], (x-AO[0])*AV[0]+(z-AO[1])*AV[1]], aface = (du, dv) => Math.atan2(AU[0]*du+AV[0]*dv, AU[1]*du+AV[1]*dv), AYAW = Math.atan2(-AU[1], AU[0]);
export const RW = { a: -1076, b: 2100, w: 23 };
// taxiways: centre lines with half width
export const TAXI = [[[56, 35], [71, 140], [77, 186]], [[88, 0], [56, 35], [26, 0]], [[186, 54], [190, 250], [205, 265], [309, 265], [326, 251], [324, 47]], [[220, 0], [186, 54], [156, 0]], [[358, 0], [324, 47], [295, 0]]];
// fences: airside boundary, u v
export const FENCE = [[-1240, -330], [2230, -330], [2230, 120], [560, 420], [430, 474], [430, 810], [-70, 810], [-70, 452], [-240, 320], [-1240, 220]];
// ---- the road: from the eastern gates of GE Road to the forecourt, a dual carriageway with a green strip in the middle
const G0 = [2346.6, 600.0], GD = [.9927, .1205], OFF = 8.9, bez = (a, b, c, d, t) => { const u = 1-t; return [0, 1].map(i => u*u*u*a[i]+3*u*u*t*b[i]+3*u*t*t*c[i]+t*t*t*d[i]); };
export const ROAD = (() => { const E = air(80, 760), P = []; for (let i = 0; i <= 110; i++) P.push(bez(G0, [G0[0]+GD[0]*560, G0[1]+GD[1]*560], [E[0]-AU[0]*480, E[1]-AU[1]*480], E, i/110)); return P; })();
export const side = (P, o) => P.map((p, i) => { const a = P[Math.max(0, i-1)], b = P[Math.min(P.length-1, i+1)], l = Math.hypot(b[0]-a[0], b[1]-a[1]) || 1; return [p[0]+(b[1]-a[1])/l*o, p[1]-(b[0]-a[0])/l*o]; }); // + = to the left of the way
// the one-way loop past the terminal (u, v)
export const LOOP = (() => { const P = [], arc = (cu, cv, r, a0, a1, n = 9) => { for (let i = 0; i <= n; i++) { const a = (a0+(a1-a0)*i/n)*Math.PI/180; P.push([cu+Math.cos(a)*r, cv+Math.sin(a)*r]); } }, vE = 760+OFF, vW = 760-OFF; const line = (a, b) => { const n = Math.max(1, Math.round(Math.hypot(b[0]-a[0], b[1]-a[1])/9)); for (let i = 1; i < n; i++) P.push([a[0]+(b[0]-a[0])*i/n, a[1]+(b[1]-a[1])*i/n]); };
  P.push([80, vE]); line([80, vE], [312, vE]); arc(312, vE-24, 24, 90, 0); line([336, vE-24], [336, 536]); arc(312, 536, 24, 0, -90); line([312, 512], [128, 512]); arc(128, 536, 24, 270, 180); line([104, 536], [104, vW-22]); arc(82, vW-22, 22, 0, 90, 8); P.push([78, vW]); return P; })();
const flat = P => P.flatMap(p => [p[0], p[1]]), cut = (P, m) => { let a = 0, i = 0; while (i+2 < P.length && a < m) { a += Math.hypot(P[i+1][0]-P[i][0], P[i+1][1]-P[i][1]); i++; } return P.slice(i); }, trim = (P, a, b) => cut(cut(P, a).reverse(), b).reverse();
// lanes for the traffic and the way for the blue line on the map; called once with the data of nav.json
export function extend(nav) { const E = nav.edges, near = (x, z, end) => { let b = -1, d = 9; E.forEach((e, i) => { const n = e.p.length, q = end ? [e.p[n-2], e.p[n-1]] : [e.p[0], e.p[1]], l = Math.hypot(q[0]-x, q[1]-z); if (l < d) { d = l; b = i; } }); return b; };
  const add = (P, sp, l) => { E.push({ p: flat(P), sp, l }); return E.length-1; }, up = [near(2333.5, 588, 1), near(2333.1, 591.4, 1)], dn = [near(2335.4, 609.1, 0), near(2335.8, 605.7, 0)]; if ([...up, ...dn].some(i => i < 0)) return console.warn('airport road: lanes not found'); const L = LOOP.map(p => air(...p)), back = [...ROAD].reverse();
  for (const l of [0, 1]) { const o = l ? -1.7 : 1.7, a = add(trim(side(ROAD, OFF+o), 4, 4), 14, l), b = add(trim(side(L, o), 4, 4), 8, l), c = add(trim(side(back, OFF+o), 4, 4), 14, l); nav.conn.push([up[l], a], [a, b], [b, c], [c, dn[l]]); }
  const V = nav.V, A = nav.A, nv = (x, z) => { let b = 0, d = 1e9; V.forEach((v, i) => { const q = Math.hypot(v[0]-x, v[2]-z); if (q < d) { d = q; b = i; } }); return b; }, s = nv(2334.1, 588.8), e = nv(2320, 606.7); let k = s; for (const P of [side(ROAD, OFF), L, side(back, OFF)]) for (let i = 1; i < P.length; i += 1) { V.push([P[i][0], 0, P[i][1]]); A.push(k, V.length-1, 1); k = V.length-1; } A.push(k, e, 1);
  nav.gates = nav.gates.filter(g => !(g[0] > 2338 && g[1] > 580 && g[1] < 616)); }
// nothing of the filler city on the airfield, on the way in for the planes, or on the road
const inP = (P, x, z) => { let c = false; for (let i = 0, j = P.length-1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0]-P[i][0])*(z-P[i][1])/(P[j][1]-P[i][1])+P[i][0]) c = !c; return c; };
export const keep = (x, z) => { const [u, v] = airL(x, z); if (u > -1330 && u < 2400 && v > -420 && v < 560 || u > -110 && u < 470 && v < 850 && v > 0 || u < -1200 && u > -2600 && Math.abs(v) < 110) return true; for (let i = 0; i < ROAD.length; i += 2) if (Math.hypot(ROAD[i][0]-x, ROAD[i][1]-z) < 34) return true; return false; }, field = (x, z) => inP(FENCE, ...airL(x, z));
// where somebody lands who picks the airport on the map: in front of the terminal, or on the lane there
export const FRONT = { car: [236, 510.4], foot: [236, 503.2] };
