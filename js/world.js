import { CONFIG } from "./config.js";
import { getTerrainHeight } from "./math.js";

// Inicialización pura de datos del mundo (recursos, flora educativa, fauna, secretos y peces)
export function buildWorldDataView(game) {
  game.pickups = [
    { id: "c1", type: "coco", x: -7.8, z: -1.1, rot: 0.4, collected: false },
    { id: "c2", type: "coco", x: -5.4, z: -6.9, rot: 1.2, collected: false },
    { id: "c3", type: "coco", x: 5.5, z: -4.8, rot: 2.1, collected: false },
    { id: "c4", type: "coco", x: -11.4, z: -0.4, rot: 0.9, collected: false },
    { id: "c5", type: "coco", x: -25.1, z: -3.2, rot: 1.5, collected: false },
    { id: "c6", type: "coco", x: 26.8, z: -4.4, rot: 0.7, collected: false },
    { id: "w1", type: "wood", x: -11.4, z: -2.6, rot: 0.6, collected: false },
    { id: "w2", type: "wood", x: 10.8, z: -3.4, rot: 2.2, collected: false },
    { id: "w3", type: "wood", x: -14.2, z: -8.5, rot: 1.1, collected: false },
    { id: "w4", type: "wood", x: 6.2, z: -18.0, rot: 2.7, collected: false },
    { id: "w5", type: "wood", x: 24.4, z: -5.2, rot: 0.2, collected: false },
    { id: "w6", type: "wood", x: -16.9, z: -4.5, rot: 1.7, collected: false },
    { id: "w7", type: "wood", x: -24.5, z: -11.2, rot: 0.4, collected: false },
    { id: "w8", type: "wood", x: 25.8, z: -12.4, rot: 1.9, collected: false },
    { id: "w9", type: "wood", x: -12.0, z: -20.5, rot: 2.3, collected: false },
    { id: "w10", type: "wood", x: 10.5, z: -23.0, rot: 0.9, collected: false },
    { id: "l1", type: "leaf", x: -9.8, z: -4.4, rot: 0.3, collected: false },
    { id: "l2", type: "leaf", x: -11.9, z: -9.5, rot: 1.6, collected: false },
    { id: "l3", type: "leaf", x: 14.8, z: -18.2, rot: 2.5, collected: false },
    { id: "l4", type: "leaf", x: 6.2, z: -1.6, rot: 0.8, collected: false },
    { id: "l5", type: "leaf", x: -5.6, z: -4.9, rot: 1.9, collected: false },
    { id: "l6", type: "leaf", x: -24.0, z: -7.5, rot: 1.2, collected: false },
    { id: "l7", type: "leaf", x: 24.5, z: -9.8, rot: 2.8, collected: false },
    { id: "l8", type: "leaf", x: 4.2, z: -22.2, rot: 0.5, collected: false },
    { id: "a1", type: "aloe", x: 13.8, z: -2.4, rot: 0.4, collected: false },
    { id: "a2", type: "aloe", x: -12.4, z: -4.8, rot: 1.5, collected: false },
    { id: "a3", type: "aloe", x: 16.4, z: -18.5, rot: 2.2, collected: false },
    { id: "a4", type: "aloe", x: -19.2, z: -14.2, rot: 0.9, collected: false },
    { id: "a5", type: "aloe", x: 1.8, z: -18.5, rot: 2.8, collected: false },
    { id: "st1", type: "stone", x: -12.6, z: 2.1, rot: 0.4, collected: false },
    { id: "st2", type: "stone", x: 15.6, z: 3.1, rot: 1.7, collected: false },
    { id: "st3", type: "stone", x: -24.5, z: -8.2, rot: 2.2, collected: false },
    { id: "st4", type: "stone", x: 26.2, z: -11.4, rot: 0.9, collected: false },
    { id: "ch1", type: "charcoal", x: CONFIG.survivorCampPos[0] + 0.5, z: CONFIG.survivorCampPos[1] + 0.4, rot: 0.3, collected: false },
    { id: "fb1", type: "fiber", x: -7.2, z: -3.2, rot: 0.5, collected: false },
    { id: "fb2", type: "fiber", x: 6.4, z: -4.8, rot: 1.4, collected: false },
    { id: "fb3", type: "fiber", x: -19.5, z: -6.4, rot: 2.1, collected: false },
    { id: "fb4", type: "fiber", x: 24.8, z: -9.8, rot: 0.8, collected: false },
    { id: "fb5", type: "fiber", x: -24.0, z: -16.2, rot: 1.9, collected: false },
    { id: "fb6", type: "fiber", x: 22.8, z: -19.4, rot: 2.7, collected: false },
    { id: "l9", type: "leaf", x: -30.5, z: -12.4, rot: 0.6, collected: false },
    { id: "l10", type: "leaf", x: -18.2, z: -26.5, rot: 1.8, collected: false },
    { id: "l11", type: "leaf", x: 18.6, z: -27.2, rot: 2.4, collected: false },
    { id: "l12", type: "leaf", x: 31.2, z: -16.8, rot: 1.1, collected: false },
    { id: "l13", type: "leaf", x: -8.5, z: -34.0, rot: 0.4, collected: false },
    { id: "l14", type: "leaf", x: 11.4, z: -36.5, rot: 2.1, collected: false },
    { id: "st5", type: "stone", x: -35.8, z: -18.5, rot: 0.5, collected: false },
    { id: "st6", type: "stone", x: 34.4, z: -6.2, rot: 1.3, collected: false },
    { id: "st7", type: "stone", x: -6.5, z: -48.0, rot: 2.4, collected: false },
    { id: "st8", type: "stone", x: 19.2, z: -41.5, rot: 0.8, collected: false },
    { id: "a6", type: "aloe", x: -28.0, z: -22.5, rot: 1.2, collected: false },
    { id: "a7", type: "aloe", x: 29.4, z: -24.0, rot: 0.7, collected: false },
    { id: "a8", type: "aloe", x: -10.2, z: -28.8, rot: 2.5, collected: false },
    { id: "fb7", type: "fiber", x: -32.2, z: -20.4, rot: 0.9, collected: false },
    { id: "fb8", type: "fiber", x: 27.6, z: -15.8, rot: 1.6, collected: false },
    { id: "fb9", type: "fiber", x: -14.8, z: -31.2, rot: 2.3, collected: false },
    { id: "fb10", type: "fiber", x: 14.2, z: -32.5, rot: 0.4, collected: false },
    { id: "cv_ch1", type: "charcoal", x: CONFIG.cavePos[0] - 1.3, z: CONFIG.cavePos[1] - 0.6, rot: 0.3, collected: false },
    { id: "cv_ch2", type: "charcoal", x: CONFIG.cavePos[0] + 1.2, z: CONFIG.cavePos[1] - 0.9, rot: 1.4, collected: false },
    { id: "cv_st1", type: "stone", x: CONFIG.cavePos[0] - 1.8, z: CONFIG.cavePos[1] + 1.0, rot: 0.8, collected: false },
    { id: "cv_st2", type: "stone", x: CONFIG.cavePos[0] + 1.9, z: CONFIG.cavePos[1] + 0.8, rot: 2.1, collected: false }
  ];

  // +120 recursos repartidos por bioma en toda la gran isla (680×320 m)
  for (let i = 0; i < 120; i++) {
    const h = (n) => { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
    const rx = -290 + h(i * 3.1 + 1.7) * 580;
    const rz = -270 + h(i * 5.7 + 4.3) * 275;
    if (Math.hypot(rx, rz) < 38) continue;
    const ry = getTerrainHeight(rx, rz);
    if (ry < 0.35) continue;
    let type = "wood";
    if (rz > -2) type = i % 3 === 0 ? "stone" : "coco";
    else if (ry > 5.2) type = i % 3 === 0 ? "aloe" : (i % 2 === 0 ? "stone" : "charcoal");
    else {
      const types = ["wood", "leaf", "fiber", "aloe", "stone"];
      type = types[i % types.length];
    }
    game.pickups.push({
      id: `auto_${i}`,
      type,
      x: rx,
      z: rz,
      rot: h(i * 9.3) * Math.PI * 2,
      collected: false
    });
  }

  // Flora educativa: bayas silvestres (claros soleados) vs. bayas oscuras tóxicas (selva profunda)
  for (let i = 0; i < 16; i++) {
    const bx = -45 + ((i * 37.3 + 9.1) % 90);
    const bz = -42 + ((i * 23.7 + 4.5) % 40);
    if (getTerrainHeight(bx, bz) < 0.45) continue;
    game.pickups.push({ id: `wb_${i}`, type: "wildBerry", x: bx, z: bz, rot: i * 0.9, collected: false });
  }
  for (let i = 0; i < 14; i++) {
    const tx = (i % 2 === 0 ? 1 : -1) * (55 + ((i * 31.7) % 165));
    const tz = -52 - ((i * 29.1) % 180);
    if (getTerrainHeight(tx, tz) < 0.5) continue;
    game.pickups.push({ id: `tb_${i}`, type: "toxicBerry", x: tx, z: tz, rot: i * 1.1, collected: false });
  }

  game.crabs = [
    { x: -18, z: 5.8, baseX: -18, dir: 1, speed: 1.1, phase: 0.2 },
    { x: -8, z: 6.1, baseX: -8, dir: -1, speed: 0.95, phase: 1.4 },
    { x: 2, z: 6.3, baseX: 2, dir: 1, speed: 1.2, phase: 2.3 },
    { x: 9.5, z: 5.9, baseX: 9.5, dir: -1, speed: 1.05, phase: 3.1 },
    { x: 21, z: 5.7, baseX: 21, dir: 1, speed: 1.0, phase: 4.2 },
    { x: 32, z: 6.0, baseX: 32, dir: -1, speed: 1.15, phase: 5.0 },
    { x: -33, z: 5.6, baseX: -33, dir: 1, speed: 1.05, phase: 0.8 }
  ];

  game.boars = [
    [-32, -68], [42, -74], [-90, -84], [98, -92],
    [-145, -130], [155, -148], [-198, -195], [180, -225],
    [-55, -110], [65, -118], [-125, -72], [135, -78],
    [-230, -90], [235, -105], [-30, -165], [32, -185],
    [-165, -230], [115, -195], [-265, -175], [260, -180],
    [-85, -145], [88, -155]
  ].map(([bx, bz], i) => ({ x: bx, z: bz, baseX: bx, baseZ: bz, angle: i * 1.1, speed: 2.3 + (i % 3) * 0.4, hp: 3, alive: true, hitCd: 0 }));

  game.turtles = [
    [-14, 3.2], [17, 3.4], [-62, 3.2], [58, 2.8], [-135, 3.5], [142, 3.1], [-210, 3.6],
    [-38, 3.1], [34, 3.0], [-95, 3.3], [92, 2.9], [-172, 3.4], [178, 3.2],
    [-245, 3.5], [242, 3.3], [-278, 3.2], [275, 3.1], [4, 3.6]
  ].map(([tx, tz], i) => ({ x: tx, z: tz, baseX: tx, dir: i % 2 === 0 ? 1 : -1, speed: 0.42, hp: 2, alive: true }));

  game.snakes = [
    [-22, -19], [28, -24], [-52, -48], [66, -54],
    [-115, -92], [122, -110], [168, -165], [-162, -142],
    [-74, -28], [82, -34], [-185, -62], [192, -74],
    [-45, -135], [48, -148], [-118, -185], [128, -192],
    [-240, -145], [245, -138], [-15, -225], [22, -238]
  ].map(([sx, sz], i) => ({ x: sx, z: sz, baseX: sx, baseZ: sz, angle: i * 0.9, biteCd: 0 }));

  game.iguanas = [
    [-18, -9], [21, -11], [-48, -22], [44, -26], [-82, -55], [78, -60],
    [-132, -88], [138, -92], [-178, -148], [182, -152], [-62, -152], [64, -144],
    [-212, -42], [218, -48], [-105, -218], [108, -225], [-25, -75], [28, -82]
  ].map(([ix, iz], i) => ({ x: ix, z: iz, baseX: ix, baseZ: iz, angle: i * 1.4, hp: 2, alive: true, speed: 3.1 }));

  game.monkeys = [
    [-26, -18], [-22, -21], [34, -28], [-98, -48], [96, -52],
    [-168, -158], [-162, -172], [158, -128], [-112, -122], [118, -162],
    [-228, -122], [224, -118], [-58, -195], [62, -205]
  ].map(([mx, mz], i) => ({ x: mx, z: mz, baseX: mx, baseZ: mz, angle: i * 0.8, callCd: 0, dropDone: false, hopPhase: i * 1.3 }));

  game.secrets = [
    { id: "compass", x: -31.5, z: 1.8, found: false, label: "Examinar brújula averiada" },
    { id: "crate", x: 33.2, z: 2.4, found: false, label: "Abrir caja del naufragio" },
    { id: "bottle", x: 0.8, z: -62.5, found: false, label: "Leer botella en la cima de la montaña" },
    { id: "wreck", x: CONFIG.wreckCratePos[0], z: CONFIG.wreckCratePos[1], found: false, label: "Saquear restos del barco en el arrecife" },
    { id: "survivors", x: CONFIG.survivorCampPos[0], z: CONFIG.survivorCampPos[1], found: false, label: "Examinar campamento abandonado" },
    { id: "tribe", x: CONFIG.tribeTotemPos[0], z: CONFIG.tribeTotemPos[1], found: false, label: "Examinar tótem extraño" },
    { id: "cave_note", x: CONFIG.cavePos[0], z: CONFIG.cavePos[1] - 0.4, found: false, label: "Inspeccionar refugio de piedra" },
    { id: "crew_bag_west", x: -88.0, z: -34.0, found: false, label: "Registrar mochila del M/V Christine (oeste)" },
    { id: "crew_bag_east", x: 112.0, z: -82.0, found: false, label: "Registrar mochila del ingeniero (este)" },
    { id: "crew_bag_ridge", x: 38.0, z: -52.0, found: false, label: "Registrar mochila de señalización (ladera)" },
    { id: "camp_note_west", x: CONFIG.survivorCampPos[0] - 2.6, z: CONFIG.survivorCampPos[1] + 1.8, found: false, label: "Leer diario de guardia (campamento oeste)" },
    { id: "camp_note_east", x: CONFIG.tribeTotemPos[0] - 3.6, z: CONFIG.tribeTotemPos[1] + 2.4, found: false, label: "Leer placa grabada (asentamiento este)" }
  ];

  game.fishes = [];
  const speciesInfo = [
    { name: "Sardina", pullDur: 0.65, zBase: 14, zStep: 5.5, speed: 0.38, r: 2.8, depth: -1.1 },
    { name: "Pargo", pullDur: 1.15, zBase: 26, zStep: 6.5, speed: 0.52, r: 3.6, depth: -1.8 },
    { name: "Pez loro", pullDur: 1.45, zBase: 38, zStep: 7.0, speed: 0.66, r: 4.2, depth: -2.5 },
    { name: "Atún", pullDur: 2.15, zBase: 54, zStep: 8.5, speed: 0.88, r: 5.4, depth: -3.2 }
  ];
  for (let i = 0; i < 36; i++) {
    const sp = i < 10 ? 0 : (i < 20 ? 1 : (i < 28 ? 2 : 3));
    const meta = speciesInfo[sp];
    game.fishes.push({
      id: "fish_" + i,
      species: sp,
      name: meta.name,
      pullDur: meta.pullDur,
      cx: -42 + (i % 9) * 10.5,
      cz: meta.zBase + ((i % 3) * meta.zStep),
      r: meta.r + (i % 3) * 0.8,
      speed: meta.speed + (i % 3) * 0.08,
      angle: i * 0.85,
      x: 0,
      y: meta.depth - (i % 2) * 0.4,
      z: meta.zBase,
      caught: false
    });
  }
}
