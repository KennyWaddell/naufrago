import { CONFIG, ITEM_META, createItemIconSvg } from "./config.js";
import { clamp, getTerrainHeight, getStreamXAt } from "./math.js";

// ============================================================================
// MÓDULO DE VISTAS UI (Guía de recetas, Mapa e Inventario — CERO innerHTML)
// ============================================================================

export function renderGuideView(game) {
  game.dom.guideList.textContent = "";
  const w = game.inventory.wood || 0;
  const l = game.inventory.leaf || 0;
  const f = game.inventory.fiber || 0;
  const st = game.inventory.stone || 0;
  const r = game.inventory.rope || 0;
  const ch = game.inventory.charcoal || 0;
  const al = game.inventory.aloe || 0;

  const sections = [
    {
      title: "Supervivencia y salud",
      items: [
        {
          icon: "rope",
          title: "Cuerda trenzada",
          desc: "Base para herramientas como el hacha.",
          costs: [{ n: "Fibra", have: f, need: 2 }],
          ready: f >= 2 && (game.inventory.rope || 0) < 99,
          craft: () => {
            if ((game.inventory.rope || 0) >= 99) {
              game.showToast("Inventario lleno de cuerda (máx. 99).");
              return;
            }
            game.inventory.fiber -= 2;
            game.inventory.rope = clamp((game.inventory.rope || 0) + 1, 0, 99);
            game.audio.playPickup(true);
            game.showToast("+1 Cuerda trenzada.");
          }
        },
        {
          icon: "bandage",
          title: "Venda limpia",
          desc: "Cura heridas y quemaduras (+28 Salud).",
          costs: [{ n: "Fibra", have: f, need: 2 }, { n: "Aloe", have: al, need: 1 }],
          ready: f >= 2 && al >= 1 && (game.inventory.bandage || 0) < 99,
          craft: () => {
            if ((game.inventory.bandage || 0) >= 99) {
              game.showToast("Inventario lleno de vendas (máx. 99).");
              return;
            }
            game.inventory.fiber -= 2;
            game.inventory.aloe -= 1;
            game.inventory.bandage = clamp((game.inventory.bandage || 0) + 1, 0, 99);
            game.audio.playPickup(true);
            game.showToast("+1 Venda limpia creada.");
          }
        }
      ]
    },
    {
      title: "Herramientas",
      items: [
        {
          icon: "torch",
          title: "Antorcha de mano (T)",
          desc: "Requiere estar junto a una fogata encendida.",
          costs: [{ n: "Madera", have: w, need: 1 }, { n: "Hoja", have: l, need: 1 }],
          ready: ((game.flags.campfireLit && Math.hypot(game.player.x - game.campfirePos[0], game.player.z - game.campfirePos[1]) <= 4.2) || (game.cabinBuilt && game.cabinStoveStage >= 3 && (game.cabinStoveFuel || 0) > 0 && Math.hypot(game.player.x - game.cabinPos[0], game.player.z - game.cabinPos[1]) <= 4.5)) && w >= 1 && l >= 1,
          craft: () => { game.toggleGuide(false); game.toggleTorch(); },
          craftLabel: "Prender"
        },
        {
          icon: "spear",
          title: "Lanza de madera",
          desc: "Más alcance de pesca. Clic izq. / E para estocada.",
          costs: [{ n: "Madera", have: w, need: 2 }, { n: "Hoja", have: l, need: 1 }],
          ready: (game.inventory.spear || 0) < 1 && w >= 2 && l >= 1,
          owned: (game.inventory.spear || 0) > 0,
          craft: () => {
            game.inventory.wood -= 2;
            game.inventory.leaf -= 1;
            game.inventory.spear = 1;
            game.spearDur = 14;
            game.audio.playPickup(true);
            game.showToast("Fabricaste una Lanza de madera (14 usos).");
          }
        },
        {
          icon: "axe",
          title: "Hacha rústica",
          desc: "Permite talar árboles con E (+Madera y +Hoja).",
          costs: [{ n: "Madera", have: w, need: 2 }, { n: "Piedra", have: st, need: 2 }, { n: "Cuerda", have: r, need: 1 }],
          ready: (game.inventory.axe || 0) < 1 && w >= 2 && st >= 2 && r >= 1,
          owned: (game.inventory.axe || 0) > 0,
          craft: () => {
            game.inventory.wood -= 2;
            game.inventory.stone -= 2;
            game.inventory.rope -= 1;
            game.inventory.axe = 1;
            game.axeDur = 18;
            game.audio.playPickup(true);
            game.showToast("Fabricaste un Hacha rústica (18 usos).");
          }
        },
        {
          icon: "fishingRod",
          title: "Caña de pescar",
          desc: "Clic izq. en el mar para lanzar, espera 8–13 s y tira al picar (10 capturas).",
          costs: [{ n: "Madera", have: w, need: 1 }, { n: "Cuerda", have: r, need: 1 }, { n: "Hoja", have: l, need: 1 }],
          ready: (game.inventory.fishingRod || 0) < 1 && w >= 1 && r >= 1 && l >= 1,
          owned: (game.inventory.fishingRod || 0) > 0,
          craft: () => {
            game.inventory.wood -= 1;
            game.inventory.rope -= 1;
            game.inventory.leaf -= 1;
            game.inventory.fishingRod = 1;
            game.rodDur = 10;
            game.audio.playPickup(true);
            game.showToast("Fabricaste una Caña de pescar (10 capturas).");
          }
        },
        {
          icon: "map",
          title: "Mapa de la isla (K)",
          desc: "Muestra terreno explorado, arroyo y restos.",
          costs: [{ n: "Hoja", have: l, need: 1 }],
          ready: (game.inventory.map || 0) < 1 && l >= 1,
          owned: (game.inventory.map || 0) > 0,
          craft: () => {
            game.inventory.leaf -= 1;
            game.inventory.map = 1;
            game.dom.btnMap.classList.remove("hidden");
            game.audio.playPickup(true);
            game.showToast("Mapa dibujado. Pulsa K para abrirlo.");
          }
        },
        {
          icon: "palmHat",
          title: "Sombrero de palma",
          desc: "Reduce a la mitad el desgaste de Sed y Energía bajo Calor extremo.",
          costs: [{ n: "Hoja", have: l, need: 4 }, { n: "Cuerda", have: r, need: 1 }],
          ready: (game.inventory.palmHat || 0) < 1 && l >= 4 && r >= 1,
          owned: (game.inventory.palmHat || 0) > 0,
          craft: () => {
            game.inventory.leaf -= 4;
            game.inventory.rope -= 1;
            game.inventory.palmHat = 1;
            game.audio.playPickup(true);
            game.showToast("Tejiste un Sombrero de palma contra el Calor extremo.");
          }
        },
        {
          icon: "canteen",
          title: "Cantimplora (4 tomas)",
          desc: "Lleva agua segura en expediciones (recárgala con Agua hervida).",
          costs: [{ n: "Cuerda", have: r, need: 2 }, { n: "Fibra", have: game.inventory.fiber || 0, need: 2 }, { n: "Madera", have: w, need: 1 }],
          ready: (game.inventory.canteen || 0) < 1 && r >= 2 && (game.inventory.fiber || 0) >= 2 && w >= 1,
          owned: (game.inventory.canteen || 0) > 0,
          craft: () => {
            game.inventory.rope -= 2;
            game.inventory.fiber -= 2;
            game.inventory.wood -= 1;
            game.inventory.canteen = 1;
            game.canteenCharges = 0;
            game.audio.playPickup(true);
            game.showToast("Fabricaste una Cantimplora. Úsala desde Inventario (I).");
          }
        },
        {
          icon: "raft",
          title: "Balsa improvisada",
          desc: "Cruza el arrecife casi el doble de rápido y te protege en superficie del tiburón.",
          costs: [{ n: "Madera", have: w, need: 4 }, { n: "Cuerda", have: r, need: 2 }, { n: "Hoja", have: l, need: 2 }],
          ready: (game.inventory.raft || 0) < 1 && w >= 4 && r >= 2 && l >= 2,
          owned: (game.inventory.raft || 0) > 0,
          craft: () => {
            game.inventory.wood -= 4;
            game.inventory.rope -= 2;
            game.inventory.leaf -= 2;
            game.inventory.raft = 1;
            game.unlockJournal("manual_balsa");
            game.audio.playPickup(true);
            game.showToast("Armaste una Balsa improvisada. Entra al mar para navegar más rápido.");
          }
        },
        {
          icon: "stone",
          title: "Baliza de ruta (N)",
          desc: "Coloca una pila de piedras guía donde estás (máx. 12).",
          costs: [{ n: "Piedra", have: game.inventory.stone || 0, need: 2 }],
          ready: (game.inventory.stone || 0) >= 2 && (game.cairns || []).length < 12,
          craft: () => { game.toggleGuide(false); game.placeCairnHere(); }
        }
      ]
    },
    {
      title: "Construcción (pulsa B o 'Colocar aquí')",
      items: [
        { icon: "torch", title: "Fogata (4 etapas)", desc: "Yesca + 2 troncos + mantener E 1.5 s para encender.", costs: [{ n: "Madera", have: w, need: 2 }, { n: "Hoja", have: l, need: 1 }], ready: w >= 2 && l >= 1, canAction: game.campfireStage < 4, owned: game.campfireStage >= 4, craftLabel: "Colocar aquí", craft: () => { game.toggleGuide(false); game.placeStructureHere("campfire"); } },
        { icon: "wood", title: "Choza de ramas (6 etapas)", desc: "Primer hogar básico para descansar y guardar (pulsa B dos veces).", costs: [{ n: "Madera", have: w, need: 3 }, { n: "Hoja", have: l, need: 3 }], ready: w >= 3 && l >= 3, canAction: !game.flags.shelterBuilt, owned: game.flags.shelterBuilt, craftLabel: "Colocar aquí", craft: () => { game.toggleGuide(false); game.placeStructureHere("shelter"); } },
        { icon: "leaf", title: "Toldo solar (4 etapas)", desc: "Techo abierto contra Calor extremo (sin paredes).", costs: [{ n: "Madera", have: w, need: 4 }, { n: "Hoja", have: l, need: 4 }], ready: w >= 4 && l >= 4, canAction: !game.canopyBuilt, owned: game.canopyBuilt, craftLabel: "Colocar aquí", craft: () => { game.toggleGuide(false); game.placeStructureHere("canopy"); } },
        { icon: "stone", title: "Filtro de agua (arroyo)", desc: "Agua limpia (+68 Sed, +8 Salud, 2 min por toma). Se activa al reunir todo.", costs: [{ n: "Madera", have: w, need: 2 }, { n: "Piedra", have: st, need: 2 }, { n: "Carbón", have: ch, need: 1 }], ready: w >= 2 && st >= 2 && ch >= 1, owned: game.waterFilterBuilt },
        { icon: "rawWater", title: "Destilador solar (playa)", desc: "3 etapas en arena soleada. Destila agua pura solo de día sin tormenta (2 min).", costs: [{ n: "Piedra", have: st, need: 2 }, { n: "Madera", have: w, need: 1 }, { n: "Hoja", have: l, need: 3 }], ready: st >= 2 && w >= 1 && l >= 3, owned: (game.solarStillStage || 0) >= 3 },
        { icon: "rawWater", title: "Colector de lluvia (2 etapas)", desc: "Se llena automáticamente al llover o con niebla densa. Da agua limpia sin fuego.", costs: [{ n: "Madera", have: w, need: 2 }, { n: "Cuerda", have: r, need: 1 }, { n: "Hoja", have: l, need: 3 }], ready: w >= 2 && r >= 1 && l >= 3, owned: (game.rainCatcherStage || 0) >= 2 },
        { icon: "fish", title: "Trampa de peces (orilla, 2 etapas)", desc: "Atrapa 1 pez de forma pasiva cada 3 min reales junto a la costa.", costs: [{ n: "Madera", have: w, need: 2 }, { n: "Fibra", have: f, need: 1 }, { n: "Cuerda", have: r, need: 2 }], ready: w >= 2 && f >= 1 && r >= 2, owned: (game.fishTrapStage || 0) >= 2 },
        { icon: "wood", title: "Cofre de madera (2 etapas)", desc: "Junto a la cabaña. Guarda reservas de materiales y comida conservada.", costs: [{ n: "Madera", have: w, need: 4 }, { n: "Cuerda", have: r, need: 1 }], ready: w >= 4 && r >= 1, owned: (game.chestStage || 0) >= 2 },
        { icon: "smokedFish", title: "Ahumador (junto a fogata)", desc: "Requiere fogata encendida. Conserva carne y pescado crudos (2 min reales).", costs: [{ n: "Madera", have: w, need: 2 }, { n: "Cuerda", have: r, need: 1 }], ready: w >= 2 && r >= 1, owned: game.smokerBuilt },
        { icon: "wood", title: "Paravientos (junto a fogata)", desc: "Protege la fogata del Viento fuerte (-60% consumo) y de la lluvia.", costs: [{ n: "Madera", have: w, need: 3 }, { n: "Cuerda", have: r, need: 1 }], ready: w >= 3 && r >= 1, owned: game.windbreakBuilt },
        { icon: "wildBerry", title: "Huerto básico (arroyo)", desc: "1. Arriate (2M+2F) → 2. Sembrar (2 Bayas+1 Aloe) → 3. Regar → cosecha.", costs: [{ n: "Madera", have: w, need: 2 }, { n: "Fibra", have: game.inventory.fiber || 0, need: 2 }], ready: w >= 2 && (game.inventory.fiber || 0) >= 2, owned: game.gardenStage > 0 },
        { icon: "wood", title: "Cabaña grande (8 etapas)", desc: game.flags.shelterBuilt ? "Paredes, puerta, techo y cama. Luego: ventanas (pared izq., 2 etapas) y fogón rústico (esquina der., 3 etapas)." : "Requiere construir primero la choza de ramas.", costs: [{ n: "Madera", have: w, need: 20 }, { n: "Hoja", have: l, need: 16 }], ready: game.flags.shelterBuilt && w >= 20 && l >= 16, canAction: !game.cabinBuilt && game.flags.shelterBuilt, owned: game.cabinBuilt, craftLabel: "Colocar aquí", craft: () => { game.toggleGuide(false); game.placeStructureHere("cabin"); } }
      ]
    }
  ];

  for (const sec of sections) {
    const heading = document.createElement("p");
    heading.className = "recipe-section-title";
    heading.textContent = sec.title;
    game.dom.guideList.appendChild(heading);

    for (const rec of sec.items) {
      const row = document.createElement("div");
      row.className = "recipe-row" + (rec.ready ? " ready" : "");
      row.appendChild(createItemIconSvg(rec.icon));

      const mid = document.createElement("div");
      const h = document.createElement("h3");
      h.className = "recipe-title";
      h.textContent = rec.title;
      const p = document.createElement("p");
      p.className = "recipe-desc";
      p.textContent = rec.desc;
      mid.appendChild(h);
      mid.appendChild(p);

      const right = document.createElement("div");
      right.className = "recipe-actions-col";
      const cost = document.createElement("div");
      cost.className = "recipe-cost";
      for (const c of rec.costs) {
        const pill = document.createElement("span");
        pill.className = "cost-pill" + (c.have >= c.need ? " ok" : "");
        pill.textContent = `${c.n}: ${c.have} / ${c.need}`;
        cost.appendChild(pill);
      }
      right.appendChild(cost);

      if (rec.craft) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "recipe-craft-btn";
        btn.textContent = rec.owned ? "Listo" : (rec.craftLabel || "Crear");
        btn.disabled = Boolean(rec.owned || !(rec.canAction ?? rec.ready));
        btn.addEventListener("click", () => {
          rec.craft();
          game.updateHotbarUI();
          game.renderGuide();
          game.scheduleSave(true);
        });
        right.appendChild(btn);
      }

      row.appendChild(mid);
      row.appendChild(right);
      game.dom.guideList.appendChild(row);
    }
  }
}

