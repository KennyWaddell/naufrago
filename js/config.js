// 1. CONFIGURACIÓN CENTRALIZADA
// ============================================================================
export const CONFIG = {
  version: "v0.9.0-beta",
  cacheName: "naufrago-mvp-v0.9.0-beta.27",
  prologueEnabled: false,
  storageKey: (() => {
    try { return new URLSearchParams(window.location.search).get("debug") === "1" ? "naufrago_mvp_debug_v1" : "naufrago_mvp_save_v1"; }
    catch (_) { return "naufrago_mvp_save_v1"; }
  })(),
  fixedDt: 1 / 30,
  maxFrameDt: 0.1,
  maxDpr: 1.5,
  qualityOrder: ["ultraLow", "low", "normal", "high", "ultra"],
  quality: {
    ultraLow: { scale: 0.48, dpr: 1.0, fogFar: 74, starSize: 1.5, detail: 0.0, ultraFX: 0.0, shadows: 0.0, skyFX: 0.0, label: "Ultra bajo" },
    low: { scale: 0.65, dpr: 1.2, fogFar: 90, starSize: 2.0, detail: 0.0, ultraFX: 0.0, shadows: 0.0, skyFX: 0.4, label: "Bajo" },
    normal: { scale: 0.88, dpr: 1.5, fogFar: 112, starSize: 2.5, detail: 0.25, ultraFX: 0.0, shadows: 0.55, skyFX: 0.75, label: "Normal" },
    high: { scale: 1.0, dpr: 1.5, fogFar: 132, starSize: 3.0, detail: 0.58, ultraFX: 0.55, shadows: 0.8, skyFX: 1.0, label: "Alto" },
    ultra: { scale: 1.0, dpr: 2.0, fogFar: 158, starSize: 3.5, detail: 1.0, ultraFX: 1.0, shadows: 1.0, skyFX: 1.0, label: "Ultra alto" }
  },
  fovRad: (62 * Math.PI) / 180,
  zoomFovRad: (36 * Math.PI) / 180,
  near: 0.25,
  far: 240,
  fogNear: 28,
  fogFar: 112,
  eyeHeight: 1.62,
  crouchEyeHeight: 0.96,
  moveSpeed: 5.2,
  sprintMult: 1.55,
  crouchMult: 0.52,
  fireHoldDuration: 1.5,
  palmHoldDuration: 1.3,
  fireFuelDecayPerSec: 0.55,
  fireWoodRefill: 55,
  playerRadius: 0.45,
  interactRange: 3.6,
  interactDotMin: 0.72,
  minutesPerRealSec: 0.8, // ~30 min reales por día completo
  torchBurnRate: 0.42, // ~4 min reales por antorcha encendida
  startDay: 1,
  startMinutes: 8 * 60 + 30, // 08:30
  vitalsDecay: {
    thirst: 0.22, // ~7.5 min reales de 100 a 0
    hunger: 0.15, // ~11 min reales
    energy: 0.12, // ~13.8 min reales
    healthFromZero: 0.17 // ~5 HP cada 30 s (~10 min de 100 a 0)
  },
  cocoRestore: {
    thirst: 28,
    hunger: 20,
    energy: 10
  },
  streamRestore: {
    thirst: 42
  },
  costs: {
    campfire: { wood: 2, leaf: 1 },
    shelter: { wood: 3, leaf: 3 },
    torch: { wood: 1, leaf: 1 },
    cabin: { wood: 20, leaf: 16 },
    spear: { wood: 2, leaf: 1 },
    map: { leaf: 1 },
    rope: { fiber: 2 },
    axe: { wood: 2, stone: 2, rope: 1 },
    waterFilter: { wood: 2, stone: 2, charcoal: 1 },
    bandage: { fiber: 2, aloe: 1 },
    fishingRod: { wood: 1, rope: 1, leaf: 1 }
  },
  campfirePos: [2.2, -3.5],
  smokerPos: [4.4, -3.5],
  gardenPos: [20.4, -14.2],
  shelterPos: [-4.2, -5.6],
  cabinPos: [-15.5, -15.5],
  waterFilterPos: [17.2, -7.8],
  solarStillPos: [10.2, 1.2],
  rainCatcherPos: [-8.2, -10.4],
  fishTrapPos: [-9.0, 8.8],
  cavePos: [-26.0, -56.0],
  canopyPos: [5.4, -13.5],
  survivorCampPos: [-175.0, -165.0],
  tribeTotemPos: [195.0, -210.0],
  wreckPos: [-64.0, 134.0],
  wreckCratePos: [8.4, 29.0],
  batteryPos: [8.0, 50.0],
  antennaPos: [-1.6, -64.2],
  fusePos: [-118.0, 6.0],
  coilPos: [-26.0, -57.2],
  micPos: [138.0, -38.0],
  streamCenterX: 13.5,
  particlePoolSize: 48,
  saveDebounceMs: 2500,
  bounds: {
    minX: -320,
    maxX: 320,
    minZ: -300,
    maxZ: 102
  }
};

