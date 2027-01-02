import { CONFIG, STATES } from "./config.js";
import { clamp, normalize3, mat4LookAt, mat4Multiply, mat4SetTRS, getTerrainHeight } from "./math.js";

// Renderizador WebGL 1.0 modular (frustum culling + batching de recursos por tipo)
export function renderWorldView(game) {
  const gl = game.gl;
  game.trisDrawn = 0;
  game.updateDayNightLighting();

  gl.clearColor(game.skyColor[0], game.skyColor[1], game.skyColor[2], 1.0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  // Cámara
  let camX, camY, camZ, lookX, lookY, lookZ;
  if (game.state === STATES.PROLOGUE) {
    const sway = Math.sin(game.simTime * 0.15) * 0.12;
    camX = -1.5;
    camZ = 6.2;
    camY = getTerrainHeight(camX, camZ) + CONFIG.eyeHeight;
    lookX = camX + Math.sin(sway) * 5;
    lookY = camY - 0.1;
    lookZ = camZ - 10;
  } else {
    camX = game.player.x;
    camZ = game.player.z;
    const baseH = game.adminFly ? game.flyY : (game.inWater ? game.swimY : getTerrainHeight(camX, camZ));
    camY = baseH + (game.adminFly ? 0 : (game.inWater ? 0.2 : game.currentEyeHeight));
    const cp = Math.cos(game.player.pitch);
    lookX = camX - Math.sin(game.player.yaw) * cp * 8;
    lookY = camY + Math.sin(game.player.pitch) * 8;
    lookZ = camZ - Math.cos(game.player.yaw) * cp * 8;
  }

  const isSubmerged = game.state !== STATES.PROLOGUE && camY < 0.0;
  const activeFogNear = isSubmerged ? 2.0 : (game.weather === "Niebla densa" ? 8.0 : CONFIG.fogNear);
  const qPre = CONFIG.quality[game.quality] || CONFIG.quality.normal;
  const activeFogFar = isSubmerged ? 28.0 : (game.weather === "Niebla densa" ? 44.0 : qPre.fogFar);
  if (isSubmerged) {
    game.fogColor[0] = 0.06; game.fogColor[1] = 0.34; game.fogColor[2] = 0.42;
    game.skyHorizon[0] = 0.06; game.skyHorizon[1] = 0.34; game.skyHorizon[2] = 0.42;
    game.skyZenith[0] = 0.03; game.skyZenith[1] = 0.19; game.skyZenith[2] = 0.28;
  }

  mat4LookAt(game.viewMat, camX, camY, camZ, lookX, lookY, lookZ);
  mat4Multiply(game.viewProjMat, game.projMat, game.viewMat);

  // Base ortonormal de la cámara (para cielo atmosférico y frustum culling)
  game.camPosVec[0] = camX; game.camPosVec[1] = camY; game.camPosVec[2] = camZ;
  normalize3(game.camFwdVec, lookX - camX, lookY - camY, lookZ - camZ);
  const fwdX = -Math.sin(game.player.yaw);
  const fwdZ = -Math.cos(game.player.yaw);
  const inView = (wx, wz, maxDist, pad = 6.0) => {
    const dx = wx - camX;
    const dz = wz - camZ;
    if (dx * dx + dz * dz > maxDist * maxDist) return false;
    if (game.state === STATES.PROLOGUE) return true;
    return (dx * fwdX + dz * fwdZ) > -pad;
  };
  normalize3(game.camRightVec, -game.camFwdVec[2], 0, game.camFwdVec[0]);
  normalize3(
    game.camUpVec,
    game.camRightVec[1] * game.camFwdVec[2] - game.camRightVec[2] * game.camFwdVec[1],
    game.camRightVec[2] * game.camFwdVec[0] - game.camRightVec[0] * game.camFwdVec[2],
    game.camRightVec[0] * game.camFwdVec[1] - game.camRightVec[1] * game.camFwdVec[0]
  );

  const q = CONFIG.quality[game.quality] || CONFIG.quality.normal;

  // 0. Cielo atmosférico con gradiente + disco solar/lunar
  gl.depthMask(false);
  gl.disable(gl.DEPTH_TEST);
  gl.useProgram(game.progSky);
  gl.uniform3fv(game.locSky.uCamFwd, game.camFwdVec);
  gl.uniform3fv(game.locSky.uCamRight, game.camRightVec);
  gl.uniform3fv(game.locSky.uCamUp, game.camUpVec);
  gl.uniform1f(game.locSky.uTanHalfFov, Math.tan((game.currentFov || CONFIG.fovRad) * 0.5));
  gl.uniform1f(game.locSky.uAspect, game.canvas.width / Math.max(1, game.canvas.height));
  gl.uniform3fv(game.locSky.uSunDir, game.sunDir);
  gl.uniform3fv(game.locSky.uSkyZenith, game.skyZenith);
  gl.uniform3fv(game.locSky.uSkyHorizon, game.skyHorizon);
  gl.uniform3fv(game.locSky.uSunGlowColor, game.sunGlowColor);
  gl.uniform1f(game.locSky.uSunVis, game.sunVis);
  gl.uniform1f(game.locSky.uSkyFX, q.skyFX);
  gl.uniform1f(game.locSky.uTime, game.simTime);
  gl.bindBuffer(gl.ARRAY_BUFFER, game.meshes.skyQuad.buffer);
  if (game.locLit.aNormal >= 0) gl.disableVertexAttribArray(game.locLit.aNormal);
  if (game.locLit.aColor >= 0) gl.disableVertexAttribArray(game.locLit.aColor);
  gl.enableVertexAttribArray(game.locSky.aPos);
  gl.vertexAttribPointer(game.locSky.aPos, 2, gl.FLOAT, false, 8, 0);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, game.meshes.skyQuad.vertexCount);
  gl.enable(gl.DEPTH_TEST);
  gl.depthMask(true);

  const fireIntensity = game.flags.campfireLit
    ? 0.9 + Math.sin(game.simTime * 11.3) * 0.15 + Math.cos(game.simTime * 7.1) * 0.1
    : 0;

  // Antorcha móvil del jugador
  const torchIntensity = game.torchLit
    ? 0.95 + Math.sin(game.simTime * 14.0) * 0.12
    : 0;
  game.torchWorldPos[0] = camX - Math.sin(game.player.yaw) * 0.65;
  game.torchWorldPos[1] = camY - 0.15;
  game.torchWorldPos[2] = camZ - Math.cos(game.player.yaw) * 0.65;

  const windStrength = game.weather === "Tormenta" ? 2.1 : (game.weather === "Lluvia" ? 1.45 : (game.weather === "Nublado" ? 1.0 : 0.72));

  // Textura procedural en unidad 0
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, game.detailTex);

  // 1. Escena estática + estructuras + recolectables
  gl.useProgram(game.progLit);
  gl.uniformMatrix4fv(game.locLit.uViewProj, false, game.viewProjMat);
  gl.uniformMatrix4fv(game.locLit.uModel, false, game.identityMat);
  gl.uniform1f(game.locLit.uTime, game.simTime);
  gl.uniform1f(game.locLit.uWindStrength, windStrength);
  gl.uniform3fv(game.locLit.uSunDir, game.sunDir);
  gl.uniform3fv(game.locLit.uSunColor, game.sunColor);
  gl.uniform3fv(game.locLit.uHemiSky, game.hemiSky);
  gl.uniform3fv(game.locLit.uHemiGround, game.hemiGround);
  gl.uniform3fv(game.locLit.uFirePos, game.fireWorldPos);
  gl.uniform1f(game.locLit.uFireIntensity, fireIntensity);
  gl.uniform3fv(game.locLit.uTorchPos, game.torchWorldPos);
  gl.uniform1f(game.locLit.uTorchIntensity, torchIntensity);
  gl.uniform3fv(game.locLit.uCamPos, game.camPosVec);
  gl.uniform1i(game.locLit.uDetailTex, 0);
  gl.uniform1f(game.locLit.uDetailStrength, q.detail);
  gl.uniform1f(game.locLit.uUltraFX, q.ultraFX);
  gl.uniform3fv(game.locLit.uFogColor, game.fogColor);
  gl.uniform1f(game.locLit.uFogNear, activeFogNear);
  gl.uniform1f(game.locLit.uFogFar, activeFogFar);

  game.bindLitMesh(game.meshes.world);
  gl.drawArrays(gl.TRIANGLES, 0, game.meshes.world.vertexCount);
  game.trisDrawn += game.meshes.world.triCount;

  // Vegetación extra densa sectorizada (4×2) con culling espacial por distancia/vista
  if (q.shadows > 0.01 && game.meshes.foliageExtraSectors) {
    const foliageMaxDist = Math.min(250, q.fogFar + 30);
    for (const sec of game.meshes.foliageExtraSectors) {
      const sdx = sec.cx - camX;
      const sdz = sec.cz - camZ;
      const sdist = Math.hypot(sdx, sdz);
      if (sdist > foliageMaxDist) continue;
      if (sdist > Math.min(115, q.fogFar * 0.75) && (sdx * game.camFwdVec[0] + sdz * game.camFwdVec[2]) < -75) continue;
      game.bindLitMesh(sec.mesh);
      gl.drawArrays(gl.TRIANGLES, 0, sec.mesh.vertexCount);
      game.trisDrawn += sec.mesh.triCount;
    }
  }

  // Arroyo de agua dulce (estático, sin parpadeo ni z-fighting)
  game.bindLitMesh(game.meshes.stream);
  gl.drawArrays(gl.TRIANGLES, 0, game.meshes.stream.vertexCount);
  game.trisDrawn += game.meshes.stream.triCount;

  // Etapas construidas de la fogata (trasladadas si el jugador la colocó en otro sitio)
  if (game.campfireStage > 0) {
    const fdx = game.campfirePos[0] - CONFIG.campfirePos[0];
    const fdz = game.campfirePos[1] - CONFIG.campfirePos[1];
    const fdy = getTerrainHeight(game.campfirePos[0], game.campfirePos[1]) - getTerrainHeight(CONFIG.campfirePos[0], CONFIG.campfirePos[1]);
    mat4SetTRS(game.modelMat, fdx, fdy, fdz, 1, 1, 1, 0);
    gl.uniformMatrix4fv(game.locLit.uModel, false, game.modelMat);
    for (let i = 0; i < game.campfireStage; i++) {
      const m = game.meshes.fireStages[i];
      if (!m) continue;
      game.bindLitMesh(m);
      gl.drawArrays(gl.TRIANGLES, 0, m.vertexCount);
      game.trisDrawn += m.triCount;
    }
    gl.uniformMatrix4fv(game.locLit.uModel, false, game.identityMat);
  }

  // Filtro de agua junto al arroyo (oculto hasta tener todos los materiales; crece en 4 etapas)
  const canBuildFilter = (game.inventory.wood || 0) >= 2 && (game.inventory.stone || 0) >= 2 && (game.inventory.charcoal || 0) >= 1;
  if (!game.waterFilterBuilt && (game.waterFilterStage > 0 || canBuildFilter)) {
    game.bindLitMesh(game.meshes.waterFilterGhost);
    gl.drawArrays(gl.TRIANGLES, 0, game.meshes.waterFilterGhost.vertexCount);
    game.trisDrawn += game.meshes.waterFilterGhost.triCount;
  }
  for (let i = 0; i < Math.min(game.waterFilterStage, game.meshes.waterFilterStages.length); i++) {
    const m = game.meshes.waterFilterStages[i];
    game.bindLitMesh(m);
    gl.drawArrays(gl.TRIANGLES, 0, m.vertexCount);
    game.trisDrawn += m.triCount;
  }
  if (game.meshes.solarStillStages) {
    for (let i = 0; i < Math.min(game.solarStillStage || 0, game.meshes.solarStillStages.length); i++) {
      const sm = game.meshes.solarStillStages[i];
      game.bindLitMesh(sm);
      gl.drawArrays(gl.TRIANGLES, 0, sm.vertexCount);
      game.trisDrawn += sm.triCount;
    }
  }
  if (game.meshes.rainCatcherStages) {
    if ((game.rainCatcherStage || 0) === 0 && game.meshes.rainCatcherGhost) {
      game.bindLitMesh(game.meshes.rainCatcherGhost);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.rainCatcherGhost.vertexCount);
      game.trisDrawn += game.meshes.rainCatcherGhost.triCount;
    }
    for (let i = 0; i < Math.min(game.rainCatcherStage || 0, game.meshes.rainCatcherStages.length); i++) {
      const rm = game.meshes.rainCatcherStages[i];
      game.bindLitMesh(rm);
      gl.drawArrays(gl.TRIANGLES, 0, rm.vertexCount);
      game.trisDrawn += rm.triCount;
    }
    if ((game.rainCatcherStage || 0) >= 2 && (game.rainCatcherFill || 0) >= 20 && game.meshes.rainCatcherWater) {
      game.bindLitMesh(game.meshes.rainCatcherWater);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.rainCatcherWater.vertexCount);
      game.trisDrawn += game.meshes.rainCatcherWater.triCount;
    }
  }
  if (game.meshes.fishTrapStages) {
    if ((game.fishTrapStage || 0) === 0 && game.meshes.fishTrapGhost) {
      game.bindLitMesh(game.meshes.fishTrapGhost);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.fishTrapGhost.vertexCount);
      game.trisDrawn += game.meshes.fishTrapGhost.triCount;
    }
    for (let i = 0; i < Math.min(game.fishTrapStage || 0, game.meshes.fishTrapStages.length); i++) {
      const fm = game.meshes.fishTrapStages[i];
      game.bindLitMesh(fm);
      gl.drawArrays(gl.TRIANGLES, 0, fm.vertexCount);
      game.trisDrawn += fm.triCount;
    }
  }

  // Guía + 8 etapas visuales de la cabaña grande (trasladada si se colocó en otro sitio)
  const cdx = game.cabinPos[0] - CONFIG.cabinPos[0];
  const cdz = game.cabinPos[1] - CONFIG.cabinPos[1];
  const cdy = getTerrainHeight(game.cabinPos[0], game.cabinPos[1]) - getTerrainHeight(CONFIG.cabinPos[0], CONFIG.cabinPos[1]);
  mat4SetTRS(game.modelMat, cdx, cdy, cdz, 1, 1, 1, 0);
  gl.uniformMatrix4fv(game.locLit.uModel, false, game.modelMat);
  const cabinUnlockedRender = game.cabinBuilt || game.cabinStage > 0 || (game.flags.shelterBuilt && (game.inventory.wood || 0) >= 4);
  if (!game.cabinBuilt && cabinUnlockedRender) {
    game.bindLitMesh(game.meshes.cabinGhost);
    gl.drawArrays(gl.TRIANGLES, 0, game.meshes.cabinGhost.vertexCount);
    game.trisDrawn += game.meshes.cabinGhost.triCount;
  }
  const showCabStages = game.cabinBuilt ? 8 : Math.min(game.cabinStage, game.meshes.cabinStages.length);
  for (let i = 0; i < showCabStages; i++) {
    const m = game.meshes.cabinStages[i];
    game.bindLitMesh(m);
    gl.drawArrays(gl.TRIANGLES, 0, m.vertexCount);
    game.trisDrawn += m.triCount;
  }
  if (game.meshes.chestStages) {
    const chdy = getTerrainHeight(game.cabinPos[0] + 2.9, game.cabinPos[1] + 2.2)
      - getTerrainHeight(CONFIG.cabinPos[0] + 2.9, CONFIG.cabinPos[1] + 2.2);
    mat4SetTRS(game.modelMat, cdx, chdy, cdz, 1, 1, 1, 0);
    gl.uniformMatrix4fv(game.locLit.uModel, false, game.modelMat);
    if ((game.chestStage || 0) === 0 && (game.cabinBuilt || game.flags.shelterBuilt) && game.meshes.chestGhost) {
      game.bindLitMesh(game.meshes.chestGhost);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.chestGhost.vertexCount);
      game.trisDrawn += game.meshes.chestGhost.triCount;
    }
    for (let i = 0; i < Math.min(game.chestStage || 0, game.meshes.chestStages.length); i++) {
      const cm = game.meshes.chestStages[i];
      game.bindLitMesh(cm);
      gl.drawArrays(gl.TRIANGLES, 0, cm.vertexCount);
      game.trisDrawn += cm.triCount;
    }
  }
  gl.uniformMatrix4fv(game.locLit.uModel, false, game.identityMat);
  if (game.cabinBuilt) {
    const [cabX, cabZ] = game.cabinPos;
    const cabY = getTerrainHeight(cabX, cabZ);
    mat4SetTRS(game.modelMat, cabX - 0.74, cabY + 0.22, cabZ + 2.55, 1, 1, 1, game.cabinDoorAngle);
    gl.uniformMatrix4fv(game.locLit.uModel, false, game.modelMat);
    game.bindLitMesh(game.meshes.cabinDoor);
    gl.drawArrays(gl.TRIANGLES, 0, game.meshes.cabinDoor.vertexCount);
    game.trisDrawn += game.meshes.cabinDoor.triCount;
    const [ox, oz] = CONFIG.cabinPos;
    if (game.cabinWinStage > 0 || game.cabinStoveStage > 0) {
      mat4SetTRS(game.modelMat, cabX - ox, cabY - getTerrainHeight(ox, oz), cabZ - oz, 1, 1, 1, 0);
      gl.uniformMatrix4fv(game.locLit.uModel, false, game.modelMat);
      for (let i = 0; i < Math.min(game.cabinWinStage || 0, game.meshes.cabinWinStages.length); i++) {
        const wm = game.meshes.cabinWinStages[i];
        game.bindLitMesh(wm);
        gl.drawArrays(gl.TRIANGLES, 0, wm.vertexCount);
        game.trisDrawn += wm.triCount;
      }
      for (let i = 0; i < Math.min(game.cabinStoveStage || 0, game.meshes.cabinStoveStages.length); i++) {
        const sm = game.meshes.cabinStoveStages[i];
        game.bindLitMesh(sm);
        gl.drawArrays(gl.TRIANGLES, 0, sm.vertexCount);
        game.trisDrawn += sm.triCount;
      }
      if (game.cabinStoveStage >= 3 && (game.cabinStoveFuel || 0) > 0 && game.meshes.cabinStoveEmbers) {
        game.bindLitMesh(game.meshes.cabinStoveEmbers);
        gl.drawArrays(gl.TRIANGLES, 0, game.meshes.cabinStoveEmbers.vertexCount);
        game.trisDrawn += game.meshes.cabinStoveEmbers.triCount;
      }
    }
    gl.uniformMatrix4fv(game.locLit.uModel, false, game.identityMat);
  }

  // Barco destrozado en el horizonte (escalado 1.95x alrededor de su centro)
  const [wkx, wkz] = CONFIG.wreckPos;
  const wkS = 1.95;
  mat4SetTRS(game.modelMat, wkx * (1 - wkS), 0, wkz * (1 - wkS), wkS, wkS, wkS, 0);
  gl.uniformMatrix4fv(game.locLit.uModel, false, game.modelMat);
  game.bindLitMesh(game.meshes.wreck);
  gl.drawArrays(gl.TRIANGLES, 0, game.meshes.wreck.vertexCount);
  game.trisDrawn += game.meshes.wreck.triCount;
  gl.uniformMatrix4fv(game.locLit.uModel, false, game.identityMat);

  // Peces nadando en el arrecife y mar abierto (4 especies)
  for (const fi of game.fishes) {
    if (fi.caught) continue;
    const fm = fi.species === 3 ? game.meshes.fishTuna : (fi.species === 2 ? game.meshes.fishCoral : (fi.species === 1 ? game.meshes.fishBlue : game.meshes.fish));
    game.bindLitMesh(fm);
    mat4SetTRS(game.modelMat, fi.x, fi.y, fi.z, 1, 1, 1, -fi.angle);
    gl.uniformMatrix4fv(game.locLit.uModel, false, game.modelMat);
    gl.drawArrays(gl.TRIANGLES, 0, fm.vertexCount);
    game.trisDrawn += fm.triCount;
  }
  gl.uniformMatrix4fv(game.locLit.uModel, false, game.identityMat);

  // Guía + etapas construidas del refugio (trasladable libremente con B)
  const shDx = game.shelterPos[0] - CONFIG.shelterPos[0];
  const shDz = game.shelterPos[1] - CONFIG.shelterPos[1];
  const shDy = getTerrainHeight(game.shelterPos[0], game.shelterPos[1]) - getTerrainHeight(CONFIG.shelterPos[0], CONFIG.shelterPos[1]);
  mat4SetTRS(game.modelMat, shDx, shDy, shDz, 1, 1, 1, 0);
  gl.uniformMatrix4fv(game.locLit.uModel, false, game.modelMat);
  if (!game.flags.shelterBuilt) {
    game.bindLitMesh(game.meshes.shelterGhost);
    gl.drawArrays(gl.TRIANGLES, 0, game.meshes.shelterGhost.vertexCount);
    game.trisDrawn += game.meshes.shelterGhost.triCount;
  }
  for (let i = 0; i < game.shelterStage; i++) {
    const m = game.meshes.shelterStages[i];
    if (!m) continue;
    game.bindLitMesh(m);
    gl.drawArrays(gl.TRIANGLES, 0, m.vertexCount);
    game.trisDrawn += m.triCount;
  }
  gl.uniformMatrix4fv(game.locLit.uModel, false, game.identityMat);

  // Batching por tipo + frustum culling: enlaza cada malla de recurso una sola vez por fotograma
  const pickupGroups = Object.create(null);
  for (const p of game.pickups) {
    if (p.collected || !inView(p.x, p.z, 92, 5.0)) continue;
    let list = pickupGroups[p.type];
    if (!list) { list = []; pickupGroups[p.type] = list; }
    list.push(p);
  }
  for (const type in pickupGroups) {
    const mesh = game.meshes[type];
    if (!mesh) continue;
    game.bindLitMesh(mesh);
    const list = pickupGroups[type];
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const py = getTerrainHeight(p.x, p.z);
      mat4SetTRS(game.modelMat, p.x, py, p.z, 1, 1, 1, p.rot);
      gl.uniformMatrix4fv(game.locLit.uModel, false, game.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.vertexCount);
      game.trisDrawn += mesh.triCount;
    }
  }

  // Ahumador (sigue dinámicamente a la fogata), huerto básico y balizas de ruta
  gl.uniformMatrix4fv(game.locLit.uModel, false, game.identityMat);
  if (game.smokerBuilt) {
    const smDx = game.campfirePos[0] - CONFIG.campfirePos[0];
    const smDz = game.campfirePos[1] - CONFIG.campfirePos[1];
    const smDy = getTerrainHeight(game.campfirePos[0] + 2.2, game.campfirePos[1]) - getTerrainHeight(CONFIG.smokerPos[0], CONFIG.smokerPos[1]);
    mat4SetTRS(game.modelMat, smDx, smDy, smDz, 1, 1, 1, 0);
    gl.uniformMatrix4fv(game.locLit.uModel, false, game.modelMat);
    game.bindLitMesh(game.meshes.smoker);
    gl.drawArrays(gl.TRIANGLES, 0, game.meshes.smoker.vertexCount);
    game.trisDrawn += game.meshes.smoker.triCount;
    gl.uniformMatrix4fv(game.locLit.uModel, false, game.identityMat);
  }
  if (game.windbreakBuilt) {
    const wbDx = game.campfirePos[0] - CONFIG.campfirePos[0];
    const wbDz = game.campfirePos[1] - CONFIG.campfirePos[1];
    const wbDy = getTerrainHeight(game.campfirePos[0], game.campfirePos[1]) - getTerrainHeight(CONFIG.campfirePos[0], CONFIG.campfirePos[1]);
    mat4SetTRS(game.modelMat, wbDx, wbDy, wbDz, 1, 1, 1, 0);
    gl.uniformMatrix4fv(game.locLit.uModel, false, game.modelMat);
    game.bindLitMesh(game.meshes.windbreak);
    gl.drawArrays(gl.TRIANGLES, 0, game.meshes.windbreak.vertexCount);
    game.trisDrawn += game.meshes.windbreak.triCount;
    gl.uniformMatrix4fv(game.locLit.uModel, false, game.identityMat);
  }
  if (game.gardenStage >= 1) {
    game.bindLitMesh(game.meshes.garden1);
    gl.drawArrays(gl.TRIANGLES, 0, game.meshes.garden1.vertexCount);
    game.trisDrawn += game.meshes.garden1.triCount;
  }
  if (game.gardenStage >= 2) {
    game.bindLitMesh(game.meshes.garden2);
    gl.drawArrays(gl.TRIANGLES, 0, game.meshes.garden2.vertexCount);
    game.trisDrawn += game.meshes.garden2.triCount;
  }
  if (game.gardenStage >= 3) {
    game.bindLitMesh(game.meshes.garden3);
    gl.drawArrays(gl.TRIANGLES, 0, game.meshes.garden3.vertexCount);
    game.trisDrawn += game.meshes.garden3.triCount;
  }
  if (game.cairns && game.cairns.length > 0) {
    game.bindLitMesh(game.meshes.cairn);
    for (const cn of game.cairns) {
      const cy = getTerrainHeight(cn.x, cn.z);
      mat4SetTRS(game.modelMat, cn.x, cy, cn.z, 1, 1, 1, 0);
      gl.uniformMatrix4fv(game.locLit.uModel, false, game.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.cairn.vertexCount);
      game.trisDrawn += game.meshes.cairn.triCount;
    }
    gl.uniformMatrix4fv(game.locLit.uModel, false, game.identityMat);
  }

  // Cocos visibles en lo alto de las palmeras
  game.bindLitMesh(game.meshes.coco);
  for (const pm of game.palmTrees) {
    for (let i = 0; i < pm.cocosLeft; i++) {
      const ox = i === 0 ? 0.25 : -0.25;
      const oz = i === 0 ? 0.18 : -0.18;
      mat4SetTRS(game.modelMat, pm.topX + ox, pm.topY, pm.topZ + oz, 1, 1, 1, i * 1.4);
      gl.uniformMatrix4fv(game.locLit.uModel, false, game.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.coco.vertexCount);
      game.trisDrawn += game.meshes.coco.triCount;
    }
  }

  // Cangrejos en la orilla
  game.bindLitMesh(game.meshes.crab);
  for (const cr of game.crabs) {
    if (cr.alive === false || !inView(cr.x, cr.z, 90, 4.0)) continue;
    const cy = getTerrainHeight(cr.x, cr.z);
    const bob = Math.sin(game.simTime * 10 + cr.phase) * 0.02;
    mat4SetTRS(game.modelMat, cr.x, cy + bob, cr.z, 1, 1, 1, cr.angle ?? (cr.dir > 0 ? 0 : Math.PI));
    gl.uniformMatrix4fv(game.locLit.uModel, false, game.modelMat);
    gl.drawArrays(gl.TRIANGLES, 0, game.meshes.crab.vertexCount);
    game.trisDrawn += game.meshes.crab.triCount;
  }

  // Jabalíes de la selva
  game.bindLitMesh(game.meshes.boar);
  for (const bo of (game.boars || [])) {
    if (!bo.alive || !inView(bo.x, bo.z, 120, 6.0)) continue;
    const by = getTerrainHeight(bo.x, bo.z);
    mat4SetTRS(game.modelMat, bo.x, by, bo.z, 1, 1, 1, bo.angle);
    gl.uniformMatrix4fv(game.locLit.uModel, false, game.modelMat);
    gl.drawArrays(gl.TRIANGLES, 0, game.meshes.boar.vertexCount);
    game.trisDrawn += game.meshes.boar.triCount;
  }

  // Reset obligatorio de uModel tras jabalíes antes de dibujar el toldo solar
  gl.uniformMatrix4fv(game.locLit.uModel, false, game.identityMat);

  // Toldo abierto solar (4 etapas visuales, trasladado si se colocó en otro sitio)
  const cnxD = game.canopyPos[0] - CONFIG.canopyPos[0];
  const cnzD = game.canopyPos[1] - CONFIG.canopyPos[1];
  const cnyD = getTerrainHeight(game.canopyPos[0], game.canopyPos[1]) - getTerrainHeight(CONFIG.canopyPos[0], CONFIG.canopyPos[1]);
  mat4SetTRS(game.modelMat, cnxD, cnyD, cnzD, 1, 1, 1, 0);
  gl.uniformMatrix4fv(game.locLit.uModel, false, game.modelMat);
  if (!game.canopyBuilt) {
    game.bindLitMesh(game.meshes.canopyGhost);
    gl.drawArrays(gl.TRIANGLES, 0, game.meshes.canopyGhost.vertexCount);
    game.trisDrawn += game.meshes.canopyGhost.triCount;
  }
  for (let i = 0; i < Math.min(game.canopyStage, game.meshes.canopyStages.length); i++) {
    const m = game.meshes.canopyStages[i];
    game.bindLitMesh(m);
    gl.drawArrays(gl.TRIANGLES, 0, m.vertexCount);
    game.trisDrawn += m.triCount;
  }
  gl.uniformMatrix4fv(game.locLit.uModel, false, game.identityMat);

  // Serpientes tropicales nocturnas
  if (game.nightFactor > 0.4) {
    game.bindLitMesh(game.meshes.snake);
    for (const sn of (game.snakes || [])) {
      if (!inView(sn.x, sn.z, 65, 4.0)) continue;
      const sy = getTerrainHeight(sn.x, sn.z);
      mat4SetTRS(game.modelMat, sn.x, sy, sn.z, 1, 1, 1, sn.angle);
      gl.uniformMatrix4fv(game.locLit.uModel, false, game.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.snake.vertexCount);
      game.trisDrawn += game.meshes.snake.triCount;
    }
    gl.uniformMatrix4fv(game.locLit.uModel, false, game.identityMat);
  }

  // Tortugas de la playa
  game.bindLitMesh(game.meshes.turtle);
  for (const tu of (game.turtles || [])) {
    if (!tu.alive || !inView(tu.x, tu.z, 100, 5.0)) continue;
    const ty = getTerrainHeight(tu.x, tu.z);
    mat4SetTRS(game.modelMat, tu.x, ty, tu.z, 1, 1, 1, tu.angle ?? (tu.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5));
    gl.uniformMatrix4fv(game.locLit.uModel, false, game.modelMat);
    gl.drawArrays(gl.TRIANGLES, 0, game.meshes.turtle.vertexCount);
    game.trisDrawn += game.meshes.turtle.triCount;
  }

  // Tiburón de arrecife patrullando junto a la batería hundida
  if (game.shark && game.shark.respawnTimer <= 0 && game.meshes.shark && Math.hypot(game.shark.x - camX, game.shark.z - camZ) < 110) {
    const shY = -0.35 + Math.sin(game.simTime * 2.2) * 0.08;
    game.bindLitMesh(game.meshes.shark);
    mat4SetTRS(game.modelMat, game.shark.x, shY, game.shark.z, 1, 1, 1, -game.shark.angle);
    gl.uniformMatrix4fv(game.locLit.uModel, false, game.modelMat);
    gl.drawArrays(gl.TRIANGLES, 0, game.meshes.shark.vertexCount);
    game.trisDrawn += game.meshes.shark.triCount;
  }

  // Iguanas tropicales
  game.bindLitMesh(game.meshes.iguana);
  for (const ig of (game.iguanas || [])) {
    if (!ig.alive || !inView(ig.x, ig.z, 95, 5.0)) continue;
    const iy = getTerrainHeight(ig.x, ig.z);
    mat4SetTRS(game.modelMat, ig.x, iy, ig.z, 1, 1, 1, ig.angle);
    gl.uniformMatrix4fv(game.locLit.uModel, false, game.modelMat);
    gl.drawArrays(gl.TRIANGLES, 0, game.meshes.iguana.vertexCount);
    game.trisDrawn += game.meshes.iguana.triCount;
  }

  // Monos tropicales (saltito animado)
  game.bindLitMesh(game.meshes.monkey);
  for (const mk of (game.monkeys || [])) {
    if (!inView(mk.x, mk.z, 105, 5.0)) continue;
    const my = getTerrainHeight(mk.x, mk.z) + Math.abs(Math.sin(mk.hopPhase)) * 0.14;
    mat4SetTRS(game.modelMat, mk.x, my, mk.z, 1, 1, 1, mk.angle);
    gl.uniformMatrix4fv(game.locLit.uModel, false, game.modelMat);
    gl.drawArrays(gl.TRIANGLES, 0, game.meshes.monkey.vertexCount);
    game.trisDrawn += game.meshes.monkey.triCount;
  }
  gl.uniformMatrix4fv(game.locLit.uModel, false, game.identityMat);

  // Cueva / abrigo natural norte (frustum + distance culling > 120 m)
  if (game.meshes.caveMesh && inView(CONFIG.cavePos[0], CONFIG.cavePos[1], 120, 10.0)) {
    gl.uniformMatrix4fv(game.locLit.uModel, false, game.identityMat);
    game.bindLitMesh(game.meshes.caveMesh);
    gl.drawArrays(gl.TRIANGLES, 0, game.meshes.caveMesh.vertexCount);
    game.trisDrawn += game.meshes.caveMesh.triCount;
  }

  // Balsa improvisada bajo el jugador al navegar en superficie
  if (game.meshes.raftMesh && game.inWater && !game.underwater && (game.inventory.raft || 0) > 0) {
    const tideRaft = Math.sin((game.minutes / 1440) * Math.PI * 4) * 0.32;
    mat4SetTRS(game.modelMat, game.player.x, tideRaft - 0.05, game.player.z, 1, 1, 1, game.player.yaw);
    gl.uniformMatrix4fv(game.locLit.uModel, false, game.modelMat);
    game.bindLitMesh(game.meshes.raftMesh);
    gl.drawArrays(gl.TRIANGLES, 0, game.meshes.raftMesh.vertexCount);
    game.trisDrawn += game.meshes.raftMesh.triCount;
  }

  // Hallazgos ocultos (culling > 95 m)
  game.bindLitMesh(game.meshes.secret);
  for (const sec of game.secrets) {
    if (sec.found) continue;
    if (!inView(sec.x, sec.z, 95, 5.0)) continue;
    const sy = getTerrainHeight(sec.x, sec.z);
    mat4SetTRS(game.modelMat, sec.x, sy, sec.z, 1, 1, 1, 0.3);
    gl.uniformMatrix4fv(game.locLit.uModel, false, game.modelMat);
    gl.drawArrays(gl.TRIANGLES, 0, game.meshes.secret.vertexCount);
    game.trisDrawn += game.meshes.secret.triCount;
  }

  // 2. Sombras de contacto suaves (Normal / Alto / Ultra alto)
  if (q.shadows > 0.01) {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.useProgram(game.progShadow);
    gl.uniformMatrix4fv(game.locShadow.uViewProj, false, game.viewProjMat);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, game.shadowTex);
    gl.uniform1i(game.locShadow.uShadowTex, 0);
    gl.uniform3f(game.locShadow.uColor, 0.06, 0.08, 0.06);
    gl.bindBuffer(gl.ARRAY_BUFFER, game.meshes.shadowQuad.buffer);
    if (game.locLit.aColor >= 0) gl.disableVertexAttribArray(game.locLit.aColor);
    gl.enableVertexAttribArray(game.locShadow.aPos);
    gl.vertexAttribPointer(game.locShadow.aPos, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(game.locShadow.aUv);
    gl.vertexAttribPointer(game.locShadow.aUv, 2, gl.FLOAT, false, 20, 12);
    const dayShadow = clamp(1.0 - game.nightFactor * 0.72, 0.25, 1.0) * q.shadows;
    const sunAngleRot = Math.atan2(-game.sunDir[0], -game.sunDir[2]);
    const shadowStretch = q.ultraFX > 0.4 ? clamp(1.1 + (1.0 - game.sunDir[1]) * 1.4, 1.0, 2.3) : 1.0;
    const offX = q.ultraFX > 0.4 ? -game.sunDir[0] * 0.85 : 0;
    const offZ = q.ultraFX > 0.4 ? -game.sunDir[2] * 0.85 : 0;
    for (const sh of game.shadowSpots) {
      const sy = getTerrainHeight(sh.x, sh.z) + 0.04;
      if (sy < 0.02) continue;
      gl.uniform1f(game.locShadow.uAlpha, sh.a * dayShadow);
      mat4SetTRS(game.modelMat, sh.x + offX, sy, sh.z + offZ, sh.r, 1, sh.r * shadowStretch, sunAngleRot);
      gl.uniformMatrix4fv(game.locShadow.uModel, false, game.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.shadowQuad.vertexCount);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    if (game.locShadow.aUv >= 0) gl.disableVertexAttribArray(game.locShadow.aUv);
  }

  // 2b. Siluetas humanas borrosas: acechador nocturno + 6 sobrevivientes (Oeste) + 5 figuras en asentamiento del Este
  const [scxSil, sczSil] = CONFIG.survivorCampPos;
  const [txSil, tzSil] = CONFIG.tribeTotemPos;
  const drawCampSurvivors = Math.hypot(scxSil - camX, sczSil - camZ) < 95;
  const drawTribeSilhouettes = Math.hypot(txSil - camX, tzSil - camZ) < 105;
  if ((game.stalkers && game.stalkers.length > 0) || drawCampSurvivors || drawTribeSilhouettes) {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.useProgram(game.progShadow);
    gl.uniformMatrix4fv(game.locShadow.uViewProj, false, game.viewProjMat);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, game.silhouetteTex);
    gl.uniform1i(game.locShadow.uShadowTex, 0);
    gl.uniform3f(game.locShadow.uColor, 0.06, 0.08, 0.06);
    gl.bindBuffer(gl.ARRAY_BUFFER, game.meshes.stalkerQuad.buffer);
    if (game.locLit.aColor >= 0) gl.disableVertexAttribArray(game.locLit.aColor);
    gl.enableVertexAttribArray(game.locShadow.aPos);
    gl.vertexAttribPointer(game.locShadow.aPos, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(game.locShadow.aUv);
    gl.vertexAttribPointer(game.locShadow.aUv, 2, gl.FLOAT, false, 20, 12);
    // 6 sobrevivientes vigilando desde el borde del monte y humo (se desvanecen al acercarte < 12.5 m)
    if (drawCampSurvivors) {
      const survivors = [
        [-7.8, -5.2, 1.02],  // borde noroeste entre árboles
        [7.6, -5.8, 0.96],   // borde noreste
        [6.8, 4.4, 0.99],    // linde este del claro
        [-6.6, 5.2, 1.04],   // linde oeste
        [0.8, -9.8, 1.06],   // detrás del campamento en el humo
        [-4.2, -9.2, 0.94]   // entre el humo y la tienda izq
      ];
      for (let i = 0; i < survivors.length; i++) {
        const [ox, oz, sc] = survivors[i];
        const sx = scxSil + ox;
        const sz = sczSil + oz;
        const dist = Math.hypot(sx - camX, sz - camZ);
        if (dist < 6.5) continue;
        const closeFade = clamp((dist - 6.5) / 6.0, 0, 1);
        const sway = Math.sin(game.simTime * 0.9 + i * 1.7) * 0.03;
        const stY = getTerrainHeight(sx, sz);
        gl.uniform1f(game.locShadow.uAlpha, 0.72 * closeFade);
        const faceYaw = Math.atan2(camX - sx, camZ - sz);
        mat4SetTRS(game.modelMat, sx + sway, stY, sz, sc, sc, 1, faceYaw);
        gl.uniformMatrix4fv(game.locShadow.uModel, false, game.modelMat);
        gl.drawArrays(gl.TRIANGLES, 0, game.meshes.stalkerQuad.vertexCount);
      }
    }
    // 6 figuras oscuras alrededor de la hoguera del Este (se esconden si te acercas < 13 m)
    if (drawTribeSilhouettes) {
      const tribeSpots = [
        [-4.2, 1.8, 1.10],
        [4.4, 1.6, 1.05],
        [-3.2, 6.0, 1.00],
        [3.6, 5.8, 1.12],
        [-0.4, -3.2, 1.15],
        [1.8, -1.8, 1.02]
      ];
      for (let i = 0; i < tribeSpots.length; i++) {
        const [ox, oz, sc] = tribeSpots[i];
        const sx = txSil + ox;
        const sz = tzSil + oz;
        const dist = Math.hypot(sx - camX, sz - camZ);
        if (dist < 13.0) continue;
        const fade = clamp((dist - 13.0) / 10.0, 0, 1);
        const sway = Math.sin(game.simTime * 1.1 + i * 2.1) * 0.04;
        const stY = getTerrainHeight(sx, sz);
        gl.uniform1f(game.locShadow.uAlpha, 0.86 * fade);
        const faceYaw = Math.atan2(camX - sx, camZ - sz);
        mat4SetTRS(game.modelMat, sx + sway, stY, sz, sc, sc, 1, faceYaw);
        gl.uniformMatrix4fv(game.locShadow.uModel, false, game.modelMat);
        gl.drawArrays(gl.TRIANGLES, 0, game.meshes.stalkerQuad.vertexCount);
      }
    }
    // Acechador(es) en la niebla nocturna
    for (const st of (game.stalkers || [])) {
      if (!st.active || st.alpha <= 0.02) continue;
      const stY = getTerrainHeight(st.x, st.z);
      const sc = st.scale || 1;
      gl.uniform1f(game.locShadow.uAlpha, clamp(st.alpha, 0, 0.85));
      const faceYaw = Math.atan2(camX - st.x, camZ - st.z);
      mat4SetTRS(game.modelMat, st.x, stY, st.z, sc, sc, 1, faceYaw);
      gl.uniformMatrix4fv(game.locShadow.uModel, false, game.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.stalkerQuad.vertexCount);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    if (game.locShadow.aUv >= 0) gl.disableVertexAttribArray(game.locShadow.aUv);
  }

  // 3. Agua translúcida sin tablero de ajedrez (Fresnel, espuma en orilla y reflejo solar)
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.depthMask(false);
  gl.useProgram(game.progWater);
  gl.uniformMatrix4fv(game.locWater.uViewProj, false, game.viewProjMat);
  // Marea sutil (±0.32 m, 2 pleamares y 2 bajamares por día)
  const tideY = Math.sin((game.minutes / 1440) * Math.PI * 4) * 0.32;
  mat4SetTRS(game.modelMat, 0, tideY, 0, 1, 1, 1, 0);
  gl.uniformMatrix4fv(game.locWater.uModel, false, game.modelMat);
  gl.uniform1f(game.locWater.uTime, game.simTime);
  gl.uniform3fv(game.locWater.uCamPos, game.camPosVec);
  gl.uniform3fv(game.locWater.uSunDir, game.sunDir);
  gl.uniform3fv(game.locWater.uSunColor, game.sunColor);
  gl.uniform3fv(game.locWater.uHemiSky, game.hemiSky);
  gl.uniform3fv(game.locWater.uHemiGround, game.hemiGround);
  gl.uniform3fv(game.locWater.uFogColor, game.fogColor);
  gl.uniform1f(game.locWater.uFogNear, CONFIG.fogNear);
  gl.uniform1f(game.locWater.uFogFar, q.fogFar);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, game.detailTex);
  gl.uniform1i(game.locWater.uDetailTex, 0);
  gl.uniform1f(game.locWater.uDetailStrength, q.detail);
  gl.uniform1f(game.locWater.uUltraFX, q.ultraFX);

  gl.bindBuffer(gl.ARRAY_BUFFER, game.meshes.water.buffer);
  if (game.locLit.aNormal >= 0) gl.disableVertexAttribArray(game.locLit.aNormal);
  gl.enableVertexAttribArray(game.locWater.aPos);
  gl.vertexAttribPointer(game.locWater.aPos, 3, gl.FLOAT, false, 36, 0);
  gl.enableVertexAttribArray(game.locWater.aColor);
  gl.vertexAttribPointer(game.locWater.aColor, 3, gl.FLOAT, false, 36, 24);
  gl.drawArrays(gl.TRIANGLES, 0, game.meshes.water.vertexCount);
  game.trisDrawn += game.meshes.water.triCount;
  gl.depthMask(true);
  gl.disable(gl.BLEND);

  // 3. Nubes (solo bloques si skyFX es bajo; en Normal+ las nubes volumétricas están en el cielo), aves y partículas
  gl.useProgram(game.progFlat);
  gl.uniformMatrix4fv(game.locFlat.uViewProj, false, game.viewProjMat);
  gl.uniform3fv(game.locFlat.uFogColor, game.fogColor);
  gl.uniform1f(game.locFlat.uFogNear, CONFIG.fogNear);
  gl.uniform1f(game.locFlat.uFogFar, 130);

  if (q.skyFX < 0.35) {
    const cloudTint = clamp(0.28 + game.hemiSky[0] * 1.05, 0.25, 1.0);
    gl.uniform1f(game.locFlat.uTint, cloudTint);
    game.bindFlatMesh(game.meshes.cloud);
    for (const c of game.clouds) {
      mat4SetTRS(game.modelMat, c.x, c.y, c.z, c.sx, c.sy, c.sz, 0);
      gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.cloud.vertexCount);
      game.trisDrawn += game.meshes.cloud.triCount;
    }
  }

  // 24 aves en 4 bandadas repartidas por toda la gran isla (solo de día)
  if (game.nightFactor < 0.68) {
    gl.uniform1f(game.locFlat.uTint, 0.9);
    game.bindFlatMesh(game.meshes.bird);
    const flocks = [
      [0, -14, 24, 18],
      [-175, -155, 34, 24],
      [185, -165, 36, 26],
      [0, -125, 42, 22]
    ];
    for (let i = 0; i < 24; i++) {
      const fl = flocks[i % 4];
      const a = game.simTime * (0.22 + (i % 3) * 0.04) + i * 0.85;
      const bx = fl[0] + Math.cos(a) * (fl[2] + (i % 4) * 3);
      const bz = fl[1] + Math.sin(a) * (fl[3] + (i % 3) * 3);
      const by = 14.0 + (i % 5) * 1.5 + Math.sin(game.simTime * 2.1 + i) * 0.35;
      const flapY = 0.55 + Math.abs(Math.sin(game.simTime * 6.5 + i * 1.3)) * 1.35;
      mat4SetTRS(game.modelMat, bx, by, bz, 1.15, flapY, 1.08, -a);
      gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.bird.vertexCount);
      game.trisDrawn += game.meshes.bird.triCount;
    }
  }

  // Destello nocturno sutil sobre hallazgos ocultos
  if (game.nightFactor > 0.25) {
    gl.uniform1f(game.locFlat.uTint, 0.7 + Math.sin(game.simTime * 4.5) * 0.3);
    game.bindFlatMesh(game.meshes.flame);
    for (const sec of game.secrets) {
      if (sec.found) continue;
      const sy = getTerrainHeight(sec.x, sec.z) + 0.65 + Math.sin(game.simTime * 3.0) * 0.08;
      mat4SetTRS(game.modelMat, sec.x, sy, sec.z, 0.16, 0.16, 0.16, game.simTime * 1.8);
      gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.flame.vertexCount);
      game.trisDrawn += game.meshes.flame.triCount;
    }
    // Antorcha lejana moviéndose entre los árboles de noche
    if (game.distantTorch && game.distantTorch.active) {
      const dtY = getTerrainHeight(game.distantTorch.x, game.distantTorch.z) + 1.55 + Math.sin(game.simTime * 5.2) * 0.08;
      gl.uniform1f(game.locFlat.uTint, 0.72 + Math.sin(game.simTime * 11.0) * 0.25);
      mat4SetTRS(game.modelMat, game.distantTorch.x, dtY, game.distantTorch.z, 0.24, 0.34, 0.24, game.simTime * 2.5);
      gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.flame.vertexCount);
      game.trisDrawn += game.meshes.flame.triCount;
    }
  }

  // Destello guía de día y de noche sobre piezas de rescate aún no recogidas
  {
    const pulse = 0.78 + Math.sin(game.simTime * 5.0) * 0.22;
    if (!game.flags.hasBattery && Math.hypot(CONFIG.batteryPos[0] - camX, CONFIG.batteryPos[1] - camZ) < 65) {
      gl.uniform1f(game.locFlat.uTint, pulse);
      game.bindFlatMesh(game.meshes.flame);
      const by = getTerrainHeight(CONFIG.batteryPos[0], CONFIG.batteryPos[1]) + 0.92 + Math.sin(game.simTime * 3.4) * 0.1;
      mat4SetTRS(game.modelMat, CONFIG.batteryPos[0], by, CONFIG.batteryPos[1], 0.22, 0.22, 0.22, game.simTime * 2.2);
      gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.flame.vertexCount);
      game.trisDrawn += game.meshes.flame.triCount;
    }
    if (!game.flags.hasAntenna && Math.hypot(CONFIG.antennaPos[0] - camX, CONFIG.antennaPos[1] - camZ) < 95) {
      gl.uniform1f(game.locFlat.uTint, pulse);
      game.bindFlatMesh(game.meshes.flame);
      const ay = getTerrainHeight(CONFIG.antennaPos[0], CONFIG.antennaPos[1]) + 3.55 + Math.sin(game.simTime * 3.4) * 0.08;
      mat4SetTRS(game.modelMat, CONFIG.antennaPos[0], ay, CONFIG.antennaPos[1], 0.24, 0.24, 0.24, game.simTime * 2.0);
      gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.flame.vertexCount);
      game.trisDrawn += game.meshes.flame.triCount;
    }
    const extraRescue = [
      [!game.flags.hasFuse, CONFIG.fusePos, 1.05],
      [!game.flags.hasCoil, CONFIG.coilPos, 0.85],
      [!game.flags.hasMic, CONFIG.micPos, 1.0]
    ];
    for (const [show, pos, hOff] of extraRescue) {
      if (!show || !pos || Math.hypot(pos[0] - camX, pos[1] - camZ) >= 75) continue;
      gl.uniform1f(game.locFlat.uTint, pulse);
      game.bindFlatMesh(game.meshes.flame);
      const py = getTerrainHeight(pos[0], pos[1]) + hOff + Math.sin(game.simTime * 3.4) * 0.08;
      mat4SetTRS(game.modelMat, pos[0], py, pos[1], 0.2, 0.2, 0.2, game.simTime * 2.1);
      gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.flame.vertexCount);
      game.trisDrawn += game.meshes.flame.triCount;
    }
  }

  // Indicadores discretos en mundo: ahumador (humo / listo), filtro (2 min), destilador solar (2 min) y huerto listo
  if (game.smokerBuilt && Math.hypot(game.campfirePos[0] + 2.2 - camX, game.campfirePos[1] - camZ) < 65) {
    const smxR = game.campfirePos[0] + 2.2;
    const smzR = game.campfirePos[1];
    const smyR = getTerrainHeight(smxR, smzR);
    const smokerReady = Boolean(game.smokerItem) && game.smokerTimer <= 0;
    const smokerBusy = Boolean(game.smokerItem) && game.smokerTimer > 0;
    game.bindFlatMesh(game.meshes.smoke);
    const count = smokerBusy ? 4 : 2;
    for (let i = 0; i < count; i++) {
      const ph = (game.simTime * (smokerBusy ? 0.42 : 0.22) + i / count) % 1;
      gl.uniform1f(game.locFlat.uTint, clamp((smokerBusy ? 0.85 : 0.62) - ph * 0.35, 0.25, 0.86));
      mat4SetTRS(game.modelMat, smxR + Math.sin(game.simTime + i) * 0.14, smyR + 1.55 + ph * 2.2, smzR, 0.2 + ph * 0.25, 0.2 + ph * 0.2, 0.2 + ph * 0.25, ph * 2.0);
      gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.smoke.vertexCount);
      game.trisDrawn += game.meshes.smoke.triCount;
    }
    if (smokerReady) {
      gl.uniform1f(game.locFlat.uTint, 0.82 + Math.sin(game.simTime * 5.2) * 0.18);
      game.bindFlatMesh(game.meshes.flame);
      mat4SetTRS(game.modelMat, smxR, smyR + 1.95 + Math.sin(game.simTime * 3.0) * 0.08, smzR, 0.18, 0.18, 0.18, game.simTime * 2.2);
      gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.flame.vertexCount);
      game.trisDrawn += game.meshes.flame.triCount;
    }
  }
  if (game.waterFilterBuilt && Math.hypot(CONFIG.waterFilterPos[0] - camX, CONFIG.waterFilterPos[1] - camZ) < 55) {
    const [wfxR, wfzR] = CONFIG.waterFilterPos;
    const wfyR = getTerrainHeight(wfxR, wfzR);
    if ((game.waterFilterTimer || 0) > 0) {
      const dp = (game.simTime * 0.9) % 1;
      game.bindFlatMesh(game.meshes.smoke);
      gl.uniform1f(game.locFlat.uTint, 0.72);
      mat4SetTRS(game.modelMat, wfxR, wfyR + 0.92 - dp * 0.45, wfzR, 0.11, 0.15, 0.11, 0);
      gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.smoke.vertexCount);
      game.trisDrawn += game.meshes.smoke.triCount;
    } else {
      gl.uniform1f(game.locFlat.uTint, 0.78 + Math.sin(game.simTime * 4.5) * 0.22);
      game.bindFlatMesh(game.meshes.flame);
      mat4SetTRS(game.modelMat, wfxR, wfyR + 1.48 + Math.sin(game.simTime * 2.8) * 0.07, wfzR, 0.14, 0.14, 0.14, game.simTime * 2.0);
      gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.flame.vertexCount);
      game.trisDrawn += game.meshes.flame.triCount;
    }
  }
  if (game.solarStillStage >= 3 && Math.hypot(CONFIG.solarStillPos[0] - camX, CONFIG.solarStillPos[1] - camZ) < 55) {
    const [ssxR, sszR] = CONFIG.solarStillPos;
    const ssyR = getTerrainHeight(ssxR, sszR);
    if (game.solarStillTimer > 0 && game.nightFactor < 0.55 && game.weather !== "Tormenta") {
      const sp = (game.simTime * 0.4) % 1;
      game.bindFlatMesh(game.meshes.smoke);
      gl.uniform1f(game.locFlat.uTint, 0.55 - sp * 0.35);
      mat4SetTRS(game.modelMat, ssxR, ssyR + 0.35 + sp * 0.75, sszR, 0.16, 0.14, 0.16, sp * 1.6);
      gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.smoke.vertexCount);
      game.trisDrawn += game.meshes.smoke.triCount;
    } else if (game.solarStillTimer <= 0) {
      gl.uniform1f(game.locFlat.uTint, 0.8 + Math.sin(game.simTime * 4.8) * 0.2);
      game.bindFlatMesh(game.meshes.flame);
      mat4SetTRS(game.modelMat, ssxR, ssyR + 0.78 + Math.sin(game.simTime * 3.0) * 0.06, sszR, 0.16, 0.16, 0.16, game.simTime * 2.1);
      gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.flame.vertexCount);
      game.trisDrawn += game.meshes.flame.triCount;
    }
  }
  if (game.rainCatcherStage >= 2 && game.rainCatcherFill >= 40 && Math.hypot(CONFIG.rainCatcherPos[0] - camX, CONFIG.rainCatcherPos[1] - camZ) < 55) {
    const [rcxR, rczR] = CONFIG.rainCatcherPos;
    gl.uniform1f(game.locFlat.uTint, 0.75 + Math.sin(game.simTime * 4.4) * 0.22);
    game.bindFlatMesh(game.meshes.flame);
    mat4SetTRS(game.modelMat, rcxR, getTerrainHeight(rcxR, rczR) + 1.25 + Math.sin(game.simTime * 2.8) * 0.06, rczR, 0.14, 0.14, 0.14, game.simTime * 1.9);
    gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
    gl.drawArrays(gl.TRIANGLES, 0, game.meshes.flame.vertexCount);
    game.trisDrawn += game.meshes.flame.triCount;
  }
  if (game.fishTrapStage >= 2 && game.fishTrapTimer <= 0 && Math.hypot(CONFIG.fishTrapPos[0] - camX, CONFIG.fishTrapPos[1] - camZ) < 60) {
    const [ftxR, ftzR] = CONFIG.fishTrapPos;
    gl.uniform1f(game.locFlat.uTint, 0.8 + Math.sin(game.simTime * 5.2) * 0.2);
    game.bindFlatMesh(game.meshes.flame);
    mat4SetTRS(game.modelMat, ftxR, Math.max(-0.55, getTerrainHeight(ftxR, ftzR)) + 1.15 + Math.sin(game.simTime * 3.2) * 0.07, ftzR, 0.15, 0.15, 0.15, game.simTime * 2.2);
    gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
    gl.drawArrays(gl.TRIANGLES, 0, game.meshes.flame.vertexCount);
    game.trisDrawn += game.meshes.flame.triCount;
  }
  if (game.gardenStage === 3 && Math.hypot(CONFIG.gardenPos[0] - camX, CONFIG.gardenPos[1] - camZ) < 55) {
    const [gdxR, gdzR] = CONFIG.gardenPos;
    gl.uniform1f(game.locFlat.uTint, 0.8 + Math.sin(game.simTime * 5.0) * 0.2);
    game.bindFlatMesh(game.meshes.flame);
    mat4SetTRS(game.modelMat, gdxR, getTerrainHeight(gdxR, gdzR) + 0.95 + Math.sin(game.simTime * 3.0) * 0.08, gdzR, 0.18, 0.18, 0.18, game.simTime * 2.0);
    gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
    gl.drawArrays(gl.TRIANGLES, 0, game.meshes.flame.vertexCount);
    game.trisDrawn += game.meshes.flame.triCount;
  }

  // Bengala luminosa ascendente al activar el rescate (3/3)
  if (game.rescueFlare) {
    const rf = game.rescueFlare;
    const t = 1 - rf.life / rf.maxLife;
    gl.uniform1f(game.locFlat.uTint, 1.0);
    game.bindFlatMesh(game.meshes.flame);
    const fs = 0.65 + (1 - t) * 0.45;
    mat4SetTRS(game.modelMat, rf.x, rf.y, rf.z, fs, fs * 1.4, fs, game.simTime * 4.5);
    gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
    gl.drawArrays(gl.TRIANGLES, 0, game.meshes.flame.vertexCount);
    game.trisDrawn += game.meshes.flame.triCount;
    game.bindFlatMesh(game.meshes.smoke);
    gl.uniform1f(game.locFlat.uTint, clamp(0.8 - t * 0.4, 0.25, 0.8));
    mat4SetTRS(game.modelMat, rf.x, Math.max(0.5, rf.y - 2.2), rf.z, 0.55 + t * 0.9, 0.9, 0.55 + t * 0.9, t * 2.0);
    gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
    gl.drawArrays(gl.TRIANGLES, 0, game.meshes.smoke.vertexCount);
    game.trisDrawn += game.meshes.smoke.triCount;
  }

  // Columna de humo guía del campamento oeste (visible a gran distancia sin gastar pool de partículas)
  {
    const [scx, scz] = CONFIG.survivorCampPos;
    if (Math.hypot(scx - camX, scz - camZ) < 260) {
      const scy = getTerrainHeight(scx, scz);
      game.bindFlatMesh(game.meshes.smoke);
      for (let i = 0; i < 9; i++) {
        const phase = ((game.simTime * 0.14 + i / 9) % 1);
        const sy = scy + 0.35 + phase * 26.0;
        const sx = scx + Math.sin(game.simTime * 0.65 + i * 1.4) * (0.25 + phase * 1.8) + phase * 2.2;
        const sz = scz + Math.cos(game.simTime * 0.55 + i * 1.1) * (0.2 + phase * 1.2);
        const sc = 0.35 + phase * 1.9;
        gl.uniform1f(game.locFlat.uTint, clamp(0.76 - phase * 0.36, 0.32, 0.78));
        mat4SetTRS(game.modelMat, sx, sy, sz, sc, sc * 0.85, sc, phase * 2.6 + i);
        gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
        gl.drawArrays(gl.TRIANGLES, 0, game.meshes.smoke.vertexCount);
        game.trisDrawn += game.meshes.smoke.triCount;
      }
    }
    // Llama cálida viva en la fogata del campamento oeste + LED parpadeante en radio VHF
    if (Math.hypot(scx - camX, scz - camZ) < 85) {
      const scy = getTerrainHeight(scx, scz);
      gl.uniform1f(game.locFlat.uTint, 0.92 + Math.sin(game.simTime * 9.0) * 0.14);
      game.bindFlatMesh(game.meshes.flame);
      const flScale = 0.34 + Math.sin(game.simTime * 12.0) * 0.08;
      mat4SetTRS(game.modelMat, scx, scy + 0.28, scz, flScale, flScale * 1.4, flScale, game.simTime * 3.1);
      gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.flame.vertexCount);
      game.trisDrawn += game.meshes.flame.triCount;
      if (Math.hypot(scx - camX, scz - camZ) < 85 && (game.flags.rescueDone || (Math.hypot(scx - camX, scz - camZ) < 42 && Math.sin(game.simTime * 4.2) > 0.25))) {
        gl.uniform1f(game.locFlat.uTint, game.flags.rescueDone ? (0.95 + Math.sin(game.simTime * 6.5) * 0.05) : 0.95);
        const bs = game.flags.rescueDone ? 0.22 : 0.08;
        const byOff = game.flags.rescueDone ? 2.08 : 0.72;
        mat4SetTRS(game.modelMat, scx + (game.flags.rescueDone ? 1.66 : 1.42), scy + byOff, scz - (game.flags.rescueDone ? 1.24 : 1.05), bs, bs, bs, 0);
        gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
        gl.drawArrays(gl.TRIANGLES, 0, game.meshes.flame.vertexCount);
        game.trisDrawn += game.meshes.flame.triCount;
      }
    }
    // Humo oscuro y hoguera central del asentamiento del Este (visible entre árboles)
    const [trx, trz] = CONFIG.tribeTotemPos;
    if (Math.hypot(trx - camX, trz - camZ) < 230) {
      const tryY = getTerrainHeight(trx, trz + 3.2);
      game.bindFlatMesh(game.meshes.smoke);
      for (let i = 0; i < 8; i++) {
        const phase = ((game.simTime * 0.12 + i / 8) % 1);
        const sy = tryY + 0.45 + phase * 22.0;
        const sx = trx + Math.sin(game.simTime * 0.6 + i * 1.3) * (0.3 + phase * 1.6);
        const sz = trz + 3.2 + Math.cos(game.simTime * 0.5 + i * 1.1) * (0.25 + phase * 1.3);
        const sc = 0.42 + phase * 2.1;
        gl.uniform1f(game.locFlat.uTint, clamp(0.46 - phase * 0.24, 0.16, 0.48));
        mat4SetTRS(game.modelMat, sx, sy, sz, sc, sc * 0.85, sc, phase * 2.2 + i);
        gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
        gl.drawArrays(gl.TRIANGLES, 0, game.meshes.smoke.vertexCount);
        game.trisDrawn += game.meshes.smoke.triCount;
      }
      if (Math.hypot(trx - camX, trz - camZ) < 110) {
        gl.uniform1f(game.locFlat.uTint, 0.94 + Math.sin(game.simTime * 8.5) * 0.16);
        game.bindFlatMesh(game.meshes.flame);
        const tfSc = 0.55 + Math.sin(game.simTime * 10.5) * 0.12;
        mat4SetTRS(game.modelMat, trx, tryY + 0.42, trz + 3.2, tfSc, tfSc * 1.55, tfSc, game.simTime * 2.8);
        gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
        gl.drawArrays(gl.TRIANGLES, 0, game.meshes.flame.vertexCount);
        game.trisDrawn += game.meshes.flame.triCount;
        // Segundo brasero encendido en el lado oeste de la aldea
        const brY2 = getTerrainHeight(trx - 5.2, trz + 3.8);
        mat4SetTRS(game.modelMat, trx - 5.2, brY2 + 0.3, trz + 3.8, tfSc * 0.65, tfSc * 1.05, tfSc * 0.65, -game.simTime * 2.4);
        gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
        gl.drawArrays(gl.TRIANGLES, 0, game.meshes.flame.vertexCount);
        game.trisDrawn += game.meshes.flame.triCount;
      }
    }
  }

  // Partículas (fuego, humo y migas al comer)
  for (const p of game.particles) {
    if (!p.active) continue;
    const mesh = p.kind === 1 ? game.meshes.flame : (p.kind === 2 ? game.meshes.eatCrumb : game.meshes.smoke);
    const t = p.life / p.maxLife;
    const sc = p.scale * (p.kind === 1 ? (1 - t * 0.7) : (p.kind === 2 ? (1 - t * 0.4) : (0.7 + t * 1.6)));
    gl.uniform1f(game.locFlat.uTint, p.kind === 1 ? 1.0 : (p.kind === 2 ? 0.92 : clamp(0.85 - t * 0.4, 0.3, 0.85)));
    mat4SetTRS(game.modelMat, p.x, p.y, p.z, sc, sc, sc, t * 2.2);
    gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
    game.bindFlatMesh(mesh);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.vertexCount);
    game.trisDrawn += mesh.triCount;
  }

  // Estrellas en el cielo nocturno centradas en la cámara (cubren todo el domo 360°)
  if (game.nightFactor > 0.08 && game.weather === "Soleado") {
    gl.useProgram(game.progStars);
    mat4SetTRS(game.modelMat, camX, camY, camZ, 1, 1, 1, 0);
    mat4Multiply(game.viewMat, game.viewProjMat, game.modelMat);
    gl.uniformMatrix4fv(game.locStars.uViewProj, false, game.viewMat);
    gl.uniform1f(game.locStars.uPointSize, q.starSize);
    gl.uniform1f(game.locStars.uAlpha, game.nightFactor);
    gl.bindBuffer(gl.ARRAY_BUFFER, game.meshes.stars.buffer);
    if (game.locFlat.aColor >= 0) gl.disableVertexAttribArray(game.locFlat.aColor);
    gl.enableVertexAttribArray(game.locStars.aPos);
    gl.vertexAttribPointer(game.locStars.aPos, 3, gl.FLOAT, false, 12, 0);
    gl.drawArrays(gl.POINTS, 0, game.meshes.stars.vertexCount);
  }

  // Luciérnagas nocturnas en la selva (gl.POINTS)
  if (game.nightFactor > 0.3 && !isSubmerged) {
    gl.useProgram(game.progStars);
    gl.uniformMatrix4fv(game.locStars.uViewProj, false, game.viewProjMat);
    gl.uniform1f(game.locStars.uPointSize, q.starSize * 1.4);
    gl.uniform1f(game.locStars.uAlpha, (0.45 + Math.sin(game.simTime * 3.8) * 0.35) * game.nightFactor);
    gl.bindBuffer(gl.ARRAY_BUFFER, game.meshes.fireflies.buffer);
    gl.enableVertexAttribArray(game.locStars.aPos);
    gl.vertexAttribPointer(game.locStars.aPos, 3, gl.FLOAT, false, 12, 0);
    gl.drawArrays(gl.POINTS, 0, game.meshes.fireflies.vertexCount);
  }

  // Lluvia dinámica ligera (gl.LINES — bajo techo seco se dibuja solo fuera del perímetro)
  if (game.weather === "Lluvia" || game.weather === "Tormenta") {
    gl.useProgram(game.progStars);
    const dropY = -((game.simTime * 16) % 10);
    mat4SetTRS(game.modelMat, camX, camY - 2 + dropY, camZ, 1, 1, 1, 0);
    mat4Multiply(game.viewMat, game.viewProjMat, game.modelMat);
    gl.uniformMatrix4fv(game.locStars.uViewProj, false, game.viewMat);
    gl.uniform1f(game.locStars.uPointSize, 1.0);
    gl.uniform1f(game.locStars.uAlpha, game.weather === "Tormenta" ? 0.72 : 0.48);
    const rainMesh = (game.shelteredNow && game.meshes.rainOuter) ? game.meshes.rainOuter : game.meshes.rain;
    gl.bindBuffer(gl.ARRAY_BUFFER, rainMesh.buffer);
    gl.enableVertexAttribArray(game.locStars.aPos);
    gl.vertexAttribPointer(game.locStars.aPos, 3, gl.FLOAT, false, 12, 0);
    gl.drawArrays(gl.LINES, 0, rainMesh.vertexCount);
  }

  // Viewmodel en 1ª persona (OCULTO en reposo; aparece al despertar frotándose los ojos o con objeto/acción)
  const wakeT = game.wakeAnimTimer > 0 ? (1 - game.wakeAnimTimer / game.wakeAnimDuration) : -1;
  const isRubbingEyes = wakeT >= 0.14 && wakeT <= 0.62;
  const showHand = isRubbingEyes || game.handActionMode === 2 || (!game.handHidden && (game.torchLit || (game.inventory.fishingRod || 0) > 0 || (game.inventory.spear || 0) > 0 || game.handActionTimer > 0 || (game.holdingAction && game.isHoldTarget())));
  if (game.state === STATES.PLAYING && showHand) {
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(game.progFlat);
    gl.uniformMatrix4fv(game.locFlat.uViewProj, false, game.projMat);
    gl.uniform3fv(game.locFlat.uFogColor, game.fogColor);
    gl.uniform1f(game.locFlat.uFogNear, 50);
    gl.uniform1f(game.locFlat.uFogFar, 100);

    if (isRubbingEyes) {
      // Dos manos subiendo y frotándose suavemente los ojos al despertar en la arena
      const rp = (wakeT - 0.14) / 0.48;
      const lift = Math.sin(rp * Math.PI);
      const wipe = Math.sin(rp * Math.PI * 5.0) * 0.075 * lift;
      gl.uniform1f(game.locFlat.uTint, 0.90);
      // Mano derecha
      mat4SetTRS(game.modelMat, 0.24 - 0.12 * lift + wipe, -0.38 + 0.34 * lift, -0.44, 1, 1, 1, 0.35 * lift);
      gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
      game.bindFlatMesh(game.meshes.hand);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.hand.vertexCount);
      // Mano izquierda
      mat4SetTRS(game.modelMat, -0.24 + 0.12 * lift - wipe, -0.38 + 0.34 * lift, -0.44, 1, 1, 1, -0.35 * lift);
      gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
      game.bindFlatMesh(game.meshes.hand);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.hand.vertexCount);
    } else {

    const bobX = Math.cos(game.walkBobPhase) * 0.015;
    const bobY = Math.sin(game.walkBobPhase * 2) * 0.018;
    // Animación de agarre/recolección/fricción de la mano derecha
    let actX = 0, actY = 0, actZ = 0, actRot = 0;
    if (game.holdingAction && game.isHoldTarget()) {
      actX = Math.sin(game.simTime * 26) * 0.06;
      actY = -0.05 + Math.cos(game.simTime * 26) * 0.03;
      actZ = -0.14;
      actRot = Math.sin(game.simTime * 26) * 0.18;
    } else if (game.handActionTimer > 0 && game.handActionMode === 2) {
      const chew = Math.sin(game.simTime * 28);
      actX = -0.22;
      actY = 0.22 + chew * 0.045;
      actZ = 0.08;
      actRot = 0.22 + chew * 0.06;
    } else if (game.handActionTimer > 0) {
      const p = Math.sin((game.handActionTimer / 0.28) * Math.PI);
      actX = -0.08 * p;
      actY = 0.06 * p;
      actZ = -0.2 * p;
      actRot = 0.32 * p;
    }
    gl.uniform1f(game.locFlat.uTint, 0.92);
    mat4SetTRS(game.modelMat, 0.36 + bobX + actX, -0.34 + bobY + actY, -0.58 + actZ, 1, 1, 1, 0.14 + actRot);
    gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
    game.bindFlatMesh(game.meshes.hand);
    gl.drawArrays(gl.TRIANGLES, 0, game.meshes.hand.vertexCount);

    if (game.handActionMode === 2 && game.handActionTimer > 0) {
      // Solo la mano llevándose comida a la boca (sin superponer lanza/caña/antorcha)
    } else if (game.torchLit) {
      gl.uniform1f(game.locFlat.uTint, 0.9);
      mat4SetTRS(game.modelMat, 0.33 + bobX + actX, -0.14 + bobY + actY, -0.74 + actZ, 1, 1, 1, 0.06 + actRot * 0.6);
      gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
      game.bindFlatMesh(game.meshes.torchStick);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.torchStick.vertexCount);

      const flScale = 0.85 + Math.sin(game.simTime * 18) * 0.2;
      gl.uniform1f(game.locFlat.uTint, 1.0);
      mat4SetTRS(game.modelMat, 0.33 + bobX + actX, 0.12 + bobY + actY, -0.74 + actZ, flScale, flScale, flScale, game.simTime * 3);
      gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
      game.bindFlatMesh(game.meshes.torchTip);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.torchTip.vertexCount);
    } else if ((game.inventory.fishingRod || 0) > 0 && (game.inWater || game.player.z > 0.5 || (game.inventory.spear || 0) <= 0)) {
      const castSwing = game.fishingAnim > 0 ? Math.sin(game.fishingAnim * Math.PI * 2.2) * 0.24 : 0;
      const waitDip = game.fishingState === "waiting" ? -0.06 + Math.sin(game.simTime * 2.1) * 0.015 : 0;
      const biteShake = game.fishingState === "bite" ? Math.sin(game.simTime * 28) * 0.06 : 0;
      const rodTilt = 0.08 + actRot * 0.8 + castSwing + (game.fishingState === "waiting" ? 0.14 : 0) + biteShake;
      gl.uniform1f(game.locFlat.uTint, 0.94);
      mat4SetTRS(game.modelMat, 0.34 + bobX + actX, -0.24 + bobY + actY + waitDip + biteShake * 0.4, -1.02 + actZ - (game.fishingState === "waiting" ? 0.06 : 0), 1, 1, 1, rodTilt);
      gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
      game.bindFlatMesh(game.meshes.rodStick);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.rodStick.vertexCount);
      mat4SetTRS(game.modelMat, 0.31 + bobX + actX, -0.29 + bobY + actY + waitDip, -0.74 + actZ, 1, 1, 1, rodTilt);
      gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
      game.bindFlatMesh(game.meshes.rodReel);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.rodReel.vertexCount);
      const lineLenScale = game.fishingState === "waiting" ? 1.55 : (game.fishingState === "bite" ? 1.75 : 1.0);
      mat4SetTRS(game.modelMat, 0.4 + bobX + actX, -0.45 + bobY + actY + waitDip + biteShake * 0.5, -1.68 + actZ - (game.fishingState === "waiting" ? 0.18 : 0), 1, lineLenScale, 1, biteShake * 0.5);
      gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
      game.bindFlatMesh(game.meshes.rodLine);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.rodLine.vertexCount);
    } else if ((game.inventory.spear || 0) > 0) {
      gl.uniform1f(game.locFlat.uTint, 0.95);
      mat4SetTRS(game.modelMat, 0.32 + bobX + actX, -0.22 + bobY + actY, -0.96 + actZ, 1, 1, 1, 0.05 + actRot);
      gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
      game.bindFlatMesh(game.meshes.spearShaft);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.spearShaft.vertexCount);
      mat4SetTRS(game.modelMat, 0.32 + bobX + actX, -0.22 + bobY + actY, -1.56 + actZ, 1, 1, 1, 0.05 + actRot);
      gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
      game.bindFlatMesh(game.meshes.spearLash);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.spearLash.vertexCount);
      mat4SetTRS(game.modelMat, 0.32 + bobX + actX, -0.22 + bobY + actY, -1.62 + actZ, 1, 1, 1, 0.05 + actRot);
      gl.uniformMatrix4fv(game.locFlat.uModel, false, game.modelMat);
      game.bindFlatMesh(game.meshes.spearTip);
      gl.drawArrays(gl.TRIANGLES, 0, game.meshes.spearTip.vertexCount);
    }
    }
  }
}
