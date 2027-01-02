import { CONFIG, CHEST_ALLOWED_ITEMS } from "./config.js";

const CHEST_ALLOWED_SET = new Set(CHEST_ALLOWED_ITEMS);

function numOk(v, min, max) {
  return typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
}

export function encodeMapFog(fog) {
  if (!fog || fog.length !== 1728) return "";
  let bin = "";
  for (let i = 0; i < fog.length; i += 8) {
    let byte = 0;
    for (let b = 0; b < 8; b++) {
      if (fog[i + b]) byte |= (1 << b);
    }
    bin += String.fromCharCode(byte);
  }
  try {
    return btoa(bin);
  } catch (_) {
    return "";
  }
}

export function decodeMapFog(encoded, target) {
  if (!target || target.length !== 1728 || typeof encoded !== "string" || !encoded || encoded.length > 400) return;
  try {
    const bin = atob(encoded);
    if (bin.length !== 216) return;
    for (let i = 0; i < 216; i++) {
      const byte = bin.charCodeAt(i);
      for (let b = 0; b < 8; b++) {
        target[i * 8 + b] = (byte >> b) & 1;
      }
    }
  } catch (_) {
    // Niebla corrupta: se ignora sin romper la carga
  }
}

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function hasForbiddenKey(obj, depth = 0) {
  if (depth > 5 || !obj || typeof obj !== "object") return false;
  if (Array.isArray(obj)) {
    for (const item of obj) {
      if (item && typeof item === "object" && hasForbiddenKey(item, depth + 1)) return true;
    }
    return false;
  }
  for (const key of Object.keys(obj)) {
    if (FORBIDDEN_KEYS.has(key)) return true;
    const val = obj[key];
    if (val && typeof val === "object") {
      if (hasForbiddenKey(val, depth + 1)) return true;
    }
  }
  return false;
}

const DROP_TYPES = new Set(["torch", "spear", "fishingRod"]);
const SMOKER_ITEMS = new Set(["", "fish", "meat"]);

function isPosPair(v) {
  return Array.isArray(v) && v.length === 2 && numOk(v[0], -340, 340) && numOk(v[1], -320, 110);
}

function isStringArray(v, maxLen, maxItemLen = 64) {
  if (!Array.isArray(v) || v.length > maxLen) return false;
  for (const item of v) {
    if (typeof item !== "string" || item.length > maxItemLen) return false;
  }
  return true;
}

function isPalmPairs(v, maxLen) {
  if (!Array.isArray(v) || v.length > maxLen) return false;
  for (const pair of v) {
    if (!Array.isArray(pair) || pair.length !== 2) return false;
    if (typeof pair[0] !== "string" || pair[0].length > 32) return false;
    if (!numOk(pair[1], 0, 99)) return false;
  }
  return true;
}