export const STATES = {
  BOOT: "BOOT",
  PROLOGUE: "PROLOGUE",
  SHIP_PROLOGUE: "SHIP_PROLOGUE",
  PLAYING: "PLAYING",
  PAUSED: "PAUSED",
  INVENTORY: "INVENTORY",
  GUIDE: "GUIDE",
  MAP: "MAP",
  JOURNAL: "JOURNAL",
  CHEST: "CHEST",
  GAMEOVER: "GAMEOVER"
};

export const CHEST_ALLOWED_ITEMS = Object.freeze([
  "wood", "leaf", "stone", "charcoal", "fiber", "rope",
  "coco", "aloe", "bandage", "smokedFish", "smokedMeat",
  "saltedFish", "seaSalt", "boiledWater", "wildBerry"
]);

export const ITEM_META = {
  coco: { id: "coco", name: "Coco", usable: true },
  cocoBowl: { id: "cocoBowl", name: "Coco hueco", usable: true },
  wood: { id: "wood", name: "Madera", usable: false },
  leaf: { id: "leaf", name: "Hoja", usable: false },
  torch: { id: "torch", name: "Antorcha", usable: true },
  aloe: { id: "aloe", name: "Aloe", usable: true },
  fish: { id: "fish", name: "Pez", usable: true },
  spear: { id: "spear", name: "Lanza", usable: true },
  map: { id: "map", name: "Mapa", usable: true },
  stone: { id: "stone", name: "Piedra", usable: false },
  charcoal: { id: "charcoal", name: "Carbón", usable: false },
  cookedFish: { id: "cookedFish", name: "Pez asado", usable: true },
  fiber: { id: "fiber", name: "Fibra", usable: false },
  rope: { id: "rope", name: "Cuerda", usable: false },
  axe: { id: "axe", name: "Hacha", usable: true },
  bandage: { id: "bandage", name: "Venda", usable: true },
  fishingRod: { id: "fishingRod", name: "Caña", usable: true },
  crab: { id: "crab", name: "Cangrejo", usable: true },
  cookedCrab: { id: "cookedCrab", name: "Cangrejo asado", usable: true },
  meat: { id: "meat", name: "Carne cruda", usable: true },
  cookedMeat: { id: "cookedMeat", name: "Carne asada", usable: true },
  rawWater: { id: "rawWater", name: "Agua cruda", usable: true },
  boiledWater: { id: "boiledWater", name: "Agua hervida", usable: true },
  smokedFish: { id: "smokedFish", name: "Pez ahumado", usable: true },
  smokedMeat: { id: "smokedMeat", name: "Carne ahumada", usable: true },
  wildBerry: { id: "wildBerry", name: "Baya silvestre", usable: true },
  toxicBerry: { id: "toxicBerry", name: "Baya oscura", usable: true },
  palmHat: { id: "palmHat", name: "Sombrero de palma", usable: false },
  canteen: { id: "canteen", name: "Cantimplora", usable: true },
  seaWater: { id: "seaWater", name: "Agua de mar", usable: true },
  seaSalt: { id: "seaSalt", name: "Sal marina", usable: true },
  saltedFish: { id: "saltedFish", name: "Pez salado", usable: true },
  raft: { id: "raft", name: "Balsa improvisada", usable: false }
};

