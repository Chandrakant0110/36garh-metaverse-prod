// Raipur: the game's fleet plus auto-rickshaws (traffic and parked; they can be driven, but are not sold in the garage)
import * as THREE from 'three'; import { MeshoptSimplifier as MS } from 'meshoptimizer/simplifier';
import { Fleet as Base, NAMES as ALL } from '../fleet.js?base'; export { PAINTS, Ent } from '../fleet.js?base'; import { SPEC } from '../car.js'; import { autoBody, autoWheel, autoGlass } from './vehicles.js'; import { busBody, busWheel, busGlass, BUSES, BUSMETA } from './busmodel.js';
export const NAMES = [...ALL];
export const AUTOS = { autoY: [[.60,.36,.012], [.013,.013,.014]], autoG: [[.012,.13,.045], [.50,.34,.02]], autoB: [[.62,.63,.62], [.02,.07,.28]] };
for (const n in AUTOS) SPEC[n] = { m: 760, kw: 25, top: 78, f: 0, mu: .98, hz: 1.7, tr: .12, name: 'Auto Rickshaw', cls: 'Auto', snd: .78, cg: .34, df: 0, price: 0 };
for (const n in BUSES) SPEC[n] = { m: 9500, kw: 180, top: 95, f: 0, mu: .92, hz: 1.35, tr: .16, name: BUSES[n].b.old ? 'Shivnath Bus' : n === 'busA' ? 'Mahanadi Express' : 'Bastar Queen', cls: 'Bus', snd: .5, cg: .95, df: 0, price: 0 };
const MADE = n => AUTOS[n] || BUSES[n];
const I = new THREE.Matrix4(), w = (x, z) => ({ p: [x, .21, z], r: .21, w: .11 });
export class Fleet extends Base {
  async init(step, first) { await super.init(step, first); const wh = autoWheel(), gl = autoGlass();
    for (const n in AUTOS) { const b = autoBody(AUTOS[n][1]), o = { body: [b, I], glass: [gl, I], wheel: [wh, I] }; this.lod[n] = this.mkLod(n, o); this.lod2[n] = this.mkLod(n, { body: [this.far(b, 1300, .03), I], glass: [gl, I], wheel: [this.far(wh, 110, .1), I] });
      this.meta[n] = { name: n, box: [-.70, 0, -1.44, .70, 1.78, 1.24], color: AUTOS[n][0], wheels: { fl: w(.40, .95), fr: w(-.40, .95), rl: w(.54, -.95), rr: w(-.54, -.95) }, vis: { fl: w(0, .95), fr: w(0, .95), rl: w(.54, -.95), rr: w(-.54, -.95) } }; ALL.push(n); }
    const bw = busWheel(); for (const n in BUSES) { const B = BUSES[n], b = busBody(B.b), g = busGlass(B.b.old), o = { body: [b, I], glass: [g, I], wheel: [bw, I] }; this.lod[n] = this.mkLod(n, o); this.lod2[n] = this.mkLod(n, { body: [this.far(b, 2600, .03), I], glass: [g, I], wheel: [this.far(bw, 130, .1), I] }); this.meta[n] = { name: n, ...BUSMETA, color: B.color, vis: BUSMETA.wheels }; ALL.push(n); } }
  async load(n) { return MADE(n) ? null : super.load(n); }
  // three wheels to look at, four for the physics
  put(e) { const m = this.meta[e.name], q = m.wheels; if (m.vis) m.wheels = m.vis; super.put(e); m.wheels = q; }
  async hero(n, color) { if (!MADE(n)) return super.hero(n, color); const G = this.G, L = this.lod[n].geo, root = new THREE.Group(), uL = { value: new THREE.Vector4() }, uP = { value: new THREE.Color(...color) }, mb = this.attrMat(uL, uP, false), mg = this.glassMat(0, 0), h = { name: n, root, uL, uP, wheels: [], parts: {}, mats: [mb, mg], mir: [null, null, null], mbox: [], meta: this.meta[n] };
    const add = (g, m, p, cast) => { const q = new THREE.Mesh(g, m); q.castShadow = cast; q.receiveShadow = cast; q.frustumCulled = false; q.renderOrder = m === mg ? 3 : -9; p.add(q); return q; }; h.body = add(L.body[0], mb, root, true); add(L.glass[0], mg, root, false);
    for (const k of ['fl', 'fr', 'rl', 'rr']) { const g = new THREE.Group(); g.position.set(...this.meta[n].vis[k].p); if (k !== 'fr' || BUSES[n]) add(L.wheel[0], mb, g, true); root.add(g); h.wheels.push(g); } h.base = h.wheels.map(q => q.position.clone()); h.wq = h.wheels.map(q => q.quaternion.clone()); h.sw = h.wheels.map(() => new THREE.Group()); this.heroes.add(h); G.scene.add(root); return h; }
}