export function validateSaveObject(d) {
  if (!d || typeof d !== "object" || Array.isArray(d)) return null;
  if (hasForbiddenKey(d)) return null;
  if (!d.player || !numOk(d.player.x, -340, 340) || !numOk(d.player.z, -320, 110)) return null;
  if (!numOk(d.player.yaw, -1000, 1000) || !numOk(d.player.pitch, -1.2, 1.2)) return null;
  if (!d.stats || !numOk(d.stats.health, 0, 100) || !numOk(d.stats.energy, 0, 100)) return null;
  if (!numOk(d.stats.hunger, 0, 100) || !numOk(d.stats.thirst, 0, 100)) return null;
  if (!d.inventory || typeof d.inventory !== "object" || Array.isArray(d.inventory)) return null;
  if (!numOk(d.inventory.coco, 0, 99) || !numOk(d.inventory.wood, 0, 99) || !numOk(d.inventory.leaf, 0, 99)) return null;
  for (const val of Object.values(d.inventory)) {
    if (val !== undefined && !numOk(val, 0, 99)) return null;
  }
  if (d.flags !== undefined && (!d.flags || typeof d.flags !== "object" || Array.isArray(d.flags))) return null;
  if (d.chestInv !== undefined) {
    if (!d.chestInv || typeof d.chestInv !== "object" || Array.isArray(d.chestInv)) return null;
    for (const [key, val] of Object.entries(d.chestInv)) {
      if (!CHEST_ALLOWED_SET.has(key) || !numOk(val, 0, 99)) return null;
    }
  }
  if (d.playerName !== undefined && (typeof d.playerName !== "string" || d.playerName.length > 32)) return null;
  if (d.mapFog !== undefined && (typeof d.mapFog !== "string" || d.mapFog.length > 400)) return null;
  if (d.smokerItem !== undefined && (typeof d.smokerItem !== "string" || !SMOKER_ITEMS.has(d.smokerItem))) return null;
  for (const posKey of ["shelterPos", "campfirePos", "canopyPos", "cabinPos"]) {
    if (d[posKey] !== undefined && !isPosPair(d[posKey])) return null;
  }
  if (d.cairns !== undefined) {
    if (!Array.isArray(d.cairns) || d.cairns.length > 12) return null;
    for (const pair of d.cairns) {
      if (!isPosPair(pair)) return null;
    }
  }
  if (d.drops !== undefined) {
    if (!Array.isArray(d.drops) || d.drops.length > 12) return null;
    for (const dr of d.drops) {
      if (!dr || typeof dr !== "object" || Array.isArray(dr)) return null;
      if (!DROP_TYPES.has(dr.t) || !numOk(dr.x, -340, 340) || !numOk(dr.z, -320, 110)) return null;
    }
  }
  if (d.secrets !== undefined && !isStringArray(d.secrets, 64)) return null;
  if (d.collected !== undefined && !isStringArray(d.collected, 512)) return null;
  if (d.journal !== undefined && !isStringArray(d.journal, 64)) return null;
  if (d.cocos !== undefined && !isPalmPairs(d.cocos, 256)) return null;
  if (d.chops !== undefined && !isPalmPairs(d.chops, 256)) return null;
  if (!numOk(d.day, 1, 9999) || !numOk(d.minutes, 0, 1439.99)) return null;
  return d;
}

export function readValidatedSave() {
  try {
    const raw = localStorage.getItem(CONFIG.storageKey);
    if (!raw || raw.length > 16000) return null;
    return validateSaveObject(JSON.parse(raw));
  } catch (_) {
    return null;
  }
}

export function parseImportedSave(jsonText) {
  if (typeof jsonText !== "string" || !jsonText || jsonText.length > 16000) return null;
  try {
    return validateSaveObject(JSON.parse(jsonText));
  } catch (_) {
    return null;
  }
}