export function createItemIconSvg(id) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 32 32");
  svg.setAttribute("class", "inv-icon");
  const add = (tag, attrs) => {
    const el = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    svg.appendChild(el);
  };
  if (id === "coco") {
    add("circle", { cx: 16, cy: 17, r: 9, fill: "#7a4e2b", stroke: "#4f3119", "stroke-width": 2 });
    add("circle", { cx: 13, cy: 13, r: 1.5, fill: "#331e0e" });
    add("circle", { cx: 18, cy: 13, r: 1.5, fill: "#331e0e" });
  } else if (id === "cocoBowl") {
    add("path", { d: "M6 16 A10 10 0 0 0 26 16 Z", fill: "#6e4423", stroke: "#422712", "stroke-width": 1.6 });
    add("ellipse", { cx: 16, cy: 16, rx: 10, ry: 3.4, fill: "#efe8d8", stroke: "#6e4423", "stroke-width": 1.6 });
    add("ellipse", { cx: 16, cy: 16, rx: 7, ry: 2.1, fill: "#c9baa0" });
  } else if (id === "wood") {
    add("rect", { x: 4, y: 12, width: 24, height: 8, rx: 3, fill: "#7d5130", stroke: "#4a2f1a", "stroke-width": 1.5 });
    add("ellipse", { cx: 27, cy: 16, rx: 2.5, ry: 4, fill: "#b08256" });
  } else if (id === "leaf") {
    add("path", { d: "M6 25 C8 11, 20 6, 26 7 C25 18, 17 24, 6 25 Z", fill: "#469452", stroke: "#285c30", "stroke-width": 1.5 });
    add("line", { x1: 7, y1: 24, x2: 24, y2: 9, stroke: "#8ad48f", "stroke-width": 1.5 });
  } else if (id === "torch") {
    add("rect", { x: 14, y: 13, width: 4, height: 15, rx: 1.5, fill: "#784c2a" });
    add("path", { d: "M16 4 C20 9, 21 13, 16 16 C11 13, 12 9, 16 4 Z", fill: "#ff9b26" });
    add("path", { d: "M16 8 C18 11, 18 13, 16 14.5 C14 13, 14 11, 16 8 Z", fill: "#ffe275" });
  } else if (id === "aloe") {
    add("path", { d: "M16 26 L12 8 L16 18 L20 7 L18 26 Z", fill: "#38a37f" });
    add("path", { d: "M16 26 L6 16 L14 22 Z", fill: "#2c8266" });
    add("path", { d: "M16 26 L26 16 L18 22 Z", fill: "#2c8266" });
  } else if (id === "fish") {
    add("ellipse", { cx: 14, cy: 16, rx: 9, ry: 5.5, fill: "#5ec4d4", stroke: "#286e7a", "stroke-width": 1.5 });
    add("polygon", { points: "22,16 29,11 29,21", fill: "#46a3b5" });
    add("circle", { cx: 9.5, cy: 15, r: 1.3, fill: "#102830" });
  } else if (id === "spear") {
    add("line", { x1: 6, y1: 26, x2: 24, y2: 8, stroke: "#8a5a32", "stroke-width": 3, "stroke-linecap": "round" });
    add("polygon", { points: "22,6 28,4 26,10", fill: "#cfd8dc" });
  } else if (id === "map") {
    add("rect", { x: 5, y: 7, width: 22, height: 18, rx: 2, fill: "#e6d2a2", stroke: "#7a5b32", "stroke-width": 1.5 });
    add("path", { d: "M9 19 C13 13, 18 17, 23 11", fill: "none", stroke: "#2c7a8c", "stroke-width": 2 });
    add("circle", { cx: 19, cy: 14, r: 2, fill: "#c93b2b" });
  } else if (id === "stone") {
    add("polygon", { points: "7,21 11,10 21,9 26,18 20,25 10,25", fill: "#8c9296", stroke: "#4c5154", "stroke-width": 1.5 });
  } else if (id === "charcoal") {
    add("polygon", { points: "8,22 12,9 22,11 25,20 17,25", fill: "#2e3133", stroke: "#141618", "stroke-width": 1.5 });
  } else if (id === "cookedFish") {
    add("ellipse", { cx: 14, cy: 16, rx: 9, ry: 5.5, fill: "#c97a3a", stroke: "#6b3812", "stroke-width": 1.5 });
    add("polygon", { points: "22,16 29,11 29,21", fill: "#a85c24" });
    add("circle", { cx: 9.5, cy: 15, r: 1.3, fill: "#2e1706" });
  } else if (id === "fiber") {
    add("path", { d: "M10 26 C12 18, 8 11, 12 6", fill: "none", stroke: "#b8a65a", "stroke-width": 2.2 });
    add("path", { d: "M16 26 C15 17, 17 10, 16 5", fill: "none", stroke: "#cfbc6c", "stroke-width": 2.2 });
    add("path", { d: "M22 26 C20 18, 24 12, 20 6", fill: "none", stroke: "#a8954c", "stroke-width": 2.2 });
  } else if (id === "rope") {
    add("circle", { cx: 16, cy: 16, r: 9, fill: "none", stroke: "#c49f5e", "stroke-width": 4 });
    add("circle", { cx: 16, cy: 16, r: 4, fill: "none", stroke: "#8f6f3b", "stroke-width": 2 });
  } else if (id === "axe") {
    add("line", { x1: 8, y1: 26, x2: 22, y2: 10, stroke: "#8a5a32", "stroke-width": 3, "stroke-linecap": "round" });
    add("polygon", { points: "17,7 26,6 25,14 19,15", fill: "#9aa3a8", stroke: "#4c5458", "stroke-width": 1.2 });
  } else if (id === "bandage") {
    add("rect", { x: 6, y: 10, width: 20, height: 12, rx: 4, fill: "#ece8df", stroke: "#b8b1a3", "stroke-width": 1.5 });
    add("rect", { x: 14.2, y: 12.2, width: 3.6, height: 7.6, rx: 0.8, fill: "#c93b2b" });
    add("rect", { x: 12.2, y: 14.2, width: 7.6, height: 3.6, rx: 0.8, fill: "#c93b2b" });
  } else if (id === "fishingRod") {
    add("line", { x1: 5, y1: 27, x2: 24, y2: 6, stroke: "#8f6239", "stroke-width": 2.6, "stroke-linecap": "round" });
    add("line", { x1: 24, y1: 6, x2: 26, y2: 21, stroke: "#d9ecf2", "stroke-width": 1.1 });
    add("path", { d: "M26 21 C26 24, 23 24.5, 23 22.5", fill: "none", stroke: "#e2e8ea", "stroke-width": 1.4 });
    add("circle", { cx: 11, cy: 20.5, r: 2.3, fill: "#606a70", stroke: "#2d3336", "stroke-width": 1 });
  } else if (id === "crab" || id === "cookedCrab") {
    const col = id === "cookedCrab" ? "#e05a2b" : "#b8442a";
    add("ellipse", { cx: 16, cy: 18, rx: 7.5, ry: 5, fill: col, stroke: "#5c1f12", "stroke-width": 1.5 });
    add("path", { d: "M10 15 C6 11, 7 8, 10 9", fill: "none", stroke: col, "stroke-width": 2.6, "stroke-linecap": "round" });
    add("path", { d: "M22 15 C26 11, 25 8, 22 9", fill: "none", stroke: col, "stroke-width": 2.6, "stroke-linecap": "round" });
    add("circle", { cx: 13.5, cy: 15.5, r: 1.1, fill: "#1a0a06" });
    add("circle", { cx: 18.5, cy: 15.5, r: 1.1, fill: "#1a0a06" });
  } else if (id === "meat" || id === "cookedMeat") {
    const fill = id === "cookedMeat" ? "#8c4a27" : "#c74e4e";
    const stroke = id === "cookedMeat" ? "#47210f" : "#6e2222";
    add("ellipse", { cx: 15.5, cy: 16, rx: 8.5, ry: 6, fill, stroke, "stroke-width": 1.6 });
    add("circle", { cx: 20, cy: 14.5, r: 2.3, fill: "#ece6d8", stroke: "#9c9484", "stroke-width": 1 });
  } else if (id === "rawWater" || id === "boiledWater") {
    const col = id === "boiledWater" ? "#56d4f0" : "#5c9e99";
    add("path", { d: "M16 5 C16 5, 8 15, 8 20 A8 8 0 0 0 24 20 C24 15, 16 5, 16 5 Z", fill: col, stroke: "#1c4a57", "stroke-width": 1.6 });
    if (id === "boiledWater") {
      add("path", { d: "M13 21 Q16 17 19 21", fill: "none", stroke: "#d9fbff", "stroke-width": 1.6 });
    }
  } else if (id === "smokedFish") {
    add("ellipse", { cx: 14, cy: 16, rx: 9, ry: 5.5, fill: "#9e6231", stroke: "#4a2a12", "stroke-width": 1.5 });
    add("polygon", { points: "22,16 29,11 29,21", fill: "#7a471f" });
    add("line", { x1: 10, y1: 14, x2: 18, y2: 18, stroke: "#d6a46f", "stroke-width": 1.2 });
  } else if (id === "smokedMeat") {
    add("ellipse", { cx: 15.5, cy: 16, rx: 8.5, ry: 6, fill: "#69351c", stroke: "#36180a", "stroke-width": 1.6 });
    add("circle", { cx: 20, cy: 14.5, r: 2.3, fill: "#d9cfc0", stroke: "#8a7e6e", "stroke-width": 1 });
  } else if (id === "wildBerry") {
    add("circle", { cx: 12, cy: 18, r: 4.2, fill: "#e65b45", stroke: "#802819", "stroke-width": 1.2 });
    add("circle", { cx: 19, cy: 19, r: 4.0, fill: "#f28c38", stroke: "#854312", "stroke-width": 1.2 });
    add("circle", { cx: 15.5, cy: 13, r: 3.8, fill: "#d94336", stroke: "#6e1b14", "stroke-width": 1.2 });
    add("path", { d: "M15 9 L19 7", stroke: "#468f48", "stroke-width": 2 });
  } else if (id === "toxicBerry") {
    add("circle", { cx: 12, cy: 18, r: 4.2, fill: "#5a246e", stroke: "#2b0d36", "stroke-width": 1.2 });
    add("circle", { cx: 19, cy: 19, r: 4.0, fill: "#7a2c70", stroke: "#330f2e", "stroke-width": 1.2 });
    add("circle", { cx: 15.5, cy: 13, r: 3.8, fill: "#401852", stroke: "#1f0929", "stroke-width": 1.2 });
    add("circle", { cx: 15.5, cy: 13, r: 1.0, fill: "#d47eff" });
  } else if (id === "palmHat") {
    add("ellipse", { cx: 16, cy: 20, rx: 12, ry: 4.5, fill: "#c2a15b", stroke: "#6b5324", "stroke-width": 1.4 });
    add("path", { d: "M9 19 C10 10, 22 10, 23 19 Z", fill: "#d4b46c", stroke: "#6b5324", "stroke-width": 1.4 });
    add("line", { x1: 10, y1: 17, x2: 22, y2: 17, stroke: "#8a5a2d", "stroke-width": 1.6 });
  } else if (id === "canteen") {
    add("ellipse", { cx: 16, cy: 18, rx: 7.5, ry: 8, fill: "#78583c", stroke: "#3b2919", "stroke-width": 1.5 });
    add("rect", { x: 14, y: 7, width: 4, height: 4, rx: 1, fill: "#523a25" });
    add("path", { d: "M12 18 Q16 14 20 18", fill: "none", stroke: "#b89670", "stroke-width": 1.4 });
  } else if (id === "seaWater") {
    add("path", { d: "M16 5 C16 5, 8 15, 8 20 A8 8 0 0 0 24 20 C24 15, 16 5, 16 5 Z", fill: "#28769c", stroke: "#103547", "stroke-width": 1.6 });
    add("path", { d: "M12 20 Q16 17 20 20", fill: "none", stroke: "#8de0f5", "stroke-width": 1.4 });
  } else if (id === "seaSalt") {
    add("polygon", { points: "9,24 16,9 23,24", fill: "#f2f5f7", stroke: "#9aa8b0", "stroke-width": 1.5 });
    add("circle", { cx: 15, cy: 19, r: 1.2, fill: "#cbd6dc" });
    add("circle", { cx: 18, cy: 21, r: 1.1, fill: "#cbd6dc" });
  } else if (id === "saltedFish") {
    add("ellipse", { cx: 14, cy: 16, rx: 9, ry: 5.5, fill: "#a8c1cc", stroke: "#4c6670", "stroke-width": 1.5 });
    add("polygon", { points: "22,16 29,11 29,21", fill: "#8ca8b5" });
    add("circle", { cx: 12, cy: 14, r: 1.2, fill: "#f5f8fa" });
    add("circle", { cx: 16, cy: 18, r: 1.2, fill: "#f5f8fa" });
  } else if (id === "raft") {
    add("rect", { x: 4, y: 12, width: 24, height: 4, rx: 1.5, fill: "#7a4f28", stroke: "#3e2712", "stroke-width": 1.2 });
    add("rect", { x: 4, y: 17, width: 24, height: 4, rx: 1.5, fill: "#8c5c30", stroke: "#3e2712", "stroke-width": 1.2 });
    add("line", { x1: 9, y1: 11, x2: 9, y2: 22, stroke: "#d4c29a", "stroke-width": 2 });
    add("line", { x1: 23, y1: 11, x2: 23, y2: 22, stroke: "#d4c29a", "stroke-width": 2 });
  }
  return svg;
}

