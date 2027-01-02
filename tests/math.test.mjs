import test from "node:test";
import assert from "node:assert/strict";
import { clamp, lerp, normalize3, mat4Identity, mat4Multiply, getTerrainHeight, getStreamXAt } from "../js/math.js";
import { CONFIG } from "../js/config.js";

test("clamp y lerp acotan e interpolan correctamente", () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-3, 0, 10), 0);
  assert.equal(clamp(99, 0, 10), 10);
  assert.equal(lerp(10, 20, 0), 10);
  assert.equal(lerp(10, 20, 0.5), 15);
  assert.equal(lerp(10, 20, 1), 20);
});

test("normalize3 produce vector unitario y evita división por cero", () => {
  const v = new Float32Array(3);
  normalize3(v, 3, 4, 0);
  assert.ok(Math.abs(v[0] - 0.6) < 1e-6);
  assert.ok(Math.abs(v[1] - 0.8) < 1e-6);
  assert.equal(v[2], 0);

  normalize3(v, 0, 0, 0);
  assert.ok(Number.isFinite(v[0]) && Number.isFinite(v[1]) && Number.isFinite(v[2]));
});

test("mat4Multiply con matriz identidad preserva la matriz original", () => {
  const id = mat4Identity(new Float32Array(16));
  const m = new Float32Array([
    1, 2, 3, 4,
    5, 6, 7, 8,
    9, 10, 11, 12,
    13, 14, 15, 16
  ]);
  const out = new Float32Array(16);
  mat4Multiply(out, id, m);
  assert.deepEqual(out, m);
});

test("getTerrainHeight es determinista, finito y baja en el mar profundo", () => {
  const h1 = getTerrainHeight(0, 4.5);
  const h2 = getTerrainHeight(0, 4.5);
  assert.equal(h1, h2);
  assert.ok(Number.isFinite(h1) && h1 > 0);

  const sea = getTerrainHeight(0, 60);
  assert.ok(sea < -5.0 && sea >= -7.5);

  const peak = getTerrainHeight(0, -64);
  assert.ok(peak > 10.0);
});

test("getStreamXAt oscila suavemente alrededor de streamCenterX", () => {
  for (let z = -30; z <= 10; z += 5) {
    const sx = getStreamXAt(z);
    assert.ok(Math.abs(sx - CONFIG.streamCenterX) <= 1.11);
  }
});