export function renderMapView(game) {
  const c = game.dom.mapCanvas;
  if (!c) return;
  const ctx = c.getContext("2d");
  const w = c.width;
  const h = c.height;
  const minX = -340, spanX = 680, minZ = -320, spanZ = 480;
  const mapX = (wx) => ((wx - minX) / spanX) * w;
  const mapZ = (wz) => ((wz - minZ) / spanZ) * h;

  const cols = 48, rows = 36;
  const cw = w / cols, ch = h / rows;
  for (let r = 0; r < rows; r++) {
    const wz = minZ + ((r + 0.5) / rows) * spanZ;
    for (let col = 0; col < cols; col++) {
      if (!game.mapFog[r * cols + col]) {
        ctx.fillStyle = "#0e1d24";
        ctx.fillRect(col * cw, r * ch, cw + 0.5, ch + 0.5);
        continue;
      }
      const wx = minX + ((col + 0.5) / cols) * spanX;
      const y = getTerrainHeight(wx, wz);
      if (Math.abs(wx - getStreamXAt(wz)) < 2.2 && wz < 11 && wz > -30) ctx.fillStyle = "#31a0c4";
      else if (y < -0.1) ctx.fillStyle = "#16576e";
      else if (y < 0.7) ctx.fillStyle = "#d9c58c";
      else if (y < 4.0) ctx.fillStyle = "#3c7a3d";
      else if (y < 7.8) ctx.fillStyle = "#2b5e30";
      else ctx.fillStyle = "#7a766e";
      ctx.fillRect(col * cw, r * ch, cw + 0.5, ch + 0.5);
    }
  }

  const dot = (wx, wz, r, col) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(mapX(wx), mapZ(wz), r, 0, Math.PI * 2);
    ctx.fill();
  };
  dot(game.campfirePos[0], game.campfirePos[1], 4, "#ff5c38");
  dot(game.shelterPos[0], game.shelterPos[1], 4, "#57e06a");
  if (game.canopyBuilt) dot(game.canopyPos[0], game.canopyPos[1], 3.8, "#82d672");
  if (game.cabinBuilt) dot(game.cabinPos[0], game.cabinPos[1], 5, "#2ea843");
  if ((game.solarStillStage || 0) >= 3) dot(CONFIG.solarStillPos[0], CONFIG.solarStillPos[1], 3.5, "#74e8ff");
  if ((game.rainCatcherStage || 0) >= 2) dot(CONFIG.rainCatcherPos[0], CONFIG.rainCatcherPos[1], 3.5, "#59c9ff");
  if ((game.fishTrapStage || 0) >= 2) dot(CONFIG.fishTrapPos[0], CONFIG.fishTrapPos[1], 3.5, "#ffa85c");
  if ((game.chestStage || 0) >= 2) dot(game.cabinPos[0] + 2.9, game.cabinPos[1] + 2.2, 3.3, "#d4a359");
  dot(CONFIG.cavePos[0], CONFIG.cavePos[1], 4.0, "#94a3b8");
  dot(CONFIG.wreckPos[0], CONFIG.wreckPos[1], 5, "#f5c242");
  for (const cn of (game.cairns || [])) {
    dot(cn.x, cn.z, 3.0, "#ffd452");
  }
  for (const s of game.secrets) {
    if (!s.found) dot(s.x, s.z, 3.2, "#ffe675");
  }
  const px = mapX(game.player.x);
  const pz = mapZ(game.player.z);
  dot(game.player.x, game.player.z, 4.5, "#ffffff");
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px, pz);
  ctx.lineTo(px - Math.sin(game.player.yaw) * 12, pz - Math.cos(game.player.yaw) * 12);
  ctx.stroke();
}

