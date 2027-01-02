import test from "node:test";
import assert from "node:assert/strict";
import { encodeMapFog, decodeMapFog, validateSaveObject, parseImportedSave } from "../js/save.js";

function makeValidSave(overrides = {}) {
  return {
    player: { x: 0, z: 4.5, yaw: 0, pitch: -0.05 },
    stats: { health: 100, energy: 95, hunger: 90, thirst: 88 },
    inventory: { coco: 2, wood: 3, leaf: 4, stone: 1 },
    day: 2,
    minutes: 600,
    flags: { campfireLit: true, shelterBuilt: false },
    chestInv: { wood: 5, rope: 1 },
    playerName: "Kenny",
    smokerItem: "fish",
    shelterPos: [-4.2, -5.6],
    campfirePos: [2.2, -3.5],
    canopyPos: [5.4, -13.5],
    cabinPos: [-15.5, -15.5],
    cairns: [[1.2, -2.5], [10.0, -12.0]],
    drops: [{ t: "torch", x: 1.5, z: 2.0 }],
    secrets: ["compass", "crate"],
    collected: ["c1", "w1"],
    journal: ["wake", "water"],
    cocos: [["p0", 1]],
    chops: [["p0", 2]],
    ...overrides
  };
}

test("encodeMapFog / decodeMapFog hacen round-trip exacto de 1728 celdas", () => {
  const src = new Uint8Array(1728);
  for (let i = 0; i < src.length; i += 7) src[i] = 1;
  src[0] = 1;
  src[1727] = 1;

  const encoded = encodeMapFog(src);
  assert.equal(typeof encoded, "string");
  assert.ok(encoded.length > 0 && encoded.length <= 400);

  const dst = new Uint8Array(1728);
  decodeMapFog(encoded, dst);
  assert.deepEqual(dst, src);
});

test("decodeMapFog ignora entradas corruptas sin lanzar error", () => {
  const dst = new Uint8Array(1728);
  decodeMapFog("no-es-base64!!!", dst);
  assert.equal(dst.reduce((a, b) => a + b, 0), 0);
  decodeMapFog("YWJj", dst);
  assert.equal(dst.reduce((a, b) => a + b, 0), 0);
});

test("validateSaveObject acepta un guardado completo válido", () => {
  const save = makeValidSave();
  assert.equal(validateSaveObject(save), save);
  assert.ok(parseImportedSave(JSON.stringify(save)));
});

test("validateSaveObject rechaza claves peligrosas incluso dentro de arrays", () => {
  const topProto = JSON.parse('{"__proto__":{"polluted":true}}');
  assert.equal(validateSaveObject(topProto), null);

  const nestedInArray = makeValidSave({
    drops: [JSON.parse('{"t":"torch","x":0,"z":0,"__proto__":{"x":1}}')]
  });
  assert.equal(validateSaveObject(nestedInArray), null);
});

test("validateSaveObject rechaza rangos inválidos en player, stats, inventory y chestInv", () => {
  assert.equal(validateSaveObject(makeValidSave({ player: { x: 999, z: 0, yaw: 0, pitch: 0 } })), null);
  assert.equal(validateSaveObject(makeValidSave({ stats: { health: 101, energy: 50, hunger: 50, thirst: 50 } })), null);
  assert.equal(validateSaveObject(makeValidSave({ inventory: { coco: -1, wood: 0, leaf: 0 } })), null);
  assert.equal(validateSaveObject(makeValidSave({ chestInv: { spear: 1 } })), null);
  assert.equal(validateSaveObject(makeValidSave({ day: 0 })), null);
  assert.equal(validateSaveObject(makeValidSave({ minutes: 1440 })), null);
});

test("validateSaveObject rechaza arrays opcionales corruptos o fuera de límite", () => {
  assert.equal(validateSaveObject(makeValidSave({ cairns: "mal" })), null);
  assert.equal(validateSaveObject(makeValidSave({ cairns: [[0, 0], [1, "x"]] })), null);
  assert.equal(validateSaveObject(makeValidSave({ cairns: Array.from({ length: 13 }, () => [0, 0]) })), null);

  assert.equal(validateSaveObject(makeValidSave({ drops: [{ t: "nuke", x: 0, z: 0 }] })), null);
  assert.equal(validateSaveObject(makeValidSave({ drops: [{ t: "spear", x: 500, z: 0 }] })), null);

  assert.equal(validateSaveObject(makeValidSave({ secrets: [123] })), null);
  assert.equal(validateSaveObject(makeValidSave({ collected: [null] })), null);
  assert.equal(validateSaveObject(makeValidSave({ journal: ["a".repeat(100)] })), null);

  assert.equal(validateSaveObject(makeValidSave({ cocos: [["p0", 150]] })), null);
  assert.equal(validateSaveObject(makeValidSave({ chops: [[42, 1]] })), null);

  assert.equal(validateSaveObject(makeValidSave({ shelterPos: [0] })), null);
  assert.equal(validateSaveObject(makeValidSave({ smokerItem: "dragon" })), null);
  assert.equal(validateSaveObject(makeValidSave({ playerName: "x".repeat(40) })), null);
});

test("parseImportedSave rechaza JSON inválido y archivos mayores a 16 KB", () => {
  assert.equal(parseImportedSave("{roto"), null);
  assert.equal(parseImportedSave(""), null);
  assert.equal(parseImportedSave(" ".repeat(16001)), null);
});
