import { CONFIG, STATES } from "./config.js";
import { clamp } from "./math.js";

// Actualización modular de fauna e IA (cangrejos, jabalíes, tiburón, tortugas, iguanas, monos, serpientes, peces)
export function updateFaunaAI(game, dt) {
  const playing = game.state === STATES.PLAYING;

  // 1. Tiburón de arrecife junto a la batería hundida: patrulla -> acecha/persigue -> huye al recibir lanzazo
  if (game.shark && playing) {
    const sh = game.shark;
    if (sh.respawnTimer > 0) {
      sh.respawnTimer = Math.max(0, sh.respawnTimer - dt);
      if (sh.respawnTimer === 0) {
        sh.hp = 3;
        sh.fleeTimer = 0;
      }
    } else {
      if (sh.biteCd > 0) sh.biteCd = Math.max(0, sh.biteCd - dt);
      if (sh.fleeTimer > 0) sh.fleeTimer = Math.max(0, sh.fleeTimer - dt);
      const cxS = CONFIG.batteryPos[0] + 1.5;
      const czS = CONFIG.batteryPos[1] + 2.5;
      const pdx = game.player.x - sh.x;
      const pdz = game.player.z - sh.z;
      const pDist = Math.hypot(pdx, pdz);

      const onRaft = (game.inventory?.raft || 0) > 0 && !game.underwater;
      if (sh.fleeTimer > 0) {
        // Huye herido en dirección opuesta al jugador
        const awayAng = Math.atan2(-pdx, -pdz);
        sh.x = clamp(sh.x + Math.sin(awayAng) * 5.2 * dt, cxS - 26, cxS + 26);
        sh.z = clamp(sh.z + Math.cos(awayAng) * 5.2 * dt, Math.max(11, czS - 18), czS + 28);
        sh.angle = -awayAng;
      } else if (game.inWater && !onRaft && pDist < 18 && pDist > 0.01) {
        // Detecta al jugador en el agua y se orienta hacia él
        const chaseAng = Math.atan2(pdx, pdz);
        sh.x = clamp(sh.x + Math.sin(chaseAng) * 3.1 * dt, cxS - 24, cxS + 24);
        sh.z = clamp(sh.z + Math.cos(chaseAng) * 3.1 * dt, Math.max(11, czS - 16), czS + 26);
        sh.angle = -chaseAng;
        if (!game.adminGod && sh.biteCd <= 0 && pDist < 3.6) {
          sh.biteCd = 2.8;
          game.stats.health = clamp(game.stats.health - 18, 0, 100);
          game.woundTimer = Math.max(game.woundTimer, 35);
          game.damageFlash = 1.0;
          game.audio.playHurt();
          game.showToast("¡Un tiburón de arrecife te mordió! Usa la lanza o sal del agua.");
        }
      } else {
        // Patrulla suave circular cerca de la batería
        sh.angle += dt * 0.48;
        sh.x = cxS + Math.cos(sh.angle) * 8.5;
        sh.z = czS + Math.sin(sh.angle) * 7.5;
      }
    }
  }

  // 2. Cangrejos en la orilla (caminan de lado, huyen y pellizcan si los acorralas)
  for (const cr of game.crabs) {
    if (cr.alive === false) continue;
    if (cr.pinchCd > 0) cr.pinchCd -= dt;
    const dx = cr.x - game.player.x;
    const dz = cr.z - game.player.z;
    const dist = Math.hypot(dx, dz);
    if (playing && !game.adminGod && dist < 0.95 && (cr.pinchCd || 0) <= 0) {
      cr.pinchCd = 2.0;
      game.stats.health = clamp(game.stats.health - 3, 0, 100);
      game.damageFlash = 0.85;
      game.audio.playHurt();
      game.showToast("¡Un cangrejo te pellizcó! (-3 Salud)");
    }
    if (dist < 4.5 && dist > 0.01) {
      cr.dir = dx >= 0 ? 1 : -1;
      cr.x = clamp(cr.x + cr.dir * cr.speed * 2.1 * dt, -46, 46);
    } else {
      if (Math.abs(cr.x - cr.baseX) > 4.2) {
        cr.dir = cr.x > cr.baseX ? -1 : 1;
      }
      cr.x = clamp(cr.x + cr.dir * cr.speed * 0.55 * dt, -46, 46);
    }
  }

  // 3. Jabalíes de la selva: patrulla -> alerta/bufido -> embestida -> huye herido (1 HP)
  for (const bo of (game.boars || [])) {
    if (!bo.alive) continue;
    if (bo.hitCd > 0) bo.hitCd -= dt;
    if (bo.alertTimer === undefined) bo.alertTimer = 0;
    const dx = game.player.x - bo.x;
    const dz = game.player.z - bo.z;
    const dist = Math.hypot(dx, dz);

    if (bo.hp <= 1 && dist < 18 && dist > 0.01) {
      // Huye herido en dirección opuesta
      bo.angle = Math.atan2(-dx, -dz);
      bo.x = clamp(bo.x + Math.sin(bo.angle) * bo.speed * 1.15 * dt, bo.baseX - 32, bo.baseX + 32);
      bo.z = clamp(bo.z + Math.cos(bo.angle) * bo.speed * 1.15 * dt, bo.baseZ - 32, bo.baseZ + 32);
    } else if (playing && !game.adminGod && dist < 1.8 && bo.hitCd <= 0) {
      bo.hitCd = 2.1;
      game.stats.health = clamp(game.stats.health - 8, 0, 100);
      game.damageFlash = 0.9;
      game.audio.playHurt();
      game.showToast("¡Un jabalí te embistió! (-8 Salud)");
    } else if (dist < 13 && dist > 1.9) {
      if (!bo.alerted) {
        bo.alerted = true;
        bo.alertTimer = 0.8;
        if (playing) {
          const pan = (dx * Math.cos(game.player.yaw) - dz * Math.sin(game.player.yaw)) / (dist || 1);
          game.audio.playTwigSnap(pan);
        }
      }
      bo.angle = Math.atan2(dx, dz);
      if (bo.alertTimer > 0) {
        bo.alertTimer = Math.max(0, bo.alertTimer - dt);
      } else {
        bo.x = clamp(bo.x + Math.sin(bo.angle) * bo.speed * 0.98 * dt, bo.baseX - 28, bo.baseX + 28);
        bo.z = clamp(bo.z + Math.cos(bo.angle) * bo.speed * 0.98 * dt, bo.baseZ - 28, bo.baseZ + 28);
      }
    } else {
      bo.alerted = false;
      bo.alertTimer = 0;
      bo.angle += Math.sin(game.simTime * 0.4 + bo.baseX) * 0.45 * dt;
      bo.x = clamp(bo.x + Math.sin(bo.angle) * bo.speed * 0.45 * dt, bo.baseX - 18, bo.baseX + 18);
      bo.z = clamp(bo.z + Math.cos(bo.angle) * bo.speed * 0.45 * dt, bo.baseZ - 18, bo.baseZ + 18);
    }
  }

  // 4. Tortugas de la playa (caminan lento)
  for (const tu of (game.turtles || [])) {
    if (!tu.alive) continue;
    if (Math.abs(tu.x - tu.baseX) > 12) tu.dir = tu.x > tu.baseX ? -1 : 1;
    tu.x = clamp(tu.x + tu.dir * tu.speed * dt, -280, 280);
  }

  // 5. Iguanas tropicales (toman el sol y escapan rápido si te acercas)
  for (const ig of (game.iguanas || [])) {
    if (!ig.alive) continue;
    const dx = ig.x - game.player.x;
    const dz = ig.z - game.player.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 6.2 && dist > 0.01) {
      ig.angle = Math.atan2(dx, dz);
      ig.x = clamp(ig.x + Math.sin(ig.angle) * ig.speed * dt, ig.baseX - 24, ig.baseX + 24);
      ig.z = clamp(ig.z + Math.cos(ig.angle) * ig.speed * dt, ig.baseZ - 24, ig.baseZ + 24);
    } else {
      ig.angle += Math.sin(game.simTime * 0.5 + ig.baseX) * 0.3 * dt;
    }
  }

  // 6. Monos tropicales (alarma orgánica ante jabalíes/acechador y tiran fruta)
  for (const mk of (game.monkeys || [])) {
    if (mk.callCd > 0) mk.callCd -= dt;
    mk.hopPhase += dt * 4.2;
    const dx = mk.x - game.player.x;
    const dz = mk.z - game.player.z;
    const dist = Math.hypot(dx, dz);
    if (playing && mk.callCd <= 0 && !game.underwater && dist < 42) {
      const boarNear = (game.boars || []).some((b) => b.alive && Math.hypot(b.x - mk.x, b.z - mk.z) < 11);
      const stalkerNear = (game.stalkers || []).some((s) => s.active && Math.hypot(s.x - mk.x, s.z - mk.z) < 16);
      if (boarNear || stalkerNear) {
        mk.callCd = 18 + Math.random() * 12;
        const pan = (dx * Math.cos(game.player.yaw) - dz * Math.sin(game.player.yaw)) / (dist || 1);
        game.audio.playMonkeyCall(pan);
      }
    }
    if (dist < 8.5 && dist > 0.01) {
      mk.angle = Math.atan2(dx, dz);
      mk.x = clamp(mk.x + Math.sin(mk.angle) * 3.4 * dt, mk.baseX - 28, mk.baseX + 28);
      mk.z = clamp(mk.z + Math.cos(mk.angle) * 3.4 * dt, mk.baseZ - 28, mk.baseZ + 28);
      if (playing && mk.callCd <= 0 && !game.underwater) {
        mk.callCd = 14 + Math.random() * 10;
        const pan = (dx * Math.cos(game.player.yaw) - dz * Math.sin(game.player.yaw)) / dist;
        game.audio.playMonkeyCall(pan);
        if (!mk.dropDone && Math.random() < 0.45) {
          mk.dropDone = true;
          game.pickups.push({
            id: `mkdrop_${Math.floor(mk.baseX)}_${Math.floor(mk.baseZ)}`,
            type: Math.random() < 0.55 ? "coco" : "leaf",
            x: mk.x,
            z: mk.z,
            rot: Math.random() * Math.PI * 2,
            collected: false
          });
          game.showToast("¡Un mono salió corriendo y tiró un recurso!");
        }
      }
    } else {
      mk.angle += Math.sin(game.simTime * 0.7 + mk.baseZ) * 0.6 * dt;
      mk.x = clamp(mk.x + Math.sin(mk.angle) * 0.9 * dt, mk.baseX - 10, mk.baseX + 10);
      mk.z = clamp(mk.z + Math.cos(mk.angle) * 0.9 * dt, mk.baseZ - 10, mk.baseZ + 10);
    }
  }

  // 7. Serpientes tropicales nocturnas (aviso sonoro previo antes de morder; huyen de antorcha)
  if (game.nightFactor > 0.4) {
    for (const sn of (game.snakes || [])) {
      if (sn.biteCd > 0) sn.biteCd -= dt;
      if (sn.hissCd > 0) sn.hissCd -= dt;
      const dx = game.player.x - sn.x;
      const dz = game.player.z - sn.z;
      const dist = Math.hypot(dx, dz);
      if (playing && !game.torchLit && dist < 4.2 && dist >= 1.1 && (sn.hissCd || 0) <= 0) {
        sn.hissCd = 7.5;
        const pan = (dx * Math.cos(game.player.yaw) - dz * Math.sin(game.player.yaw)) / (dist || 1);
        game.audio.playTwigSnap(pan);
        game.showToast("¡Siseo entre la hierba! Aléjate o enciende la antorcha (T).");
      }
      if (playing && !game.adminGod && !game.torchLit && dist < 1.0 && sn.biteCd <= 0) {
        sn.biteCd = 3.0;
        game.stats.health = clamp(game.stats.health - 5, 0, 100);
        if (Math.random() < 0.25 && game.woundTimer <= 0) game.woundTimer = 32;
        game.damageFlash = 0.85;
        game.audio.playHurt();
        game.showToast("¡Una serpiente te mordió en la oscuridad! Lleva una antorcha (T).");
      } else if (game.torchLit && dist < 6) {
        sn.angle = Math.atan2(-dx, -dz);
        sn.x = clamp(sn.x + Math.sin(sn.angle) * 1.6 * dt, sn.baseX - 10, sn.baseX + 10);
        sn.z = clamp(sn.z + Math.cos(sn.angle) * 1.6 * dt, sn.baseZ - 10, sn.baseZ + 10);
      }
    }
  }

  // 8. Peces en el arrecife (nadan en círculo)
  for (const fi of game.fishes) {
    if (fi.caught) continue;
    fi.angle += fi.speed * dt;
    fi.x = fi.cx + Math.cos(fi.angle) * fi.r;
    fi.z = fi.cz + Math.sin(fi.angle) * (fi.r * 0.72);
  }
}