export function renderInventoryView(game) {
  game.dom.inventoryGrid.textContent = "";
  const list = ["coco", "cocoBowl", "wood", "leaf", "fiber", "rope", "stone", "charcoal", "aloe", "bandage", "rawWater", "boiledWater", "canteen", "seaWater", "seaSalt", "wildBerry", "toxicBerry", "fish", "cookedFish", "smokedFish", "saltedFish", "crab", "cookedCrab", "meat", "cookedMeat", "smokedMeat", "palmHat", "raft", "torch", "spear", "axe", "fishingRod", "map"];

  const addBtn = (card, label, onClick) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "inv-item-btn";
    b.textContent = label;
    b.addEventListener("click", onClick);
    card.appendChild(b);
  };

  for (const id of list) {
    const meta = ITEM_META[id];
    const qty = game.inventory[id] || 0;
    const card = document.createElement("div");
    card.className = "inv-item";

    card.appendChild(createItemIconSvg(id));

    const name = document.createElement("span");
    name.className = "inv-item-name";
    name.textContent = meta.name;

    const count = document.createElement("span");
    count.className = "inv-item-qty";
    count.textContent = `x${qty}`;

    card.appendChild(name);
    card.appendChild(count);

    if (id === "coco" && qty > 0) {
      addBtn(card, "Comer", () => { game.useHotbarSlot(0); game.renderInventory(); });
      if ((game.inventory.stone || 0) >= 1) {
        addBtn(card, "Partir (+Cuenco)", () => { game.consumeCoconut(true); game.renderInventory(); });
      }
    } else if (id === "cocoBowl") {
      addBtn(card, qty > 0 ? "Llenar en arroyo (E)" : "Parte Coco + Piedra", () => {
        game.showToast(qty > 0
          ? "Acércate al arroyo o manantial de agua dulce y pulsa E para recoger +1 Agua cruda."
          : "Consigue 1 Coco y 1 Piedra, y elige 'Partir (+Cuenco)' en Coco.");
      });
    } else if (id === "torch") {
      const tPct = Math.round(game.torchFuel ?? 100);
      addBtn(card, game.torchLit ? `Apagar (${tPct}%)` : `Encender (${tPct}%)`, () => { game.toggleInventory(false); game.toggleTorch(); });
    } else if (id === "aloe" && qty > 0) {
      addBtn(card, "Aplicar", () => { game.useHotbarSlot(4); game.renderInventory(); });
    } else if (id === "charcoal" && qty > 0 && game.stomachSickTimer > 0) {
      addBtn(card, "Aliviar malestar", () => {
        game.inventory.charcoal--;
        game.stomachSickTimer = 0;
        game.stats.health = clamp(game.stats.health + 5, 0, 100);
        game.audio.playPickup(true);
        game.showToast("Tomaste carbón molido con agua: malestar estomacal aliviado.");
        game.renderInventory();
        game.scheduleSave();
      });
    } else if (id === "bandage") {
      if (qty > 0) addBtn(card, "Usar (+28 Salud)", () => { game.useBandage(); game.renderInventory(); });
      addBtn(card, "Crear (2 Fibra + 1 Aloe)", () => {
        if ((game.inventory.fiber || 0) >= 2 && (game.inventory.aloe || 0) >= 1) {
          game.inventory.fiber -= 2;
          game.inventory.aloe -= 1;
          game.inventory.bandage = clamp((game.inventory.bandage || 0) + 1, 0, 99);
          game.audio.playPickup(true);
          game.showToast("+1 Venda limpia creada.");
          game.renderInventory();
          game.scheduleSave();
        } else {
          game.showToast("Venda: necesitas 2 Fibra y 1 Aloe.");
        }
      });
    } else if (id === "rawWater") {
      if (qty > 0) {
        addBtn(card, "Beber (riesgo)", () => {
          game.inventory.rawWater--;
          game.stats.thirst = clamp(game.stats.thirst + 42, 0, 100);
          game.audio.playPickup(true);
          if (Math.random() < 0.35 && game.stomachSickTimer <= 0) {
            game.stomachSickTimer = 24;
            game.damageFlash = 0.45;
            game.showToast("Agua sin hervir: malestar estomacal. Hiérvela en la fogata.");
          } else {
            game.showToast("Bebiste agua cruda (+42 Sed). Mejor hervirla.");
          }
          game.renderInventory();
          game.scheduleSave();
        });
      } else {
        addBtn(card, "Cómo obtener", () => {
          game.showToast("Parte 1 Coco con 1 Piedra para obtener un Coco hueco y recógela en el arroyo.");
        });
      }
    } else if (id === "boiledWater" && qty > 0) {
      addBtn(card, "Beber (+76 Sed)", () => {
        game.inventory.boiledWater--;
        game.stats.thirst = clamp(game.stats.thirst + 76, 0, 100);
        game.stats.health = clamp(game.stats.health + 10, 0, 100);
        game.warmth = clamp(game.warmth + 8, 0, 100);
        if (game.stomachSickTimer > 0) game.stomachSickTimer = Math.max(0, game.stomachSickTimer - 20);
        game.audio.playPickup(true);
        game.showToast("Agua hervida 100% segura (+76 Sed, +10 Salud, +8 Calor).");
        game.renderInventory();
        game.scheduleSave();
      });
    } else if (id === "fish" && qty > 0) {
      addBtn(card, "Comer (+32 H)", () => {
        game.inventory.fish--;
        game.stats.hunger = clamp(game.stats.hunger + 32, 0, 100);
        game.stats.energy = clamp(game.stats.energy + 12, 0, 100);
        game.startEatAnim();
        game.showToast("Comiste pescado crudo (+32 Hambre, +12 Energía). Mejor asarlo.");
        game.renderInventory();
        game.scheduleSave();
      });
    } else if (id === "cookedFish" && qty > 0) {
      addBtn(card, "Comer (+58 H)", () => {
        game.inventory.cookedFish--;
        game.stats.hunger = clamp(game.stats.hunger + 58, 0, 100);
        game.stats.energy = clamp(game.stats.energy + 24, 0, 100);
        game.stats.health = clamp(game.stats.health + 15, 0, 100);
        game.morale = clamp((game.morale ?? 100) + 10, 0, 100);
        game.startEatAnim();
        game.showToast("Comiste pez asado (+Hambre, +Energía, +Moral).");
        game.renderInventory();
        game.scheduleSave();
      });
    } else if (id === "smokedFish" && qty > 0) {
      addBtn(card, "Comer (+60 H)", () => {
        game.inventory.smokedFish--;
        game.stats.hunger = clamp(game.stats.hunger + 60, 0, 100);
        game.stats.energy = clamp(game.stats.energy + 26, 0, 100);
        game.morale = clamp((game.morale ?? 100) + 12, 0, 100);
        game.startEatAnim();
        game.showToast("Comiste pez ahumado (+60 Hambre, +Energía, +Moral).");
        game.renderInventory();
        game.scheduleSave();
      });
    } else if (id === "smokedMeat" && qty > 0) {
      addBtn(card, "Comer (+72 H)", () => {
        game.inventory.smokedMeat--;
        game.stats.hunger = clamp(game.stats.hunger + 72, 0, 100);
        game.stats.energy = clamp(game.stats.energy + 30, 0, 100);
        game.stats.health = clamp(game.stats.health + 14, 0, 100);
        game.morale = clamp((game.morale ?? 100) + 14, 0, 100);
        game.startEatAnim();
        game.showToast("Comiste carne ahumada (+72 Hambre, +Energía, +Moral).");
        game.renderInventory();
        game.scheduleSave();
      });
    } else if (id === "wildBerry" && qty > 0) {
      addBtn(card, "Comer (+14 H)", () => {
        game.inventory.wildBerry--;
        game.stats.hunger = clamp(game.stats.hunger + 14, 0, 100);
        game.stats.thirst = clamp(game.stats.thirst + 10, 0, 100);
        game.morale = clamp((game.morale ?? 100) + 4, 0, 100);
        game.startEatAnim();
        game.showToast("Comiste baya silvestre segura (+14 Hambre, +10 Sed).");
        game.renderInventory();
        game.scheduleSave();
      });
    } else if (id === "toxicBerry" && qty > 0) {
      addBtn(card, "Probar (peligro)", () => {
        game.inventory.toxicBerry--;
        game.stats.health = clamp(game.stats.health - 10, 0, 100);
        game.stats.thirst = clamp(game.stats.thirst - 12, 0, 100);
        game.stomachSickTimer = 38;
        game.morale = clamp((game.morale ?? 100) - 10, 0, 100);
        game.damageFlash = 0.7;
        game.audio.playHurt();
        game.showToast("¡Baya tóxica! Malestar grave (-10 Salud, -12 Sed). Revisa el Manual.");
        game.renderInventory();
        game.scheduleSave();
      });
    } else if (id === "canteen" && qty > 0) {
      const lbl = game.canteenCharges > 0 ? `Beber (${game.canteenCharges}/4)` : ((game.inventory.boiledWater || 0) > 0 ? "Llenar (1 H)" : "Vacía");
      addBtn(card, lbl, () => {
        if (game.canteenCharges > 0) {
          game.canteenCharges--;
          game.stats.thirst = clamp(game.stats.thirst + 45, 0, 100);
          game.morale = clamp((game.morale ?? 100) + 4, 0, 100);
          game.audio.playPickup(true);
          game.showToast(`Bebiste de la cantimplora (${game.canteenCharges}/4 tomas restantes).`);
        } else if ((game.inventory.boiledWater || 0) > 0) {
          game.inventory.boiledWater--;
          game.canteenCharges = 4;
          game.audio.playPickup(true);
          game.showToast("Cantimplora llena con 4 tomas de agua segura.");
        } else {
          game.showToast("Necesitas Agua hervida para llenar la cantimplora.");
        }
        game.renderInventory();
        game.scheduleSave();
      });
    } else if (id === "crab" && qty > 0) {
      addBtn(card, "Comer (+18 H)", () => {
        game.inventory.crab--;
        game.stats.hunger = clamp(game.stats.hunger + 18, 0, 100);
        game.startEatAnim();
        if (Math.random() < 0.2 && game.stomachSickTimer <= 0) {
          game.stomachSickTimer = 18;
          game.damageFlash = 0.4;
          game.showToast("Cangrejo crudo: +18 Hambre, pero te cayó mal. Mejor ásalo.");
        } else {
          game.showToast("Comiste cangrejo crudo (+18 Hambre). Mejor asarlo.");
        }
        game.renderInventory();
        game.scheduleSave();
      });
    } else if (id === "cookedCrab" && qty > 0) {
      addBtn(card, "Comer (+46 H)", () => {
        game.inventory.cookedCrab--;
        game.stats.hunger = clamp(game.stats.hunger + 46, 0, 100);
        game.stats.energy = clamp(game.stats.energy + 18, 0, 100);
        game.stats.health = clamp(game.stats.health + 12, 0, 100);
        game.morale = clamp((game.morale ?? 100) + 8, 0, 100);
        game.startEatAnim();
        game.showToast("Comiste cangrejo asado (+Hambre, +Energía, +Moral).");
        game.renderInventory();
        game.scheduleSave();
      });
    } else if (id === "meat" && qty > 0) {
      addBtn(card, "Comer (+22 H)", () => {
        game.inventory.meat--;
        game.stats.hunger = clamp(game.stats.hunger + 22, 0, 100);
        game.startEatAnim();
        if (Math.random() < 0.3 && game.stomachSickTimer <= 0) {
          game.stomachSickTimer = 22;
          game.damageFlash = 0.45;
          game.showToast("Carne cruda: te sentó mal. Mejor ásala en la fogata.");
        } else {
          game.showToast("Comiste carne cruda (+22 Hambre). Mejor asarla.");
        }
        game.renderInventory();
        game.scheduleSave();
      });
    } else if (id === "cookedMeat" && qty > 0) {
      addBtn(card, "Comer (+64 H)", () => {
        game.inventory.cookedMeat--;
        game.stats.hunger = clamp(game.stats.hunger + 64, 0, 100);
        game.stats.energy = clamp(game.stats.energy + 24, 0, 100);
        game.stats.health = clamp(game.stats.health + 16, 0, 100);
        game.morale = clamp((game.morale ?? 100) + 12, 0, 100);
        game.startEatAnim();
        game.showToast("Comiste carne asada (+Hambre, +Energía, +Moral).");
        game.renderInventory();
        game.scheduleSave();
      });
    } else if (id === "spear") {
      addBtn(card, qty > 0 ? `Lanza (${game.spearDur ?? 14}/14)` : "Crear (2M+1H)", () => {
        if (qty > 0) return;
        if (game.inventory.wood >= 2 && game.inventory.leaf >= 1) {
          game.inventory.wood -= 2;
          game.inventory.leaf -= 1;
          game.inventory.spear = 1;
          game.spearDur = 14;
          game.audio.playPickup(true);
          game.showToast("Fabricaste una Lanza de madera (14 usos).");
          game.updateHotbarUI();
          game.renderInventory();
          game.scheduleSave(true);
        } else {
          game.showToast("Lanza: necesitas 2 Madera y 1 Hoja.");
        }
      });
    } else if (id === "rope") {
      addBtn(card, "Trenzar (2 Fibra)", () => {
        if ((game.inventory.rope || 0) >= 99) {
          game.showToast("Inventario lleno de cuerda (máx. 99).");
          return;
        }
        if ((game.inventory.fiber || 0) >= 2) {
          game.inventory.fiber -= 2;
          game.inventory.rope = clamp((game.inventory.rope || 0) + 1, 0, 99);
          game.audio.playPickup(true);
          game.showToast("+1 Cuerda trenzada.");
          game.renderInventory();
          game.scheduleSave();
        } else {
          game.showToast("Necesitas 2 Fibra vegetal para trenzar una Cuerda.");
        }
      });
    } else if (id === "axe") {
      addBtn(card, qty > 0 ? `Hacha (${game.axeDur ?? 18}/18)` : "Crear (2M+2P+1C)", () => {
        if (qty > 0) return;
        if (game.inventory.wood >= 2 && (game.inventory.stone || 0) >= 2 && (game.inventory.rope || 0) >= 1) {
          game.inventory.wood -= 2;
          game.inventory.stone -= 2;
          game.inventory.rope -= 1;
          game.inventory.axe = 1;
          game.axeDur = 18;
          game.audio.playPickup(true);
          game.showToast("Fabricaste un Hacha rústica (18 usos). ¡Tala árboles con E!");
          game.updateHotbarUI();
          game.renderInventory();
          game.scheduleSave(true);
        } else {
          game.showToast("Hacha: necesitas 2 Madera, 2 Piedra y 1 Cuerda.");
        }
      });
    } else if (id === "fishingRod") {
      addBtn(card, qty > 0 ? `Caña (${game.rodDur ?? 10}/10)` : "Crear (1M+1C+1H)", () => {
        if (qty > 0) return;
        if ((game.inventory.wood || 0) >= 1 && (game.inventory.rope || 0) >= 1 && (game.inventory.leaf || 0) >= 1) {
          game.inventory.wood -= 1;
          game.inventory.rope -= 1;
          game.inventory.leaf -= 1;
          game.inventory.fishingRod = 1;
          game.rodDur = 10;
          game.audio.playPickup(true);
          game.showToast("Fabricaste una Caña de pescar (10 capturas).");
          game.updateHotbarUI();
          game.renderInventory();
          game.scheduleSave(true);
        } else {
          game.showToast("Caña: necesitas 1 Madera, 1 Cuerda y 1 Hoja.");
        }
      });
    } else if (id === "seaWater" && qty > 0) {
      addBtn(card, "No beber (evapora)", () => {
        game.showToast("Evapora el agua de mar en la fogata o el fogón para obtener Sal marina.");
      });
    } else if (id === "seaSalt" && qty > 0) {
      addBtn(card, "Salar Pez (1Pez+1Sal)", () => {
        if ((game.inventory.fish || 0) < 1) {
          game.showToast("Necesitas 1 Pez crudo para curar con sal marina.");
          return;
        }
        game.inventory.fish--;
        game.inventory.seaSalt--;
        game.inventory.saltedFish = clamp((game.inventory.saltedFish || 0) + 1, 0, 99);
        game.audio.playPickup(true);
        game.showToast("+1 Pez salado (no se echa a perder).");
        game.renderInventory();
        game.scheduleSave();
      });
    } else if (id === "saltedFish" && qty > 0) {
      addBtn(card, "Comer (+56 H, -6 S)", () => {
        game.inventory.saltedFish--;
        game.stats.hunger = clamp(game.stats.hunger + 56, 0, 100);
        game.stats.energy = clamp(game.stats.energy + 18, 0, 100);
        game.stats.thirst = clamp(game.stats.thirst - 6, 0, 100);
        game.morale = clamp((game.morale ?? 100) + 6, 0, 100);
        game.startEatAnim();
        game.showToast("Comiste pez salado (+56 Hambre, +18 Energía, -6 Sed).");
        game.renderInventory();
        game.scheduleSave();
      });
    } else if (id === "map") {
      addBtn(card, qty > 0 ? "Ver (K)" : "Crear (1H)", () => {
        if (qty > 0) {
          game.toggleInventory(false);
          game.toggleMap(true);
          return;
        }
        if (game.inventory.leaf >= 1) {
          game.inventory.leaf -= 1;
          game.inventory.map = 1;
          game.dom.btnMap.classList.remove("hidden");
          game.audio.playPickup(true);
          game.showToast("Mapa dibujado. Pulsa K para abrirlo.");
          game.renderInventory();
          game.scheduleSave(true);
        } else {
          game.showToast("Mapa: necesitas 1 Hoja para trazarlo.");
        }
      });
    }

    game.dom.inventoryGrid.appendChild(card);
  }
}
