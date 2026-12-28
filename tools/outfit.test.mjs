import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Mesh, MeshStandardMaterial, Texture } from 'three';

globalThis.location = { search: '?touch' };
const { outfit, CAST } = await import('../src/raipur/cast.js');

test('a missing hair map and unavailable 2D canvas leave the outfit usable', t => {
  const hair = new MeshStandardMaterial({ alphaTest: .4, map: null });
  const image = { width: 1, height: 1 };
  const body = new MeshStandardMaterial({ map: new Texture(image), roughness: .82 });
  const head = new MeshStandardMaterial({ map: new Texture(image), roughness: .62 });
  const obj = new Mesh(undefined, [hair, body, head, body]);
  globalThis.document = { createElement: () => ({ getContext: () => null }) };
  const warn = t.mock.method(console, 'warn', () => {});
  outfit({ obj }, CAST[0]);
  assert.equal(warn.mock.callCount(), 1);
  assert.equal(obj.material[0], hair);
  assert.equal(obj.material[1], obj.material[3]);
  assert.notEqual(obj.material[1].map.source, body.map.source);
  assert.equal(obj.material[1].map.image, image);
  assert.equal(obj.material[2].map.image, image);
});