export function buildSavePayload(game) {
  const cocos = [];
  const chops = [];
  for (const pm of game.palmTrees) {
    if (typeof pm.cocosLeft === "number" && pm.cocosLeft !== pm.initCocos) cocos.push([pm.id, Math.max(0, Math.floor(pm.cocosLeft))]);
    if (typeof pm.chopLeft === "number" && pm.chopLeft < 3) chops.push([pm.id, Math.max(0, Math.floor(pm.chopLeft))]);
  }
  return {
    player: {
      x: Number(game.player.x.toFixed(2)),
      z: Number(game.player.z.toFixed(2)),
      yaw: Number(game.player.yaw.toFixed(3)),
      pitch: Number(game.player.pitch.toFixed(3))
    },
    stats: {
      health: Number(game.stats.health.toFixed(1)),
      energy: Number(game.stats.energy.toFixed(1)),
      hunger: Number(game.stats.hunger.toFixed(1)),
      thirst: Number(game.stats.thirst.toFixed(1))
    },
    inventory: { ...game.inventory },
    day: game.day,
    playerName: game.playerName,
    minutes: Number(game.minutes.toFixed(1)),
    flags: { ...game.flags },
    campfireFuel: Number(game.campfireFuel.toFixed(1)),
    campfireStage: game.campfireStage,
    shelterStage: game.shelterStage,
    cabinBuilt: game.cabinBuilt,
    cabinStage: game.cabinStage || 0,
    cabinWinStage: Math.max(0, Math.floor(game.cabinWinStage || 0)),
    cabinStoveStage: Math.max(0, Math.floor(game.cabinStoveStage || 0)),
    cabinStoveFuel: Number((game.cabinStoveFuel ?? 0).toFixed(1)),
    waterFilterBuilt: game.waterFilterBuilt,
    waterFilterStage: game.waterFilterStage || 0,
    waterFilterTimer: Number((game.waterFilterTimer || 0).toFixed(1)),
    solarStillStage: Math.max(0, Math.floor(game.solarStillStage || 0)),
    solarStillTimer: Number((game.solarStillTimer || 0).toFixed(1)),
    rainCatcherStage: Math.max(0, Math.floor(game.rainCatcherStage || 0)),
    rainCatcherFill: Number((game.rainCatcherFill || 0).toFixed(1)),
    fishTrapStage: Math.max(0, Math.floor(game.fishTrapStage || 0)),
    fishTrapTimer: Number((game.fishTrapTimer || 0).toFixed(1)),
    chestStage: Math.max(0, Math.floor(game.chestStage || 0)),
    chestInv: game.chestInv ? { ...game.chestInv } : {},
    smokerTimer: Number((game.smokerTimer || 0).toFixed(1)),
    smokerItem: game.smokerItem || "",
    rodDur: Math.max(0, Math.floor(game.rodDur ?? 10)),
    spearDur: Math.max(0, Math.floor(game.spearDur ?? 14)),
    axeDur: Math.max(0, Math.floor(game.axeDur ?? 18)),
    canopyBuilt: Boolean(game.canopyBuilt),
    canopyStage: game.canopyStage || 0,
    shelterPos: game.shelterPos ? [Number(game.shelterPos[0].toFixed(2)), Number(game.shelterPos[1].toFixed(2))] : undefined,
    campfirePos: game.campfirePos ? [Number(game.campfirePos[0].toFixed(2)), Number(game.campfirePos[1].toFixed(2))] : undefined,
    canopyPos: game.canopyPos ? [Number(game.canopyPos[0].toFixed(2)), Number(game.canopyPos[1].toFixed(2))] : undefined,
    cabinPos: game.cabinPos ? [Number(game.cabinPos[0].toFixed(2)), Number(game.cabinPos[1].toFixed(2))] : undefined,
    torchLit: game.torchLit,
    torchFuel: Number((game.torchFuel ?? 100).toFixed(1)),
    burnTimer: Number(game.burnTimer.toFixed(1)),
    woundTimer: Number(game.woundTimer.toFixed(1)),
    coldTimer: Number(game.coldTimer.toFixed(1)),
    stomachSickTimer: Number(game.stomachSickTimer.toFixed(1)),
    wetness: Number(game.wetness.toFixed(1)),
    warmth: Number(game.warmth.toFixed(1)),
    morale: Number((game.morale ?? 100).toFixed(1)),
    smokerBuilt: Boolean(game.smokerBuilt),
    windbreakBuilt: Boolean(game.windbreakBuilt),
    canteenCharges: Math.max(0, Math.floor(game.canteenCharges || 0)),
    gardenStage: Math.max(0, Math.floor(game.gardenStage || 0)),
    gardenPlanted: Boolean(game.gardenPlanted),
    gardenWatered: Boolean(game.gardenWatered),
    gardenTimer: Number((game.gardenTimer || 0).toFixed(1)),
    dailyCocosEaten: Math.max(0, Math.floor(game.dailyCocosEaten || 0)),
    cairns: Array.isArray(game.cairns)
      ? game.cairns.slice(0, 12).map((c) => [Number(c.x.toFixed(1)), Number(c.z.toFixed(1))])
      : [],
    secrets: game.secrets.filter((s) => s.found).map((s) => s.id),
    collected: game.pickups.filter((p) => p.collected && !p.id.startsWith("drop_")).map((p) => p.id),
    drops: game.pickups
      .filter((p) => !p.collected && p.id.startsWith("drop_"))
      .slice(0, 12)
      .map((p) => ({ t: p.type, x: Number(p.x.toFixed(2)), z: Number(p.z.toFixed(2)) })),
    journal: Array.from(game.unlockedJournal),
    mapFog: encodeMapFog(game.mapFog),
    cocos,
    chops
  };
}

export function writeSave(payload) {
  try {
    localStorage.setItem(CONFIG.storageKey, JSON.stringify(payload));
  } catch (_) {
    // Sin espacio o modo privado
  }
}

export function removeSave() {
  try {
    localStorage.removeItem(CONFIG.storageKey);
  } catch (_) {
    // ignore
  }
}