export const JOURNAL_ENTRIES = [
  {
    id: "wake",
    tab: "cronica",
    title: "Día 1 — Despertar",
    text: "La playa está en calma después de la tormenta. El sol ya calienta y la boca me sabe a sal. Necesito encontrar agua dulce cuanto antes y revisar qué hay cerca de las palmeras."
  },
  {
    id: "water",
    tab: "cronica",
    title: "Agua dulce",
    text: "El agua de mar deshidrata más rápido por su exceso de sal. En una isla, el agua segura suele venir de cocos verdes o de un arroyo que baje desde la vegetación alta."
  },
  {
    id: "fire",
    tab: "cronica",
    title: "Fuego por fricción",
    text: "Sin yesca seca no hay fuego. La fibra de palma y la madera muerta recogida del suelo —no la verde— son la base para encender una fogata que dé calor y señal de humo."
  },
  {
    id: "shelter",
    tab: "cronica",
    title: "El primer refugio",
    text: "Una choza de ramas inclinada contra el viento, armada con troncos ligeros y capas de hojas de palma, evita la humedad nocturna. Ahora tengo un lugar donde descansar y guardar fuerzas."
  },
  {
    id: "medicine",
    tab: "cronica",
    title: "Quemaduras y aloe",
    text: "Pisar brasas o acercarse demasiado a la llama quema rápido y resta fuerzas. El gel transparente del aloe tropical refresca la piel y ayuda a frenar la pérdida de salud."
  },
  {
    id: "filter",
    tab: "cronica",
    title: "Filtro de agua por capas",
    text: "El agua del arroyo puede contener sedimentos. Un filtro casero con madera, piedra y carbón vegetal retiene impurezas y mejora notablemente la hidratación y salud."
  },
  {
    id: "christine_link",
    tab: "cronica",
    title: "No fui el único que llegó vivo",
    text: "El cuaderno de radio del arrecife y la batería quemada del campamento noroeste son del mismo M/V Christine. Alguien más alcanzó la costa… y tuvo tiempo de montar una radio antes de marcharse hacia el este."
  },
  {
    id: "compass",
    tab: "pistas",
    title: "Brújula averiada (Hallazgo)",
    text: "La encontré enterrada al oeste de la caleta, con el cristal roto y la aguja inmóvil. A falta de brújula, el sol (sale por el este y se pone por el oeste) y las estrellas marcan el rumbo."
  },
  {
    id: "crate",
    tab: "pistas",
    title: "Restos del bote (Hallazgo)",
    text: "Un cajón astillado del naufragio llegó hasta las rocas del este. Dentro no había comida, solo un trozo de lona salada y el recuerdo de que esta isla es más grande de lo que parece."
  },
  {
    id: "bottle",
    tab: "pistas",
    title: "Botella con nota (Hallazgo)",
    text: "Entre los altos de la colina apareció una botella vieja con un papel casi ilegible: «No te alejes de la costa sin agua ni fuego. De noche no todo lo que se mueve en la selva es el viento»."
  },
  {
    id: "wreck",
    tab: "pistas",
    title: "El casco del barco",
    text: "Buceando hacia el arrecife sur encontré los restos partidos del barco. La caja de herramientas estaba casi vacía, pero aún guardaba madera útil y aloe húmedo en una bolsa estanca."
  },
  {
    id: "christine_log",
    tab: "pistas",
    title: "Cuaderno de radio del M/V Christine",
    text: "Junto al casco sumergido apareció la cubierta plástica del cuaderno VHF y una foto manchada de sal. La última anotación dice: «03:18 — Deriva hacia el norte. Si alguien llega a tierra, buscad humo alto»."
  },
  {
    id: "survivors",
    tab: "pistas",
    title: "Campamento abandonado",
    text: "Muy adentro al noroeste encontré una fogata apagada con carbón todavía negro y dos troncos cortados a machete. Alguien más sobrevivió… pero se marcharon con prisa hacia el este."
  },
  {
    id: "christine_battery",
    tab: "pistas",
    title: "Batería quemada del barco",
    text: "Al borde del campamento hay una batería auxiliar idéntica a las del cuarto de máquinas del M/V Christine, con los bornes fundidos. Alguien intentó alimentar una radio aquí hace pocos días."
  },
  {
    id: "tribe",
    tab: "pistas",
    title: "Tótem hecho con restos viejos",
    text: "Al noreste, entre los árboles oscuros, se alza una figura tosca atada con cables eléctricos podridos, correas de chaleco salvavidas descoloridas y cuerda naval muchísimo más vieja que el M/V Christine. Quien habita esta isla llegó igual que tú… hace años, y nadie vino a buscarlo."
  },
  {
    id: "old_wreck_note",
    tab: "pistas",
    title: "Nota arrugada en el campamento",
    text: "«Día 6 — No somos los primeros. Vimos chapas oxidadas al este que no son del Christine. Anoche oímos pisadas alrededor de la fogata y faltaba el machete al despertar. Si nos movemos, será de día»."
  },
  {
    id: "night_presence",
    tab: "pistas",
    title: "No estoy solo en la oscuridad",
    text: "Entre la niebla de la noche juraría haber visto una figura inmóvil observándome. Al acercarme, se desvaneció sin dejar rastro. Quien lleve años sobreviviendo aquí conoce cada sombra… y sabe que un fuego grande de noche te delata."
  },
  {
    id: "vhf_signal_1",
    tab: "pistas",
    title: "Transmisión VHF (Canal 16)",
    text: "Entre estática espesa capté una voz rota: «…si alguien del Christine escucha esto… no hagáis fuego grande de noche. Subimos al norte buscando línea de vista. Seguimos vivos…»."
  },
  {
    id: "camp_supplies",
    tab: "pistas",
    title: "Refugios en el valle oeste",
    text: "En el campamento oeste hay tres refugios en pie, mesa con suministros, estante de secado, caja naranja de salvamento y una radio VHF que aún recibe estática. Los sobrevivientes vigilan a distancia desde el borde del monte por precaución hasta saber quién se acerca."
  },
  {
    id: "tribe_village",
    tab: "pistas",
    title: "Asentamiento en la selva oscura",
    text: "Muy al fondo al noreste, rodeado de estacas viejas, encontré chozas hechas con ramas y chapas oxidadas de un naufragio anterior. Alrededor de la hoguera había huellas frescas… y un transmisor de radio viejo que todavía sirve."
  },
  {
    id: "rescue_battery",
    tab: "pistas",
    title: "Batería marina del arrecife",
    text: "Buceando junto a los restos sumergidos del M/V Christine logré recuperar un módulo de batería sellado. Aún conserva carga suficiente para alimentar la radio VHF del campamento oeste."
  },
  {
    id: "rescue_antenna",
    tab: "pistas",
    title: "Antena de la cima norte",
    text: "En lo alto de la cordillera, azotada por el viento, encontré el mástil de cobre y la antena de emergencia. Conecta las 6 piezas en la radio VHF del campamento oeste."
  },
  {
    id: "rescue_fuse",
    tab: "pistas",
    title: "Regulador estanco del escollo oeste",
    text: "Entre las rocas salpicadas por la marea del extremo oeste hallé un cajetín amarillo de fusibles y regulador de corriente todavía seco por dentro."
  },
  {
    id: "rescue_coil",
    tab: "pistas",
    title: "Bobina coaxial de la cueva norte",
    text: "En el fondo de la cueva de roca apareció un carrete de cable coaxial apantallado guardado junto al carbón de algún superviviente anterior."
  },
  {
    id: "rescue_mic",
    tab: "pistas",
    title: "Micrófono VHF del risco sureste",
    text: "Sobre las rocas altas del sector sureste recuperé el micrófono impermeable con conector marino intacto."
  },
  {
    id: "rescue_ending",
    tab: "cronica",
    title: "Señal de rescate enviada",
    text: "Conecté las 6 piezas (transmisor, batería sellada, antena de cobre, regulador estanco, bobina coaxial y micrófono VHF) a la radio del campamento oeste. Tras unos segundos de estática espesa, una voz clara respondió en el Canal 16: habían captado mi posición."
  },
  {
    id: "manual_agua",
    tab: "manual",
    title: "Agua segura: coco hueco, filtrar y hervir",
    text: "Nunca bebas agua de mar. Para llevar Agua cruda del arroyo, parte antes 1 Coco con 1 Piedra en tu Inventario (I) y consigue un Coco hueco. Luego filtra el agua en el filtro de capas o hiérvela en la fogata encendida."
  },
  {
    id: "manual_humedad",
    tab: "manual",
    title: "Humedad, frío y resfriado",
    text: "La ropa mojada multiplica la pérdida de calor corporal, incluso en una isla cálida. Secarte junto al fuego o bajo techo evita caer con resfriado y fiebre."
  },
  {
    id: "manual_fuego",
    tab: "manual",
    title: "Principio del fuego",
    text: "Un fuego útil necesita tres capas: yesca seca fina, leña pequeña y troncos secos del suelo. Protégelo del viento y apártate de las brasas para evitar quemaduras."
  },
  {
    id: "manual_heridas",
    tab: "manual",
    title: "Cortes, quemaduras y vendas",
    text: "Al talar con herramientas rústicas puedes cortarte. Una venda limpia (2 Fibra + 1 Aloe) detiene el sangrado, calma quemaduras y ayuda a evitar que la herida empeore."
  },
  {
    id: "manual_pesca",
    tab: "manual",
    title: "Pesca costera y mar abierto",
    text: "Las sardinas de la orilla pueden atraparse a mano; pargos y peces loro requieren lanza o caña, y el atún de aguas profundas solo cae con caña. Los cangrejos dan buena proteína si los asas primero."
  },
  {
    id: "manual_refugio",
    tab: "manual",
    title: "Dónde levantar un refugio",
    text: "Elige tierra firme, seca y alejada de la marea o las brasas. Pulsa B dos veces (o el botón en Recetas) para trasladar tu choza de ramas antes de terminarla."
  },
  {
    id: "manual_flora",
    tab: "manual",
    title: "Plantas comestibles vs. tóxicas",
    text: "En claros soleados crecen bayas silvestres rojizas/anaranjadas seguras en pequeñas raciones. Evita siempre las bayas oscuras moradas de la selva profunda: provocan malestar estomacal grave y pérdida de hidratación."
  },
  {
    id: "manual_conservacion",
    tab: "manual",
    title: "Ahumado, huerto, tortugas y balizas",
    text: "La carne y el pescado crudos se echan a perder con los días; el ahumador junto a la fogata los conserva. También puedes cazar tortugas lentas en la orilla (+2 Carne cruda), armar un huerto (arriate → sembrar bayas/aloe → regar) y marcar rutas con balizas (N). No abuses de comer más de 3 cocos al día."
  },
  {
    id: "manual_regla3",
    tab: "manual",
    title: "Regla de tres en supervivencia",
    text: "En condiciones extremas puedes sobrevivir ~3 minutos sin aire (buceo), ~3 horas sin refugio ante frío/calor extremo, ~3 días sin agua potable y ~3 semanas sin comida. Prioriza siempre refugio y agua antes de explorar lejos."
  },
  {
    id: "manual_clima",
    tab: "manual",
    title: "Hipotermia y golpe de calor",
    text: "La lluvia y el viento drenan calor rápido con ropa mojada: seca tu cuerpo bajo techo y junto al fuego. Con calor extremo usa sombrero de palma, toldo abierto y agua hervida para evitar deshidratación y fatiga."
  },
  {
    id: "manual_senales",
    tab: "manual",
    title: "Señales y compostura",
    text: "El humo alto visible de día y la radio VHF son tus mejores bazas de rescate. Mantener un refugio seco, fuego controlado y comida caliente protege tu moral cuando cae la noche o sientes la tensión de la isla."
  },
  {
    id: "manual_destilador",
    tab: "manual",
    title: "Destilador solar en la playa",
    text: "Excava un hueco en arena soleada, coloca un embudo de hoja/recipiente en el centro y cúbrelo con una lona o hoja sellada con una piedra encima. El sol evapora la humedad y la condensa como agua pura (solo de día y sin tormenta)."
  },
  {
    id: "manual_sal",
    tab: "manual",
    title: "Sal marina y salazón",
    text: "Nunca bebas agua de mar directamente: deshidrata más rápido. En cambio, puedes evaporarla al fuego para obtener sal marina y conservar pescado sin ahumador. Eso sí, el pescado salado da un poco de sed."
  },
  {
    id: "manual_colector",
    tab: "manual",
    title: "Colector de lluvia y rocío",
    text: "Un embudo de hojas anchas sujeto sobre postes recoge agua de lluvia de forma pasiva (y un poco durante niebla densa). Así ahorras leña y esfuerzo cuando cambia el clima."
  },
  {
    id: "manual_trampa",
    tab: "manual",
    title: "Trampa de cesta en la orilla",
    text: "Tejida con madera, fibra y cuerda en agua poco profunda, atrapa peces pequeños por sí sola cada ~3 minutos. Ideal para asegurar comida mientras construyes o exploras."
  },
  {
    id: "manual_cofre",
    tab: "manual",
    title: "Almacenaje seco en cofre",
    text: "Guardar tus excedentes de madera, piedra, cuerda, agua hervida y comida curada dentro de un cofre junto a la cabaña mantiene tu reserva protegida y organizada."
  },
  {
    id: "manual_cueva",
    tab: "manual",
    title: "Refugio natural en cueva",
    text: "Una grieta o abrigo de roca en ladera ofrece techo seco inmediato contra lluvia y calor extremo sin gastar madera. Ventílala siempre si haces fuego y revisa posibles derrumbes o fauna."
  },
  {
    id: "manual_balsa",
    tab: "manual",
    title: "Flotación y balsa improvisada",
    text: "Amarrar troncos con cuerda reduce esfuerzo y pérdida de calor corporal al cruzar el arrecife, además de mantenerte fuera del agua en superficie. Al bucear vuelves a exponerte al frío y la fauna marina."
  },
  {
    id: "cave_note",
    tab: "pistas",
    title: "Abrigo de piedra (ladera norte)",
    text: "Marcas de carbón fresco y una nota plastificada: «Si lees esto, el refugio de roca aguanta las tormentas del norte. Guarda tu leña al fondo»."
  },
  {
    id: "crew_bag_west",
    tab: "pistas",
    title: "Mochila de cubierta (bosque oeste)",
    text: "Etiqueta de lona del M/V Christine con el número de camarote 04. Dentro quedaba agua hervida, fibra y una venda limpia. Las huellas siguen hacia el humo del oeste."
  },
  {
    id: "crew_bag_east",
    tab: "pistas",
    title: "Mochila del ingeniero (selva este)",
    text: "Una libreta manchada de sal: «Cogimos la caja de herramientas rumbo al humo del este. Pensamos que era el equipo de rescate… no se acerquen de noche»."
  },
  {
    id: "crew_bag_ridge",
    tab: "pistas",
    title: "Mochila de señalización (ladera noreste)",
    text: "Un mapa rápido a lápiz con la cima marcada: «La antena está arriba en la cresta. Sube de día, con calor y agua, o el viento te tira la temperatura»."
  },
  {
    id: "camp_note_west",
    tab: "pistas",
    title: "Diario de guardia (campamento oeste)",
    text: "«Día 5: nos movimos tierra adentro buscando agua dulce. Dejamos la radio VHF aquí, pero faltan 6 piezas: transmisor, batería, antena, regulador, bobina y micrófono. Nadie de los que fueron al este regresó»."
  },
  {
    id: "camp_note_east",
    tab: "pistas",
    title: "Placa grabada (asentamiento este)",
    text: "Una chapa metálica corroída de otro barco, anterior al M/V Christine. Años sin rescate cambiaron a los que quedaron aquí; vigila las sombras y no te quedes sin fuego."
  }
];

export const JOURNAL_IDS = new Set(JOURNAL_ENTRIES.map((e) => e.id));

// ============================================================================
