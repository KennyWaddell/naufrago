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
        // Huye herido en dirección opuesta al jugador (siempre lejos de la orilla)
        const awayAng = Math.atan2(-pdx, -pdz);
        sh.x = clamp(sh.x + Math.sin(awayAng) * 5.2 * dt, cxS - 26, cxS + 26);
        sh.z = clamp(sh.z + Math.cos(awayAng) * 5.2 * dt, Math.max(25, czS - 22), czS + 28);
        sh.angle = -awayAng;
      } else if (game.inWater && !onRaft && pDist < 18 && pDist > 0.01) {
        // Detecta al jugador en el agua profunda y se orienta hacia él
        const chaseAng = Math.atan2(pdx, pdz);
        sh.x = clamp(sh.x + Math.sin(chaseAng) * 3.1 * dt, cxS - 24, cxS + 24);
        sh.z = clamp(sh.z + Math.cos(chaseAng) * 3.1 * dt, Math.max(25, czS - 22), czS + 26);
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
        // Patrulla suave circular alrededor del arrecife profundo
        sh.angle += dt * 0.45;
        sh.x = cxS + Math.cos(sh.angle) * 9.0;
        sh.z = czS + Math.sin(sh.angle) * 8.0;
      }
    }
  }

  // 2. Cangrejos en la orilla (deambulan en 2D por la arena y orilla; huyen y pellizcan si te acercas)
  for (const cr of game.crabs) {
    if (cr.alive === false) continue;
    if (cr.pinchCd > 0) cr.pinchCd -= dt;
    if (cr.wanderTimer === undefined) {
      cr.wanderTimer = 1.2 + (cr.phase || 0);
      cr.angle = cr.dir > 0 ? 0 : Math.PI;
      cr.baseZ = cr.baseZ ?? cr.z;
    }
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
      cr.angle = Math.atan2(dx, dz);
      cr.dir = dx >= 0 ? 1 : -1;
      cr.x = clamp(cr.x + (dx / dist) * cr.speed * 2.1 * dt, -52, 52);
      cr.z = clamp(cr.z + (dz / dist) * cr.speed * 1.4 * dt, 3.8, 8.2);
    } else {
      cr.wanderTimer -= dt;
      if (cr.wanderTimer <= 0) {
        if (cr.pauseTimer > 0) {
          cr.pauseTimer = 0;
          cr.wanderTimer = 2.0 + Math.random() * 2.5;
          cr.angle = Math.random() * Math.PI * 2;
        } else {
          cr.pauseTimer = 0.8 + Math.random() * 1.4;
          cr.wanderTimer = cr.pauseTimer;
        }
      }
      if ((cr.pauseTimer || 0) <= 0) {
        const vx = Math.sin(cr.angle) * cr.speed * 0.72;
        const vz = Math.cos(cr.angle) * cr.speed * 0.58;
        cr.dir = vx >= 0 ? 1 : -1;
        cr.x = clamp(cr.x + vx * dt, cr.baseX - 8.5, cr.baseX + 8.5);
        cr.z = clamp(cr.z + vz * dt, 4.0, 8.0);
        if (Math.abs(cr.x - cr.baseX) > 8.2 || cr.z <= 4.1 || cr.z >= 7.9) {
          cr.angle += Math.PI * 0.85;
        }
      }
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
      // Huye herido en dirección opuesta (nunca invade la playa z > -24)
      bo.angle = Math.atan2(-dx, -dz);
      bo.x = clamp(bo.x + Math.sin(bo.angle) * bo.speed * 1.15 * dt, bo.baseX - 32, bo.baseX + 32);
      bo.z = clamp(bo.z + Math.cos(bo.angle) * bo.speed * 1.15 * dt, bo.baseZ - 32, Math.min(-24, bo.baseZ + 32));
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
        bo.z = clamp(bo.z + Math.cos(bo.angle) * bo.speed * 0.98 * dt, bo.baseZ - 28, Math.min(-24, bo.baseZ + 28));
      }
    } else {
      bo.alerted = false;
      bo.alertTimer = 0;
      bo.angle += Math.sin(game.simTime * 0.4 + bo.baseX) * 0.45 * dt;
      bo.x = clamp(bo.x + Math.sin(bo.angle) * bo.speed * 0.45 * dt, bo.baseX - 18, bo.baseX + 18);
      bo.z = clamp(bo.z + Math.cos(bo.angle) * bo.speed * 0.45 * dt, bo.baseZ - 18, Math.min(-24, bo.baseZ + 18));
    }
  }

  // 4. Tortugas de la playa (paseo costero 2D entre arena y espuma con pausas)
  for (const tu of (game.turtles || [])) {
    if (!tu.alive) continue;
    if (tu.wanderTimer === undefined) {
      tu.wanderTimer = 2.0 + Math.abs(tu.baseX % 3);
      tu.angle = tu.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      tu.pauseTimer = 0;
    }
    tu.wanderTimer -= dt;
    if (tu.wanderTimer <= 0) {
      if (tu.pauseTimer > 0) {
        tu.pauseTimer = 0;
        tu.wanderTimer = 3.2 + Math.random() * 4.0;
        tu.angle = (Math.random() - 0.5) * Math.PI * 2;
      } else {
        tu.pauseTimer = 1.6 + Math.random() * 2.4;
        tu.wanderTimer = tu.pauseTimer;
      }
    }
    if ((tu.pauseTimer || 0) <= 0) {
      const vx = Math.sin(tu.angle) * tu.speed;
      const vz = Math.cos(tu.angle) * tu.speed * 0.72;
      tu.x = clamp(tu.x + vx * dt, tu.baseX - 14, tu.baseX + 14);
      tu.z = clamp(tu.z + vz * dt, 1.5, 7.6);
      if (Math.abs(tu.x - tu.baseX) > 13.5 || tu.z <= 1.6 || tu.z >= 7.5) {
        tu.angle += Math.PI * 0.8;
      }
      tu.dir = vx >= 0 ? 1 : -1;
    }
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
