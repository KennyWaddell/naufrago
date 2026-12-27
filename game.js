import { CONFIG, STATES, ITEM_META, createItemIconSvg, JOURNAL_ENTRIES, JOURNAL_IDS } from "./js/config.js";
import { clamp, lerp, lerpColor, normalize3, mat4Identity, mat4Perspective, mat4LookAt, mat4Multiply, mat4SetTRS, pseudoNoise, getTerrainHeight, getStreamXAt } from "./js/math.js";
import * as SHADERS from "./js/shaders.js";
import { createDetailTexture, createShadowTexture, createSilhouetteTexture, compileShader, createProgram } from "./js/shaders.js";
import { MeshBuilder, buildFlatBoxMesh, buildBirdMesh } from "./js/mesh.js";
import { ProceduralAudio } from "./js/audio.js";
import { decodeMapFog, readValidatedSave, parseImportedSave, buildSavePayload, writeSave, removeSave } from "./js/save.js";
import { renderGuideView, renderMapView, renderInventoryView } from "./js/ui.js";
import { updateFaunaAI } from "./js/fauna.js";
import { buildShipMeshesView, startShipPrologueView, showShipDialogueView, getShipPromptView, shipInteractView, stepShipPrologueView, renderShipPrologueView } from "./js/ship.js";

// 7. MOTOR PRINCIPAL Y ESTADO DEL JUEGO
// ============================================================================
class NaufragoGame {
  constructor() {
    this.canvas = document.getElementById("game-canvas");
    this.gl = this.canvas.getContext("webgl", {
      antialias: false,
      alpha: false,
      powerPreference: "low-power"
    });

    this.dom = this.bindDom();
    if (!this.gl) {
      this.dom.webglError.classList.remove("hidden");
      return;
    }

    this.audio = new ProceduralAudio();
    this.quality = "normal";
    this.showDebug = false;
    this.state = STATES.BOOT;
    this.hasSave = false;
    this.weather = "Soleado"; // Soleado | Nublado | Lluvia | Tormenta
    this.weatherTimer = 85;
    this.campfireFuel = 0;
    this.walkBobPhase = 0;

    // Matrices y vectores pre-alocados
    this.projMat = new Float32Array(16);
    this.viewMat = new Float32Array(16);
    this.viewProjMat = new Float32Array(16);
    this.modelMat = new Float32Array(16);
    this.identityMat = mat4Identity(new Float32Array(16));
    this.sunDir = new Float32Array([0.5, 0.7, 0.35]);
    this.sunColor = new Float32Array([1, 0.96, 0.86]);
    this.hemiSky = new Float32Array([0.55, 0.72, 0.9]);
    this.hemiGround = new Float32Array([0.36, 0.31, 0.22]);
    this.fogColor = new Float32Array([0.62, 0.84, 0.94]);
    this.skyColor = new Float32Array([0.42, 0.72, 0.92]);
    this.fireWorldPos = new Float32Array([CONFIG.campfirePos[0], 0.55, CONFIG.campfirePos[1]]);
    this.torchWorldPos = new Float32Array([0, 1.5, 0]);
    this.camPosVec = new Float32Array([0, 2, 4]);
    this.camFwdVec = new Float32Array([0, 0, -1]);
    this.camRightVec = new Float32Array([1, 0, 0]);
    this.camUpVec = new Float32Array([0, 1, 0]);
    this.skyZenith = new Float32Array([0.16, 0.42, 0.78]);
    this.skyHorizon = new Float32Array([0.68, 0.85, 0.94]);
    this.sunGlowColor = new Float32Array([1.0, 0.9, 0.68]);
    this.sunVis = 1.0;
    this.torchLit = false;
    this.nightFactor = 0;
    this.tempColor = new Float32Array(3);
    this.shadowSpots = [];
    this.handActionTimer = 0;
    this.handActionMode = 0; // 0 idle, 1 reach/pickup, 2 eat

    // Input
    this.keys = new Set();
    this.pointerLocked = false;
    this.touchMode = false;
    this.joyVec = { x: 0, y: 0 };
    this.lookTouchId = null;
    this.lookLast = { x: 0, y: 0 };
    this.lookStart = { x: 0, y: 0 };
    this.lookMoved = false;
    this.lastTapTime = 0;
    this.tapActionTimer = null;
    this.lookSens = (() => {
      try {
        const v = parseFloat(localStorage.getItem("naufrago_sens_v1"));
        return Number.isFinite(v) ? clamp(v, 0.5, 2.0) : 1.0;
      } catch (_) { return 1.0; }
    })();
    this.masterVol = (() => {
      try {
        const v = parseInt(localStorage.getItem("naufrago_vol_v1"), 10);
        return Number.isFinite(v) ? clamp(v, 0, 100) : 100;
      } catch (_) { return 100; }
    })();
    if (this.audio && typeof this.audio.setVolume === "function") {
      this.audio.setVolume(this.masterVol / 100);
    }
    this.joyTouchId = null;
    this.joyOrigin = { x: 0, y: 0 };

    // Datos de partida
    this.playerName = "";
    this.shouldBlinkOnWake = false;
    this.wakeAnimTimer = 0;
    this.wakeAnimDuration = 4.6;
    this.pauseReturnState = STATES.PLAYING;
    this.shipStep = 0; // 0 ir al puente, 1 buscar baterías, 2 enviar mayday, 3 volver al camarote, 4 tragedia
    this.shipHasBatteries = false;
    this.shipTalked = new Set();
    this.shipDialogueTimer = 0;
    this.lightningTimer = 4.5;
    this.lightningFlash = 0;
    this.shipCrashTimer = 0;
    this.typewriterTimer = null;
    this.typewriterFullText = "";
    this.player = this.createInitialPlayer();
    this.stats = { health: 100, energy: 100, hunger: 100, thirst: 100 };
    this.inventory = { coco: 0, wood: 0, leaf: 0, torch: 0, aloe: 0, fish: 0, spear: 0, map: 0, stone: 0, charcoal: 0, cookedFish: 0, fiber: 0, rope: 0, axe: 0, bandage: 0, fishingRod: 0, crab: 0, cookedCrab: 0, meat: 0, cookedMeat: 0, rawWater: 0, boiledWater: 0, smokedFish: 0, smokedMeat: 0, wildBerry: 0, toxicBerry: 0, palmHat: 0, canteen: 0, seaWater: 0, seaSalt: 0, saltedFish: 0 };
    this.warmth = 100;
    this.wetness = 0;
    this.morale = 100;
    this.smokerBuilt = false;
    this.windbreakBuilt = false;
    this.canteenCharges = 0;
    this.gardenStage = 0;
    this.gardenWatered = false;
    this.gardenTimer = 0;
    this.cairns = [];
    this.stomachSickTimer = 0;
    this.woundTimer = 0;
    this.coldTimer = 0;
    this.coldExposure = 0;
    this.fireRainWarnTimer = 0;
    this.lastLoopErrMsg = "";
    this.lastLoopErrTime = 0;
    this.journalTab = "cronica";
    this.controlsOpen = false;
    this.handHidden = false;
    this.lastConditionsKey = "";
    this.waterFilterBuilt = false;
    this.waterFilterStage = 0;
    this.canopyBuilt = false;
    this.canopyStage = 0;
    this.adminFly = false;
    this.adminGod = false;
    this.flyY = 0;
    this.chopCooldown = 0;
    this.mapFog = new Uint8Array(48 * 36);
    this.drumTimer = 14.0;
    this.stalkAudioTimer = 75.0 + Math.random() * 55.0;
    this.stalkerTimer = 90.0 + Math.random() * 70.0;
    this.stalkers = [];
    this.distantTorchTimer = 45.0 + Math.random() * 45.0;
    this.distantTorch = { active: false, x: 0, z: 0, vx: 0, vz: 0, life: 0, maxLife: 18 };
    this.radioMsgIdx = 0;
    this.campSightingDone = false;
    this.tribeWarned = false;
    this.oxygen = 100;
    this.inWater = false;
    this.underwater = false;
    this.swimY = 0;
    this.cabinBuilt = false;
    this.cabinStage = 0;
    this.cabinWinStage = 0;
    this.cabinStoveStage = 0;
    this.cabinStoveFuel = 0;
    this.torchFuel = 100;
    this.torchLowWarned = false;
    this.fishingState = "idle";
    this.fishingTimer = 0;
    this.fishingBiteTimer = 0;
    this.fishingAnim = 0;
    this.waterFilterTimer = 0;
    this.solarStillStage = 0;
    this.solarStillTimer = 0;
    this.smokerTimer = 0;
    this.smokerItem = "";
    this.rodDur = 10;
    this.spearDur = 14;
    this.axeDur = 18;
    this.victoryDelayTimer = 0;
    this.shark = { x: CONFIG.batteryPos[0] + 6, z: CONFIG.batteryPos[1] + 2, angle: 0, hp: 3, biteCd: 0, respawnTimer: 0 };
    this.shelteredNow = false;
    this.cabinDoorOpen = false;
    this.cabinDoorAngle = 0;
    this.chimneySmokeTimer = 0;
    this.gullTimer = 5.0;
    this.cricketTimer = 2.0;
    this.spearCooldown = 0;
    this.fishes = [];
    this.burnTimer = 0;
    this.burnHitCooldown = 0;
    this.damageFlash = 0;
    if (this.dom.damageVignette) this.dom.damageVignette.style.opacity = "0";
    if (this.dom.coldVignette) this.dom.coldVignette.style.opacity = "0";
    if (this.dom.moraleRow) this.dom.moraleRow.classList.add("hidden");
    if (this.dom.radioSubtitle) this.dom.radioSubtitle.classList.add("hidden");
    this.radioSubTimer = 0;
    this.rescueFlare = null;
    if (this.dom.victoryOverlay) this.dom.victoryOverlay.classList.add("hidden");
    this.adminOpen = false;
    this.handHidden = false;
    if (this.dom.adminPanel) this.dom.adminPanel.classList.add("hidden");
    if (this.dom.controlsModal) this.dom.controlsModal.classList.add("hidden");
    if (this.dom.btnHand) {
      this.dom.btnHand.textContent = "Mano";
      this.dom.btnHand.classList.remove("active");
    }
    if (this.shelterShadowSpot) {
      this.shelterShadowSpot.x = CONFIG.shelterPos[0];
      this.shelterShadowSpot.z = CONFIG.shelterPos[1];
    }
    if (this.campfireShadowSpot) {
      this.campfireShadowSpot.x = CONFIG.campfirePos[0];
      this.campfireShadowSpot.z = CONFIG.campfirePos[1];
    }
    if (this.cabinShadowSpot) {
      this.cabinShadowSpot.x = CONFIG.cabinPos[0];
      this.cabinShadowSpot.z = CONFIG.cabinPos[1];
    }
    this.selectedSlot = 0;
    this.day = CONFIG.startDay;
    this.minutes = CONFIG.startMinutes;
    this.flags = { campfireLit: false, shelterBuilt: false };
    this.campfireStage = 0; // 0..4 (yesca, leño1, leño2, encender)
    this.shelterStage = 0;  // 0..6 (posteI, posteD, viga, hoja1, hoja2, hoja3)
    this.shelterPos = [...CONFIG.shelterPos];
    this.campfirePos = [...CONFIG.campfirePos];
    this.canopyPos = [...CONFIG.canopyPos];
    this.cabinPos = [...CONFIG.cabinPos];
    if (this.fireWorldPos) {
      this.fireWorldPos[0] = this.campfirePos[0];
      this.fireWorldPos[1] = getTerrainHeight(this.campfirePos[0], this.campfirePos[1]) + 0.55;
      this.fireWorldPos[2] = this.campfirePos[1];
    }
    this.journalReturnState = STATES.PLAYING;
    if (this.keys && this.keys.clear) this.keys.clear();
    this.joyVec = { x: 0, y: 0 };
    this.isCrouching = false;
    this.isSprinting = false;
    this.currentEyeHeight = CONFIG.eyeHeight;
    this.isZoomed = false;
    this.currentFov = CONFIG.fovRad;
    this.holdingAction = false;
    this.holdProgress = 0;
    this.holdCrackleTimer = 0;
    this.lightningFlash = 0;
    this.accumulator = 0;
    this.wakeAnimTimer = 0;
    this.unlockedJournal = new Set();
    this.pickups = [];
    this.palmTrees = [];
    this.crabs = [];
    this.secrets = [];
    this.colliders = [];
    this.activeTarget = null;

    // Partículas (object pooling)
    this.particles = [];
    for (let i = 0; i < CONFIG.particlePoolSize; i++) {
      this.particles.push({
        active: false,
        kind: 0, // 0 humo, 1 fuego
        x: 0, y: 0, z: 0,
        vx: 0, vy: 0, vz: 0,
        life: 0, maxLife: 1,
        scale: 0.2
      });
    }

    // Timing
    this.lastTs = 0;
    this.accumulator = 0;
    this.simTime = 0;
    this.stepTimer = 0;
    this.crackleTimer = 0;
    this.smokeSpawnTimer = 0;
    this.hudTimer = 0;
    this.toastTimer = 0;
    this.radioSubTimer = 0;
    this.rescueFlare = null;
    this.microIntroTimer = null;
    this.microIntroCb = null;
    this.saveTimer = null;
    this.prologueTimer = null;
    this.fpsAccum = 0;
    this.fpsFrames = 0;
    this.currentFps = 0;
    this.trisDrawn = 0;

    this.initWebGL();
    this.buildWorldData();
    this.buildHotbar();
    this.bindEvents();
    this.resize();
    this.checkSavedGame();
    this.enterPrologue();

    requestAnimationFrame((ts) => this.loop(ts));
  }

  bindDom() {
    const byId = (id) => document.getElementById(id);
    return {
      prologue: byId("prologue-overlay"),
      prologueLines: document.querySelectorAll(".prologue-line"),
      prologueLinesWrap: byId("prologue-lines"),
      prologueNameWrap: byId("prologue-name-wrap"),
      prologueKeys: byId("prologue-keys"),
      saveSummary: byId("save-summary"),
      prologueTypewriter: byId("prologue-typewriter"),
      playerNameInput: byId("player-name-input"),
      btnStart: byId("btn-start"),
      btnContinue: byId("btn-continue"),
      btnTitleControls: byId("btn-title-controls"),
      btnStartIsland: byId("btn-start-island"),
      btnDeleteSave: byId("btn-delete-save"),
      btnPauseControls: byId("btn-pause-controls"),
      controlsModal: byId("controls-modal"),
      btnControlsClose: byId("btn-controls-close"),
      btnCtrlMute: byId("btn-ctrl-mute"),
      btnCtrlQuality: byId("btn-ctrl-quality"),
      ctrlSensSlider: byId("ctrl-sens-slider"),
      ctrlSensVal: byId("ctrl-sens-val"),
      ctrlVolSlider: byId("ctrl-vol-slider"),
      ctrlVolVal: byId("ctrl-vol-val"),
      btnExportSave: byId("btn-export-save"),
      btnImportSave: byId("btn-import-save"),
      inputImportSave: byId("input-import-save"),
      hud: byId("hud"),
      clock: byId("hud-clock"),
      barHealth: byId("bar-health"),
      barEnergy: byId("bar-energy"),
      barHunger: byId("bar-hunger"),
      barThirst: byId("bar-thirst"),
      valHealth: byId("val-health"),
      valEnergy: byId("val-energy"),
      valHunger: byId("val-hunger"),
      valThirst: byId("val-thirst"),
      oxygenRow: byId("oxygen-row"),
      barOxygen: byId("bar-oxygen"),
      valOxygen: byId("val-oxygen"),
      warmthRow: byId("warmth-row"),
      barWarmth: byId("bar-warmth"),
      valWarmth: byId("val-warmth"),
      wetnessRow: byId("wetness-row"),
      barWetness: byId("bar-wetness"),
      valWetness: byId("val-wetness"),
      moraleRow: byId("morale-row"),
      barMorale: byId("bar-morale"),
      valMorale: byId("val-morale"),
      hudConditions: byId("hud-conditions"),
      btnPause: byId("btn-pause"),
      pauseModal: byId("pause-modal"),
      btnResume: byId("btn-resume"),
      btnPauseGuide: byId("btn-pause-guide"),
      btnPauseJournal: byId("btn-pause-journal"),
      btnPauseMute: byId("btn-pause-mute"),
      btnPauseQuality: byId("btn-pause-quality"),
      btnPauseRestart: byId("btn-pause-restart"),
      btnGuide: byId("btn-guide"),
      guideModal: byId("guide-modal"),
      guideList: byId("guide-list"),
      btnGuideClose: byId("btn-guide-close"),
      btnInventory: byId("btn-inventory"),
      inventoryModal: byId("inventory-modal"),
      inventoryGrid: byId("inventory-grid"),
      btnInventoryClose: byId("btn-inventory-close"),
      btnJournal: byId("btn-journal"),
      btnMute: byId("btn-mute"),
      btnHand: byId("btn-hand"),
      btnFullscreen: byId("btn-fullscreen"),
      rotateOverlay: byId("rotate-overlay"),
      btnRotateFs: byId("btn-rotate-fs"),
      btnRotateDismiss: byId("btn-rotate-dismiss"),
      btnQuality: byId("btn-quality"),
      btnDebug: byId("btn-debug"),
      debugPanel: byId("debug-panel"),
      eyelids: byId("eyelids"),
      btnShipPause: byId("btn-ship-pause"),
      btnShipMute: byId("btn-ship-mute"),
      btnShipQuality: byId("btn-ship-quality"),
      shipPrompt: byId("ship-prompt"),
      shipHud: byId("ship-hud"),
      shipObjective: byId("ship-objective"),
      btnSkipShip: byId("btn-skip-ship"),
      shipDialogue: byId("ship-dialogue"),
      shipSpeaker: byId("ship-speaker"),
      shipText: byId("ship-text"),
      lightningFlash: byId("lightning-flash"),
      damageVignette: byId("damage-vignette"),
      coldVignette: byId("cold-vignette"),
      adminPanel: byId("admin-panel"),
      admRes: byId("adm-res"),
      admFood: byId("adm-food"),
      admHeal: byId("adm-heal"),
      admMorale: byId("adm-morale"),
      admDry: byId("adm-dry"),
      admHurt: byId("adm-hurt"),
      admTime: byId("adm-time"),
      admDay: byId("adm-day"),
      admNight: byId("adm-night"),
      admWeather: byId("adm-weather"),
      admBFire: byId("adm-b-fire"),
      admBShelter: byId("adm-b-shelter"),
      admBCanopy: byId("adm-b-canopy"),
      admBFilter: byId("adm-b-filter"),
      admBStill: byId("adm-b-still"),
      admBSmoker: byId("adm-b-smoker"),
      admBWind: byId("adm-b-wind"),
      admBGarden: byId("adm-b-garden"),
      admBCabin: byId("adm-b-cabin"),
      admBCabExt: byId("adm-b-cabext"),
      admGear: byId("adm-gear"),
      admRescue: byId("adm-rescue"),
      admEnding: byId("adm-ending"),
      admTpBeach: byId("adm-tp-beach"),
      admTpCamp: byId("adm-tp-camp"),
      admTpTotem: byId("adm-tp-totem"),
      admTpPeak: byId("adm-tp-peak"),
      admFly: byId("adm-fly"),
      admGod: byId("adm-god"),
      admScare: byId("adm-scare"),
      btnMap: byId("btn-map"),
      mapModal: byId("map-modal"),
      mapCanvas: byId("map-canvas"),
      btnMapClose: byId("btn-map-close"),
      toast: byId("toast"),
      radioSubtitle: byId("radio-subtitle"),
      radioSubtitleText: byId("radio-subtitle-text"),
      microIntro: byId("micro-intro"),
      microIntroText: byId("micro-intro-text"),
      prompt: byId("interact-prompt"),
      holdProgress: byId("hold-progress"),
      holdProgressFill: byId("hold-progress-fill"),
      pauseVersion: byId("pause-version"),
      clickHint: byId("click-hint"),
      hotbar: byId("hotbar"),
      touchControls: byId("touch-controls"),
      joystickZone: byId("joystick-zone"),
      joystickKnob: byId("joystick-knob"),
      lookZone: byId("look-zone"),
      btnTouchAction: byId("btn-touch-action"),
      journalModal: byId("journal-modal"),
      journalEntries: byId("journal-entries"),
      journalHeading: byId("journal-heading"),
      journalTabs: Array.from(document.querySelectorAll(".jtab-btn")),
      btnJournalClose: byId("btn-journal-close"),
      gameover: byId("gameover-overlay"),
      gameoverSummary: byId("gameover-summary"),
      btnRestart: byId("btn-restart"),
      victoryOverlay: byId("victory-overlay"),
      victorySummary: byId("victory-summary"),
      btnVictoryContinue: byId("btn-victory-continue"),
      btnVictoryRestart: byId("btn-victory-restart"),
      webglError: byId("webgl-error")
    };
  }

  createInitialPlayer() {
    return {
      x: 0,
      z: 4.5,
      yaw: 0, // mirando hacia -Z (playa, palmeras, colinas)
      pitch: -0.05
    };
  }

  initWebGL() {
    const gl = this.gl;
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);

    this.progLit = createProgram(gl, SHADERS.VS_LIT, SHADERS.FS_LIT);
    this.progWater = createProgram(gl, SHADERS.VS_WATER, SHADERS.FS_WATER);
    this.progFlat = createProgram(gl, SHADERS.VS_FLAT, SHADERS.FS_FLAT);
    this.progStars = createProgram(gl, SHADERS.VS_STARS, SHADERS.FS_STARS);
    this.progSky = createProgram(gl, SHADERS.VS_SKY, SHADERS.FS_SKY);
    this.progShadow = createProgram(gl, SHADERS.VS_SHADOW, SHADERS.FS_SHADOW);

    this.hasDepthTex = Boolean(gl.getExtension("WEBGL_depth_texture"));
    this.detailTex = createDetailTexture(gl);
    this.shadowTex = createShadowTexture(gl);
    this.silhouetteTex = createSilhouetteTexture(gl);

    this.locLit = {
      aPos: gl.getAttribLocation(this.progLit, "aPos"),
      aNormal: gl.getAttribLocation(this.progLit, "aNormal"),
      aColor: gl.getAttribLocation(this.progLit, "aColor"),
      uViewProj: gl.getUniformLocation(this.progLit, "uViewProj"),
      uModel: gl.getUniformLocation(this.progLit, "uModel"),
      uTime: gl.getUniformLocation(this.progLit, "uTime"),
      uWindStrength: gl.getUniformLocation(this.progLit, "uWindStrength"),
      uSunDir: gl.getUniformLocation(this.progLit, "uSunDir"),
      uSunColor: gl.getUniformLocation(this.progLit, "uSunColor"),
      uHemiSky: gl.getUniformLocation(this.progLit, "uHemiSky"),
      uHemiGround: gl.getUniformLocation(this.progLit, "uHemiGround"),
      uFirePos: gl.getUniformLocation(this.progLit, "uFirePos"),
      uFireIntensity: gl.getUniformLocation(this.progLit, "uFireIntensity"),
      uTorchPos: gl.getUniformLocation(this.progLit, "uTorchPos"),
      uTorchIntensity: gl.getUniformLocation(this.progLit, "uTorchIntensity"),
      uFogColor: gl.getUniformLocation(this.progLit, "uFogColor"),
      uFogNear: gl.getUniformLocation(this.progLit, "uFogNear"),
      uFogFar: gl.getUniformLocation(this.progLit, "uFogFar"),
      uCamPos: gl.getUniformLocation(this.progLit, "uCamPos"),
      uDetailTex: gl.getUniformLocation(this.progLit, "uDetailTex"),
      uDetailStrength: gl.getUniformLocation(this.progLit, "uDetailStrength"),
      uUltraFX: gl.getUniformLocation(this.progLit, "uUltraFX")
    };

    this.locSky = {
      aPos: gl.getAttribLocation(this.progSky, "aPos"),
      uCamFwd: gl.getUniformLocation(this.progSky, "uCamFwd"),
      uCamRight: gl.getUniformLocation(this.progSky, "uCamRight"),
      uCamUp: gl.getUniformLocation(this.progSky, "uCamUp"),
      uTanHalfFov: gl.getUniformLocation(this.progSky, "uTanHalfFov"),
      uAspect: gl.getUniformLocation(this.progSky, "uAspect"),
      uSunDir: gl.getUniformLocation(this.progSky, "uSunDir"),
      uSkyZenith: gl.getUniformLocation(this.progSky, "uSkyZenith"),
      uSkyHorizon: gl.getUniformLocation(this.progSky, "uSkyHorizon"),
      uSunGlowColor: gl.getUniformLocation(this.progSky, "uSunGlowColor"),
      uSunVis: gl.getUniformLocation(this.progSky, "uSunVis"),
      uSkyFX: gl.getUniformLocation(this.progSky, "uSkyFX"),
      uTime: gl.getUniformLocation(this.progSky, "uTime")
    };

    this.locShadow = {
      aPos: gl.getAttribLocation(this.progShadow, "aPos"),
      aUv: gl.getAttribLocation(this.progShadow, "aUv"),
      uViewProj: gl.getUniformLocation(this.progShadow, "uViewProj"),
      uModel: gl.getUniformLocation(this.progShadow, "uModel"),
      uShadowTex: gl.getUniformLocation(this.progShadow, "uShadowTex"),
      uAlpha: gl.getUniformLocation(this.progShadow, "uAlpha"),
      uColor: gl.getUniformLocation(this.progShadow, "uColor")
    };

    this.locStars = {
      aPos: gl.getAttribLocation(this.progStars, "aPos"),
      uViewProj: gl.getUniformLocation(this.progStars, "uViewProj"),
      uPointSize: gl.getUniformLocation(this.progStars, "uPointSize"),
      uAlpha: gl.getUniformLocation(this.progStars, "uAlpha")
    };

    this.locWater = {
      aPos: gl.getAttribLocation(this.progWater, "aPos"),
      aColor: gl.getAttribLocation(this.progWater, "aColor"),
      uViewProj: gl.getUniformLocation(this.progWater, "uViewProj"),
      uModel: gl.getUniformLocation(this.progWater, "uModel"),
      uTime: gl.getUniformLocation(this.progWater, "uTime"),
      uCamPos: gl.getUniformLocation(this.progWater, "uCamPos"),
      uSunDir: gl.getUniformLocation(this.progWater, "uSunDir"),
      uSunColor: gl.getUniformLocation(this.progWater, "uSunColor"),
      uHemiSky: gl.getUniformLocation(this.progWater, "uHemiSky"),
      uHemiGround: gl.getUniformLocation(this.progWater, "uHemiGround"),
      uFogColor: gl.getUniformLocation(this.progWater, "uFogColor"),
      uFogNear: gl.getUniformLocation(this.progWater, "uFogNear"),
      uFogFar: gl.getUniformLocation(this.progWater, "uFogFar"),
      uDetailTex: gl.getUniformLocation(this.progWater, "uDetailTex"),
      uDetailStrength: gl.getUniformLocation(this.progWater, "uDetailStrength"),
      uUltraFX: gl.getUniformLocation(this.progWater, "uUltraFX")
    };

    this.locFlat = {
      aPos: gl.getAttribLocation(this.progFlat, "aPos"),
      aColor: gl.getAttribLocation(this.progFlat, "aColor"),
      uViewProj: gl.getUniformLocation(this.progFlat, "uViewProj"),
      uModel: gl.getUniformLocation(this.progFlat, "uModel"),
      uFogColor: gl.getUniformLocation(this.progFlat, "uFogColor"),
      uFogNear: gl.getUniformLocation(this.progFlat, "uFogNear"),
      uFogFar: gl.getUniformLocation(this.progFlat, "uFogFar"),
      uTint: gl.getUniformLocation(this.progFlat, "uTint")
    };

    this.meshes = this.buildMeshes(gl);
    this.shipMeshes = this.buildShipMeshes(gl);
  }

  buildShipMeshes(gl) { return buildShipMeshesView(this, gl); }

  buildMeshes(gl) {
    // 1. Gran isla tropical (~8x área: 680 x 320 m tierra + mar amplio)
    const world = new MeshBuilder();
    const xMin = -340, xMax = 340, zMin = -320, zMax = 160;
    const nx = 84, nz = 76;
    const dx = (xMax - xMin) / nx;
    const dz = (zMax - zMin) / nz;

    for (let ix = 0; ix < nx; ix++) {
      for (let iz = 0; iz < nz; iz++) {
        const x0 = xMin + ix * dx;
        const x1 = x0 + dx;
        const z0 = zMin + iz * dz;
        const z1 = z0 + dz;
        const y00 = getTerrainHeight(x0, z0);
        const y10 = getTerrainHeight(x1, z0);
        const y11 = getTerrainHeight(x1, z1);
        const y01 = getTerrainHeight(x0, z1);
        const avgY = (y00 + y10 + y11 + y01) * 0.25;
        const avgZ = (z0 + z1) * 0.5;
        const avgX = (x0 + x1) * 0.5;

        let col;
        const sDist = Math.abs(avgX - getStreamXAt(avgZ));
        const tint = 0.92 + Math.abs(pseudoNoise(avgX * 0.7, avgZ * 0.7)) * 0.14;
        if (avgY < -0.5) {
          col = [0.58 * tint, 0.62 * tint, 0.52 * tint]; // fondo marino
        } else if (avgZ < 11 && avgZ > -30 && sDist < 1.8 && avgY < 0.45) {
          col = [0.6 * tint, 0.56 * tint, 0.44 * tint]; // lecho de guijarros
        } else if (avgY > 7.5) {
          col = [0.46 * tint, 0.44 * tint, 0.4 * tint]; // cima rocosa de montaña
        } else if (avgY > 3.2 || avgZ < -36) {
          col = [0.22 * tint, 0.46 * tint, 0.24 * tint]; // colinas verdes
        } else if (avgY > 1.2 || avgZ < -14) {
          col = [0.33 * tint, 0.54 * tint, 0.26 * tint]; // interior tropical
        } else if (avgY < 0.15) {
          col = [0.72 * tint, 0.65 * tint, 0.48 * tint]; // arena húmeda
        } else {
          col = [0.85 * tint, 0.78 * tint, 0.57 * tint]; // arena natural suave
        }

        world.quad([x0, y00, z0], [x1, y10, z0], [x1, y11, z1], [x0, y01, z1], col);
      }
    }

    // Árboles tropicales de copa ancha (selva interior, con vertex AO oscuro en la base)
    const broadleaf = [
      [-26, -34, 8.2], [-42, -46, 9.0], [-52, -52, 8.6], [-32, -58, 9.4],
      [-14, -46, 8.8], [18, -42, 8.5], [34, -48, 9.2], [48, -56, 8.9],
      [56, -42, 8.4], [42, -26, 7.8], [-38, -24, 8.0], [26, -62, 9.1],
      [62, -60, 9.3], [-68, -44, 8.5], [-74, -68, 9.0], [74, -52, 8.7]
    ];
    for (let i = 0; i < broadleaf.length; i++) {
      const [bx, bz, bh] = broadleaf[i];
      const by = getTerrainHeight(bx, bz) - 0.15;
      world.cylinder(bx, by, bz, 0.52, 0.34, bh * 0.58, 6, [0.27, 0.18, 0.11]); // base oscura (vertex AO)
      world.cylinder(bx, by + bh * 0.55, bz, 0.34, 0.24, bh * 0.35, 6, [0.36, 0.24, 0.14]);
      world.rock(bx, by + bh * 0.85, bz, 3.2, 1.9, 3.0, [0.18, 0.42, 0.19], i * 1.1);
      world.rock(bx + 1.4, by + bh * 0.78, bz - 0.9, 2.2, 1.4, 2.1, [0.22, 0.48, 0.21], i * 2.3);
      world.rock(bx - 1.3, by + bh * 0.8, bz + 1.1, 2.3, 1.4, 2.2, [0.16, 0.38, 0.17], i * 3.1);
      this.colliders.push({ x: bx, z: bz, r: 0.75 });
      this.shadowSpots.push({ x: bx, z: bz, r: 3.4, a: 0.52 });
    }

    // Racimos de bambú alto (solo al adentrarse en la isla, con hojas superiores)
    for (let i = 0; i < 10; i++) {
      const bz = -40 + i * 2.4;
      const side = i % 2 === 0 ? 3.2 : -3.2;
      const bx = getStreamXAt(bz) + side;
      const by = getTerrainHeight(bx, bz) - 0.1;
      for (let s = 0; s < 3; s++) {
        const ox = (s - 1) * 0.32;
        const oz = ((s * 7) % 3 - 1) * 0.28;
        const bh = 4.6 + (s % 2) * 1.2;
        world.cylinder(bx + ox, by, bz + oz, 0.11, 0.08, bh, 4, [0.3, 0.52, 0.22], ox * 0.35, oz * 0.25);
        // Nudos y hojas pequeñas en la punta
        world.box(bx + ox * 1.35, by + bh * 0.92, bz + oz * 1.25, 0.72, 0.08, 0.18, [0.24, 0.48, 0.2], s * 1.1);
        world.box(bx + ox * 1.35, by + bh * 0.78, bz + oz * 1.25, 0.62, 0.08, 0.16, [0.2, 0.42, 0.17], s * 2.1);
      }
    }

    // Coníferas / árboles de montaña en laderas y alrededores de la cima
    const pines = [
      [-18, -54, 6.2], [-10, -72, 6.8], [12, -70, 6.5], [22, -56, 6.0],
      [-26, -68, 7.0], [28, -68, 6.6], [0, -82, 7.2], [-16, -84, 6.4],
      [18, -82, 6.9], [-44, -76, 6.7], [44, -78, 6.5], [54, -84, 6.8]
    ];
    for (let i = 0; i < pines.length; i++) {
      const [px, pz, ph] = pines[i];
      const py = getTerrainHeight(px, pz) - 0.15;
      world.cylinder(px, py, pz, 0.32, 0.18, ph * 0.45, 5, [0.28, 0.19, 0.12]);
      world.rock(px, py + ph * 0.42, pz, 2.0, 2.2, 2.0, [0.16, 0.34, 0.2], i * 0.7);
      world.rock(px, py + ph * 0.72, pz, 1.45, 1.9, 1.45, [0.2, 0.4, 0.23], i * 1.5);
      this.colliders.push({ x: px, z: pz, r: 0.6 });
    }

    // Campamento de sobrevivientes completo (Oeste): refugios en pie, mesa, tendedero, caja salvamento y radio VHF
    const [scx, scz] = CONFIG.survivorCampPos;
    const scy = getTerrainHeight(scx, scz);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      world.rock(scx + Math.cos(a) * 0.85, scy, scz + Math.sin(a) * 0.85, 0.24, 0.19, 0.24, [0.22, 0.22, 0.23], i);
    }
    world.box(scx, scy + 0.08, scz, 0.62, 0.12, 0.62, [0.16, 0.14, 0.13], 0.3); // brasas activas
    world.box(scx - 1.9, scy + 0.22, scz + 0.6, 1.85, 0.36, 0.36, [0.36, 0.24, 0.14], 0.2);
    world.box(scx + 1.9, scy + 0.22, scz - 0.5, 1.75, 0.36, 0.36, [0.36, 0.24, 0.14], -0.4);
    world.box(scx + 0.1, scy + 0.22, scz + 2.2, 1.9, 0.34, 0.34, [0.35, 0.23, 0.13], 0.05);
    // Refugio A-frame #1 en pie (noroeste)
    const addCampTent = (tx, tz, rotY, clothCol) => {
      const ty = getTerrainHeight(tx, tz);
      const ca = Math.cos(rotY), sa = Math.sin(rotY);
      const rx = (lx, lz) => tx + lx * ca - lz * sa;
      const rz = (lx, lz) => tz + lx * sa + lz * ca;
      for (const lz of [-1.45, 1.45]) {
        world.cylinder(rx(0, lz), ty, rz(0, lz), 0.08, 0.06, 2.05, 5, [0.34, 0.22, 0.13]);
      }
      world.box(tx, ty + 1.96, tz, 0.12, 0.12, 3.2, [0.32, 0.21, 0.12], rotY);
      world.quad([rx(0, 1.55), ty + 1.96, rz(0, 1.55)], [rx(-1.35, 1.55), ty + 0.05, rz(-1.35, 1.55)], [rx(-1.35, -1.55), ty + 0.05, rz(-1.35, -1.55)], [rx(0, -1.55), ty + 1.96, rz(0, -1.55)], clothCol);
      world.quad([rx(0, -1.55), ty + 1.96, rz(0, -1.55)], [rx(1.35, -1.55), ty + 0.05, rz(1.35, -1.55)], [rx(1.35, 1.55), ty + 0.05, rz(1.35, 1.55)], [rx(0, 1.55), ty + 1.96, rz(0, 1.55)], clothCol);
      this.colliders.push({ x: tx, z: tz, r: 1.15 });
    };
    addCampTent(scx - 4.4, scz - 2.6, 0.55, [0.46, 0.43, 0.32]);
    addCampTent(scx + 3.8, scz - 3.8, -0.65, [0.28, 0.46, 0.24]);
    addCampTent(scx - 0.6, scz - 6.4, 0.05, [0.36, 0.42, 0.48]);
    // Mesa rústica con suministros + estante de secado
    world.box(scx - 0.6, scy + 0.72, scz - 3.6, 1.65, 0.1, 0.92, [0.44, 0.30, 0.18], 0.1);
    for (const [lx, lz] of [[-0.65, -0.35], [0.65, -0.35], [-0.65, 0.35], [0.65, 0.35]]) {
      world.cylinder(scx - 0.6 + lx, scy, scz - 3.6 + lz, 0.06, 0.05, 0.72, 4, [0.30, 0.20, 0.12]);
    }
    world.box(scx - 0.85, scy + 0.85, scz - 3.62, 0.36, 0.18, 0.28, [0.76, 0.70, 0.56], 0.2); // cuaderno/botiquín
    world.cylinder(scx - 0.32, scy + 0.77, scz - 3.55, 0.08, 0.08, 0.16, 6, [0.62, 0.60, 0.54]);
    this.colliders.push({ x: scx - 0.6, z: scz - 3.6, r: 0.78 });
    // Estante de secado
    world.cylinder(scx + 4.4, scy, scz + 1.2, 0.06, 0.05, 1.8, 4, [0.32, 0.22, 0.13]);
    world.cylinder(scx + 4.4, scy, scz + 3.2, 0.06, 0.05, 1.8, 4, [0.32, 0.22, 0.13]);
    world.box(scx + 4.4, scy + 1.72, scz + 2.2, 0.09, 0.09, 2.2, [0.34, 0.23, 0.14], 0);
    world.box(scx + 4.4, scy + 1.32, scz + 1.75, 0.06, 0.65, 0.52, [0.74, 0.68, 0.52], 0);
    world.box(scx + 4.4, scy + 1.36, scz + 2.55, 0.06, 0.58, 0.45, [0.78, 0.34, 0.18], 0);
    // Poste de señalización con paño visible entre árboles
    world.cylinder(scx - 4.8, scy, scz + 2.8, 0.09, 0.06, 4.6, 5, [0.34, 0.22, 0.13]);
    world.box(scx - 4.1, scy + 4.1, scz + 2.8, 1.35, 0.58, 0.08, [0.88, 0.34, 0.16], 0.1);
    // Caja naranja de salvamento y salvavidas del M/V Christine
    world.box(scx + 2.6, scy + 0.34, scz + 1.6, 0.92, 0.68, 0.62, [0.82, 0.31, 0.12], -0.25);
    world.box(scx + 2.6, scy + 0.72, scz + 1.6, 0.58, 0.08, 0.36, [0.95, 0.92, 0.85], -0.25);
    this.colliders.push({ x: scx + 2.6, z: scz + 1.6, r: 0.58 });
    // Mochila gastada, latas de conserva y caja con radio VHF improvisada
    world.box(scx - 1.55, scy + 0.32, scz + 0.92, 0.48, 0.52, 0.28, [0.34, 0.36, 0.24], 0.25);
    world.box(scx - 1.55, scy + 0.46, scz + 1.04, 0.36, 0.18, 0.12, [0.24, 0.26, 0.18], 0.25);
    world.cylinder(scx + 0.72, scy, scz + 0.62, 0.09, 0.09, 0.16, 6, [0.58, 0.56, 0.52]);
    world.cylinder(scx + 0.95, scy, scz + 0.48, 0.08, 0.08, 0.14, 6, [0.52, 0.42, 0.34]);
    world.box(scx + 1.5, scy + 0.26, scz - 1.2, 0.76, 0.52, 0.56, [0.42, 0.30, 0.18], -0.2); // caja de madera
    world.box(scx + 1.5, scy + 0.64, scz - 1.2, 0.46, 0.24, 0.32, [0.22, 0.24, 0.26], -0.2); // radio VHF
    world.cylinder(scx + 1.66, scy + 0.74, scz - 1.24, 0.018, 0.012, 1.35, 5, [0.68, 0.70, 0.72]); // antena VHF
    this.colliders.push({ x: scx + 1.5, z: scz - 1.2, r: 0.48 });

    // Puntos de interés repartidos por la gran isla (restos costeros y claros antiguos)
    const addBeachWreck = (wx, wz, rot) => {
      const wy = getTerrainHeight(wx, wz);
      world.box(wx, wy + 0.26, wz, 1.15, 0.52, 0.72, [0.46, 0.32, 0.18], rot);
      world.cylinder(wx + 1.2, wy, wz + 0.5, 0.34, 0.32, 0.85, 7, [0.38, 0.26, 0.16]);
      world.box(wx - 1.3, wy + 0.1, wz - 0.6, 2.2, 0.12, 0.38, [0.34, 0.24, 0.15], rot + 0.6);
      world.box(wx + 0.4, wy + 0.12, wz - 1.2, 0.58, 0.22, 0.44, [0.84, 0.32, 0.14], -rot); // resto naranja
    };
    addBeachWreck(-215, 2.5, 0.35);
    addBeachWreck(210, 2.2, -0.45);
    const addOldCamp = (ox, oz) => {
      const oy = getTerrainHeight(ox, oz);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        world.rock(ox + Math.cos(a) * 0.65, oy, oz + Math.sin(a) * 0.65, 0.2, 0.16, 0.2, [0.22, 0.22, 0.23], i);
      }
      world.box(ox + 1.5, oy + 0.14, oz - 0.9, 1.35, 0.1, 1.1, [0.34, 0.24, 0.18], 0.4); // chapa oxidada
      world.cylinder(ox - 1.4, oy, oz + 0.8, 0.08, 0.06, 1.9, 4, [0.28, 0.20, 0.13]);
    };
    addOldCamp(115, -135);
    addOldCamp(-80, -210);

    // Asentamiento oculto de los náufragos antiguos / tribu (lejos en la selva oscura del Este: [195, -210])
    const [tx, tz] = CONFIG.tribeTotemPos;
    const ty = getTerrainHeight(tx, tz);
    // Tótem central con restos viejos (poste, travesaños, chapas/calavera)
    world.cylinder(tx, ty, tz, 0.24, 0.16, 4.8, 6, [0.28, 0.19, 0.12]);
    world.box(tx, ty + 3.25, tz, 2.8, 0.18, 0.18, [0.30, 0.20, 0.13], 0.15);
    world.box(tx, ty + 2.65, tz, 2.1, 0.14, 0.14, [0.25, 0.17, 0.11], -0.28);
    world.box(tx - 1.15, ty + 2.55, tz, 0.08, 1.05, 0.08, [0.58, 0.54, 0.44], 0.08);
    world.box(tx + 1.15, ty + 2.45, tz, 0.08, 0.95, 0.08, [0.46, 0.34, 0.24], -0.1);
    world.rock(tx, ty + 3.9, tz, 0.38, 0.46, 0.34, [0.76, 0.72, 0.62], 0.9);
    this.colliders.push({ x: tx, z: tz, r: 0.55 });
    // 3 tótems de advertencia flanqueando la entrada sur/oeste/este
    for (const [wx, wz, rot] of [[tx - 6.8, tz + 8.6, 0.35], [tx + 6.4, tz + 8.0, -0.3], [tx - 10.2, tz + 1.8, 0.65]]) {
      const wy = getTerrainHeight(wx, wz);
      world.cylinder(wx, wy, wz, 0.14, 0.09, 3.25, 5, [0.26, 0.18, 0.12]);
      world.box(wx, wy + 2.25, wz, 1.35, 0.12, 0.12, [0.28, 0.19, 0.12], rot);
      world.rock(wx, wy + 2.8, wz, 0.24, 0.28, 0.22, [0.72, 0.68, 0.58], rot + 1.2);
      this.colliders.push({ x: wx, z: wz, r: 0.35 });
    }
    // Semicírculo amplio de 14 estacas inclinadas alrededor de la aldea
    for (let i = 0; i < 14; i++) {
      const ang = Math.PI * 0.76 + (i / 13) * Math.PI * 1.48;
      const sx = tx + Math.cos(ang) * 14.2;
      const sz = tz + Math.sin(ang) * 13.4;
      const sy = getTerrainHeight(sx, sz);
      world.cylinder(sx, sy - 0.15, sz, 0.15, 0.04, 2.5 + (i % 3) * 0.4, 5, [0.22, 0.16, 0.11]);
      this.colliders.push({ x: sx, z: sz, r: 0.34 });
    }
    // 4 chozas/refugios oscuros hechos con ramas y chapas oxidadas de un naufragio anterior
    const addTribeHut = (hx, hz, rotY) => {
      const hy = getTerrainHeight(hx, hz);
      const ca = Math.cos(rotY), sa = Math.sin(rotY);
      const rx = (lx, lz) => hx + lx * ca - lz * sa;
      const rz = (lx, lz) => hz + lx * sa + lz * ca;
      for (const lz of [-1.5, 1.5]) {
        world.cylinder(rx(0, lz), hy, rz(0, lz), 0.1, 0.07, 2.35, 5, [0.22, 0.15, 0.10]);
      }
      world.quad([rx(0, 1.6), hy + 2.25, rz(0, 1.6)], [rx(-1.65, 1.6), hy + 0.04, rz(-1.65, 1.6)], [rx(-1.65, -1.6), hy + 0.04, rz(-1.65, -1.6)], [rx(0, -1.6), hy + 2.25, rz(0, -1.6)], [0.22, 0.19, 0.16]);
      world.quad([rx(0, -1.6), hy + 2.25, rz(0, -1.6)], [rx(1.65, -1.6), hy + 0.04, rz(1.65, -1.6)], [rx(1.65, 1.6), hy + 0.04, rz(1.65, 1.6)], [rx(0, 1.6), hy + 2.25, rz(0, 1.6)], [0.28, 0.20, 0.15]);
      world.box(rx(1.38, 0), hy + 0.45, rz(1.38, 0), 0.12, 0.88, 1.32, [0.36, 0.22, 0.15], rotY);
      this.colliders.push({ x: hx, z: hz, r: 1.35 });
    };
    addTribeHut(tx - 7.4, tz - 2.6, 0.72);
    addTribeHut(tx + 7.6, tz - 3.0, -0.78);
    addTribeHut(tx - 3.2, tz - 8.8, 0.18);
    addTribeHut(tx + 3.6, tz - 8.4, -0.22);
    // Colgador ritual con tiras/restos viejos y segundo brasero lateral
    const rkY = getTerrainHeight(tx + 5.8, tz + 3.2);
    world.cylinder(tx + 5.8, rkY, tz + 2.0, 0.08, 0.06, 2.2, 4, [0.26, 0.18, 0.12]);
    world.cylinder(tx + 5.8, rkY, tz + 4.4, 0.08, 0.06, 2.2, 4, [0.26, 0.18, 0.12]);
    world.box(tx + 5.8, rkY + 2.1, tz + 3.2, 0.1, 0.1, 2.6, [0.28, 0.19, 0.12], 0);
    world.box(tx + 5.8, rkY + 1.55, tz + 2.6, 0.08, 0.82, 0.26, [0.58, 0.20, 0.16], 0);
    world.box(tx + 5.8, rkY + 1.5, tz + 3.8, 0.08, 0.78, 0.26, [0.68, 0.64, 0.54], 0);
    const brY = getTerrainHeight(tx - 5.2, tz + 3.8);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      world.rock(tx - 5.2 + Math.cos(a) * 0.72, brY, tz + 3.8 + Math.sin(a) * 0.72, 0.22, 0.18, 0.22, [0.18, 0.18, 0.19], i + 4);
    }
    // Gran hoguera central en el claro (tx, tz + 3.2)
    const tfy = getTerrainHeight(tx, tz + 3.2);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      world.rock(tx + Math.cos(a) * 1.15, tfy, tz + 3.2 + Math.sin(a) * 1.15, 0.28, 0.22, 0.28, [0.18, 0.18, 0.19], i + 2);
    }
    world.box(tx, tfy + 0.12, tz + 3.2, 0.85, 0.16, 0.85, [0.16, 0.13, 0.12], 0.4);
    // Caja metálica oxidada con transmisor/antena vieja (primera pieza clave del rescate)
    const trY = getTerrainHeight(tx + 3.2, tz - 1.2);
    world.box(tx + 3.2, trY + 0.28, tz - 1.2, 0.82, 0.56, 0.58, [0.34, 0.22, 0.16], -0.35);
    world.box(tx + 3.2, trY + 0.62, tz - 1.2, 0.48, 0.22, 0.34, [0.24, 0.28, 0.26], -0.35);
    world.cylinder(tx + 3.36, trY + 0.7, tz - 1.26, 0.02, 0.014, 1.15, 5, [0.58, 0.60, 0.62]);
    this.colliders.push({ x: tx + 3.2, z: tz - 1.2, r: 0.52 });

    // Arbustos y helechos tropicales 3D con volumen real (0 draw calls extra)
    for (let i = 0; i < 68; i++) {
      const gx = -46 + ((i * 29.3 + 11.7) % 92);
      const gz = -40 + ((i * 19.1 + 4.3) % 38);
      if (Math.abs(gx - getStreamXAt(gz)) < 2.6) continue;
      if (Math.hypot(gx - CONFIG.campfirePos[0], gz - CONFIG.campfirePos[1]) < 3.0) continue;
      if (Math.hypot(gx - CONFIG.shelterPos[0], gz - CONFIG.shelterPos[1]) < 3.5) continue;
      if (Math.hypot(gx - CONFIG.cabinPos[0], gz - CONFIG.cabinPos[1]) < 5.8) continue;
      const gy = getTerrainHeight(gx, gz);
      if (gy < 0.45) continue;
      const scale = 0.58 + (i % 4) * 0.22;
      const fronds = 5;
      for (let f = 0; f < fronds; f++) {
        const ang = (f / fronds) * Math.PI * 2 + i * 0.7;
        const dx = Math.cos(ang);
        const dz = Math.sin(ang);
        const sx = -dz * 0.22 * scale;
        const sz = dx * 0.22 * scale;
        const len = 0.95 * scale;
        const midY = gy + 0.52 * scale + (f % 2) * 0.1 * scale;
        const tipY = gy + 0.22 * scale;
        const cTop = (i + f) % 2 === 0 ? [0.22, 0.44, 0.18] : [0.27, 0.5, 0.22];
        const pBase = [gx, gy + 0.04, gz];
        const pML = [gx + dx * len * 0.52 + sx, midY, gz + dz * len * 0.52 + sz];
        const pMR = [gx + dx * len * 0.52 - sx, midY, gz + dz * len * 0.52 - sz];
        const pTip = [gx + dx * len, tipY, gz + dz * len];
        world.tri(pBase, pML, pTip, cTop);
        world.tri(pBase, pTip, pMR, cTop);
      }
      if (i % 3 === 0) {
        world.rock(gx, gy, gz, 0.34 * scale, 0.3 * scale, 0.32 * scale, [0.19, 0.36, 0.16], i * 1.1);
      }
    }

    // Palmeras distribuidas por playa, caletas e interior (con cocos que se pueden tumbar)
    const palms = [
      [-9.5, -2.5, 6.2, 0.8, 0.4, 0.2, 2],
      [-13.2, -7.2, 7.1, 1.1, 0.6, 1.1, 1],
      [-6.8, -8.5, 6.6, -0.7, 0.9, 2.0, 2],
      [6.2, -6.4, 6.8, 0.9, 0.8, 2.8, 2],
      [10.2, -1.8, 5.9, -0.8, 0.5, 3.6, 1],
      [17.4, -5.2, 7.2, -1.1, 0.4, 4.4, 2],
      [-1.5, -10.8, 7.4, 0.4, 1.2, 5.2, 1],
      [14.5, -10.5, 6.9, -0.5, 1.1, 0.9, 0],
      [-17.2, 1.6, 6.4, 1.2, 0.5, 1.7, 2],
      [-26.5, -4.2, 6.8, 0.9, 0.6, 2.3, 2],
      [-34.0, -9.5, 7.3, -0.8, 0.5, 3.1, 1],
      [-41.5, -2.8, 6.5, 1.0, 0.4, 0.7, 2],
      [25.2, -3.5, 6.6, -0.7, 0.6, 1.4, 2],
      [33.8, -8.4, 7.0, 0.8, 0.8, 2.9, 1],
      [42.0, -1.5, 6.2, -1.0, 0.4, 4.1, 2],
      [-22.0, -18.5, 7.4, 0.5, 0.9, 0.5, 1],
      [-11.5, -22.8, 6.9, -0.6, 0.7, 1.9, 2],
      [2.4, -24.5, 7.6, 0.8, -0.4, 2.6, 1],
      [18.2, -21.0, 7.1, -0.9, 0.6, 3.7, 2],
      [31.5, -23.5, 6.8, 0.7, 0.5, 4.9, 1],
      [-30.5, -29.0, 7.5, 0.9, 0.8, 1.2, 2],
      [-4.0, -33.2, 7.2, -0.5, 0.7, 2.4, 1],
      [12.5, -34.8, 6.7, 0.6, -0.6, 3.3, 2],
      [26.8, -32.0, 7.0, -0.8, 0.9, 4.6, 1]
    ];
    this.palmTrees = [];
    this.shadowSpots = [];
    for (let i = 0; i < palms.length; i++) {
      const p = palms[i];
      world.palm(p[0], p[1], p[2], p[3], p[4], p[5]);
      this.colliders.push({ x: p[0], z: p[1], r: 0.65 });
      this.shadowSpots.push({ x: p[0] + p[3] * 0.45, z: p[1] + p[4] * 0.45, r: 2.3, a: 0.46 });
      this.palmTrees.push({
        id: "palm_" + i,
        x: p[0],
        z: p[1],
        topX: p[0] + p[3] * 1.15,
        topY: getTerrainHeight(p[0], p[1]) + p[2] - 0.55,
        topZ: p[1] + p[4] * 1.15,
        cocosLeft: p[6],
        initCocos: p[6]
      });
    }

    // Rocas facetadas distribuidas
    const rocks = [
      [-11.5, 3.5, 1.4, 0.9, 1.1, 0.5],
      [8.4, 1.8, 1.1, 0.72, 0.95, 1.9],
      [-6.2, -1.4, 0.75, 0.52, 0.65, 3.1],
      [16.2, 4.8, 1.6, 1.1, 1.3, 4.2],
      [0.6, -9.2, 1.2, 0.85, 1.0, 2.4],
      [-28.4, 2.5, 1.9, 1.3, 1.5, 1.1],
      [-39.2, -16.5, 2.2, 1.6, 1.8, 2.8],
      [29.5, 3.2, 1.8, 1.2, 1.4, 3.9],
      [39.8, -14.2, 2.3, 1.5, 1.9, 0.8],
      [-16.5, -28.0, 2.0, 1.4, 1.6, 2.2],
      [8.5, -27.2, 1.7, 1.1, 1.3, 4.5],
      [22.4, -36.5, 2.4, 1.7, 1.9, 1.6],
      [-24.2, -37.2, 2.1, 1.5, 1.8, 3.4],
      [0.5, -39.5, 2.2, 1.6, 1.7, 5.1]
    ];
    for (const rk of rocks) {
      const ry = getTerrainHeight(rk[0], rk[1]);
      world.rock(rk[0], ry, rk[1], rk[2], rk[3], rk[4], [0.46, 0.45, 0.43], rk[5]);
      this.colliders.push({ x: rk[0], z: rk[1], r: rk[2] * 0.82 });
      this.shadowSpots.push({ x: rk[0], z: rk[1], r: rk[2] * 1.45, a: 0.5 });
    }

    // Anillo de piedras base de la fogata
    const [fx, fz] = this.campfirePos;
    const fy = getTerrainHeight(fx, fz);
    this.fireWorldPos[0] = fx;
    this.fireWorldPos[1] = fy + 0.35;
    this.fireWorldPos[2] = fz;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      world.rock(
        fx + Math.cos(a) * 0.72,
        fy,
        fz + Math.sin(a) * 0.72,
        0.22, 0.18, 0.22,
        [0.45, 0.44, 0.43],
        i * 1.3
      );
    }

    // 2. Agua: mar turquesa (malla animada) y arroyo dulce (sin z-fighting)
    const water = new MeshBuilder();
    const wxMin = -340, wxMax = 340, wzMin = 6.2, wzMax = 240;
    const wnx = 34, wnz = 24;
    const wdx = (wxMax - wxMin) / wnx;
    const wdz = (wzMax - wzMin) / wnz;
    for (let ix = 0; ix < wnx; ix++) {
      for (let iz = 0; iz < wnz; iz++) {
        const x0 = wxMin + ix * wdx;
        const x1 = x0 + wdx;
        const z0 = wzMin + iz * wdz;
        const z1 = z0 + wdz;
        const c = [0.04, 0.34, 0.48]; // color base uniforme (sin tablero de ajedrez)
        water.quad([x0, -0.05, z0], [x1, -0.05, z0], [x1, -0.05, z1], [x0, -0.05, z1], c);
      }
    }

    const stream = new MeshBuilder();
    for (let i = 0; i < 14; i++) {
      const z0 = -13 + i * 1.65;
      const z1 = z0 + 1.65;
      const cx0 = getStreamXAt(z0);
      const cx1 = getStreamXAt(z1);
      const y0 = Math.max(-0.02, getTerrainHeight(cx0, z0) + 0.14);
      const y1 = Math.max(-0.02, getTerrainHeight(cx1, z1) + 0.14);
      const col = i % 2 === 0 ? [0.22, 0.75, 0.88] : [0.18, 0.69, 0.83];
      stream.quad(
        [cx0 - 0.92, y0, z0],
        [cx0 + 0.92, y0, z0],
        [cx1 + 0.92, y1, z1],
        [cx1 - 0.92, y1, z1],
        col
      );
    }

    // 3. Fogata por etapas (yesca, leño 1, leño 2, núcleo encendido)
    const fireStages = [];
    const fTinder = new MeshBuilder();
    fTinder.box(fx, fy + 0.08, fz, 0.42, 0.08, 0.42, [0.56, 0.46, 0.25], 0.3);
    fireStages.push(fTinder.upload(gl));

    const fLog1 = new MeshBuilder();
    fLog1.box(fx - 0.05, fy + 0.15, fz + 0.04, 0.96, 0.15, 0.16, [0.36, 0.22, 0.12], 0.52);
    fireStages.push(fLog1.upload(gl));

    const fLog2 = new MeshBuilder();
    fLog2.box(fx + 0.05, fy + 0.18, fz - 0.04, 0.96, 0.15, 0.16, [0.32, 0.19, 0.1], -0.62);
    fireStages.push(fLog2.upload(gl));

    const fCore = new MeshBuilder();
    fCore.box(fx, fy + 0.26, fz, 0.26, 0.28, 0.26, [1.0, 0.62, 0.18], 0.2);
    fireStages.push(fCore.upload(gl));

    // 4. Refugio lean-to por etapas (poste izq, poste der, viga, hoja 1, hoja 2, hoja 3)
    const [sx, sz] = CONFIG.shelterPos;
    const sy = getTerrainHeight(sx, sz);
    const shelterGhost = new MeshBuilder();
    shelterGhost.cylinder(sx - 1.35, sy, sz + 0.95, 0.085, 0.07, 1.65, 5, [0.88, 0.78, 0.50]);
    shelterGhost.cylinder(sx + 1.35, sy, sz + 0.95, 0.085, 0.07, 1.65, 5, [0.88, 0.78, 0.50]);
    shelterGhost.box(sx, sy + 1.62, sz + 0.95, 2.85, 0.1, 0.1, [0.88, 0.78, 0.50]);

    const shelterStages = [];
    const sPostL = new MeshBuilder();
    sPostL.cylinder(sx - 1.35, sy, sz + 0.95, 0.09, 0.07, 1.7, 5, [0.46, 0.31, 0.18]);
    shelterStages.push(sPostL.upload(gl));

    const sPostR = new MeshBuilder();
    sPostR.cylinder(sx + 1.35, sy, sz + 0.95, 0.09, 0.07, 1.7, 5, [0.46, 0.31, 0.18]);
    shelterStages.push(sPostR.upload(gl));

    const sBeam = new MeshBuilder();
    sBeam.box(sx, sy + 1.65, sz + 0.95, 3.0, 0.12, 0.12, [0.44, 0.29, 0.17]);
    shelterStages.push(sBeam.upload(gl));

    const roofCols = [
      [0.28, 0.56, 0.25],
      [0.34, 0.62, 0.29],
      [0.26, 0.53, 0.23]
    ];
    for (let i = 0; i < 3; i++) {
      const rx0 = sx - 1.56 + i * 1.04;
      const rx1 = rx0 + 1.04;
      const sLeaf = new MeshBuilder();
      const th = 0.08;
      // Cara superior
      sLeaf.quad(
        [rx0, sy + 1.7 + th, sz + 1.05],
        [rx1, sy + 1.7 + th, sz + 1.05],
        [rx1, sy + 0.1 + th, sz - 1.25],
        [rx0, sy + 0.1 + th, sz - 1.25],
        roofCols[i]
      );
      // Cara inferior (visible desde dentro/abajo del refugio)
      sLeaf.quad(
        [rx0, sy + 0.1, sz - 1.25],
        [rx1, sy + 0.1, sz - 1.25],
        [rx1, sy + 1.7, sz + 1.05],
        [rx0, sy + 1.7, sz + 1.05],
        [roofCols[i][0] * 0.72, roofCols[i][1] * 0.72, roofCols[i][2] * 0.72]
      );
      // Borde frontal con grosor
      sLeaf.quad(
        [rx0, sy + 1.7, sz + 1.05],
        [rx1, sy + 1.7, sz + 1.05],
        [rx1, sy + 1.7 + th, sz + 1.05],
        [rx0, sy + 1.7 + th, sz + 1.05],
        [roofCols[i][0] * 0.85, roofCols[i][1] * 0.85, roofCols[i][2] * 0.85]
      );
      shelterStages.push(sLeaf.upload(gl));
    }

    const stoneBuilder = new MeshBuilder();
    stoneBuilder.rock(0, 0.12, 0, 0.24, 0.16, 0.2, [0.56, 0.58, 0.6], 1.2);
    const charcoalBuilder = new MeshBuilder();
    charcoalBuilder.rock(0, 0.1, 0, 0.2, 0.12, 0.18, [0.16, 0.17, 0.18], 2.1);
    const fiberBuilder = new MeshBuilder();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      fiberBuilder.box(Math.cos(a) * 0.12, 0.24, Math.sin(a) * 0.12, 0.06, 0.48, 0.06, [0.68, 0.61, 0.32], a);
    }

    // Filtro de agua por capas (4 etapas bushcraft junto al arroyo)
    const [wfx, wfz] = CONFIG.waterFilterPos;
    const wfy = getTerrainHeight(wfx, wfz);
    const waterFilterGhost = new MeshBuilder();
    waterFilterGhost.cylinder(wfx, wfy, wfz, 0.36, 0.28, 1.1, 5, [0.82, 0.74, 0.48]);
    const wfStage1 = new MeshBuilder();
    wfStage1.cylinder(wfx - 0.42, wfy, wfz + 0.3, 0.06, 0.05, 1.65, 4, [0.44, 0.29, 0.16], 0.38, -0.25);
    const wfStage2 = new MeshBuilder();
    wfStage2.cylinder(wfx + 0.42, wfy, wfz + 0.3, 0.06, 0.05, 1.65, 4, [0.44, 0.29, 0.16], -0.38, -0.25);
    wfStage2.cylinder(wfx, wfy, wfz - 0.45, 0.06, 0.05, 1.65, 4, [0.44, 0.29, 0.16], 0, 0.42);
    wfStage2.cylinder(wfx, wfy + 0.72, wfz, 0.14, 0.44, 0.65, 6, [0.32, 0.56, 0.26]); // cono hoja/bambú
    const wfStage3 = new MeshBuilder();
    wfStage3.cylinder(wfx, wfy + 1.08, wfz, 0.32, 0.32, 0.12, 6, [0.58, 0.59, 0.6]); // capa de piedra
    const wfStage4 = new MeshBuilder();
    wfStage4.cylinder(wfx, wfy + 0.92, wfz, 0.28, 0.28, 0.14, 6, [0.18, 0.19, 0.2]); // carbón activo
    const waterFilterStages = [wfStage1.upload(gl), wfStage2.upload(gl), wfStage3.upload(gl), wfStage4.upload(gl)];

    // Destilador solar en la playa (3 etapas bushcraft: hueco/base, embudo hoja, cubierta con piedra)
    const [ssx, ssz] = CONFIG.solarStillPos;
    const ssy = getTerrainHeight(ssx, ssz);
    const ssS1 = new MeshBuilder();
    ssS1.cylinder(ssx, ssy - 0.04, ssz, 0.72, 0.64, 0.22, 7, [0.56, 0.49, 0.34]);
    ssS1.rock(ssx + 0.58, ssy + 0.08, ssz + 0.2, 0.14, 0.1, 0.14, [0.52, 0.53, 0.54], 0.3);
    const ssS2 = new MeshBuilder();
    ssS2.cylinder(ssx, ssy + 0.05, ssz, 0.14, 0.34, 0.26, 6, [0.28, 0.54, 0.24]);
    const ssS3 = new MeshBuilder();
    ssS3.quad([ssx - 0.72, ssy + 0.24, ssz + 0.72], [ssx + 0.72, ssy + 0.24, ssz + 0.72], [ssx + 0.72, ssy + 0.24, ssz - 0.72], [ssx - 0.72, ssy + 0.24, ssz - 0.72], [0.76, 0.86, 0.88]);
    ssS3.rock(ssx, ssy + 0.28, ssz, 0.13, 0.08, 0.13, [0.46, 0.48, 0.5], 0.5);
    const solarStillStages = [ssS1, ssS2, ssS3].map((b) => b.upload(gl));

    // Mallas de objetos soltables y caña de pescar
    const torchDrop = new MeshBuilder();
    torchDrop.box(0, 0.25, 0, 0.07, 0.5, 0.07, [0.46, 0.29, 0.16], 0.2);
    torchDrop.box(0, 0.52, 0, 0.11, 0.11, 0.11, [0.95, 0.58, 0.16], 0);
    const spearDrop = new MeshBuilder();
    spearDrop.box(0, 0.08, 0, 0.05, 0.05, 1.3, [0.52, 0.34, 0.18], 0.4);
    const rodDrop = new MeshBuilder();
    rodDrop.box(0, 0.1, 0, 0.04, 0.04, 1.25, [0.6, 0.42, 0.22], -0.35);
    const rodStick = buildFlatBoxMesh(gl, 0.03, 0.03, 1.38, [0.58, 0.4, 0.21]);
    const rodReel = buildFlatBoxMesh(gl, 0.065, 0.065, 0.065, [0.74, 0.78, 0.82]);
    const rodLine = buildFlatBoxMesh(gl, 0.008, 0.42, 0.008, [0.92, 0.96, 0.98]);
    const tunaBuilder = new MeshBuilder();
    tunaBuilder.box(0, 0, 0, 0.18, 0.22, 0.62, [0.16, 0.36, 0.58], 0);
    tunaBuilder.box(0, 0.02, -0.38, 0.06, 0.28, 0.22, [0.12, 0.28, 0.48], 0);
    const fishTuna = tunaBuilder.upload(gl);

    const axeHandle = buildFlatBoxMesh(gl, 0.05, 0.62, 0.05, [0.46, 0.3, 0.16]);
    const axeHead = buildFlatBoxMesh(gl, 0.19, 0.13, 0.07, [0.62, 0.66, 0.68]);

    // 5. Mallas reutilizables de recolectables, partículas, nubes y aves
    const cocoBuilder = new MeshBuilder();
    cocoBuilder.rock(0, 0.16, 0, 0.24, 0.21, 0.23, [0.43, 0.28, 0.15], 0.7); // coco marrón maduro
    const woodBuilder = new MeshBuilder();
    woodBuilder.box(0, 0.09, 0, 0.95, 0.14, 0.15, [0.42, 0.27, 0.15], 0.2);
    const leafBuilder = new MeshBuilder();
    leafBuilder.tri([-0.65, 0.06, 0], [0, 0.12, -0.28], [0.65, 0.06, 0], [0.27, 0.52, 0.24]);
    leafBuilder.tri([-0.65, 0.06, 0], [0.65, 0.06, 0], [0, 0.12, 0.28], [0.21, 0.44, 0.2]);

    const clouds = [
      { x: -18, y: 21, z: -26, sx: 6.5, sy: 1.5, sz: 3.4, speed: 0.45 },
      { x: 10, y: 23, z: -32, sx: 8.2, sy: 1.7, sz: 4.1, speed: 0.35 },
      { x: -4, y: 19, z: 36, sx: 7.0, sy: 1.4, sz: 3.2, speed: 0.3 }
    ];
    this.clouds = clouds;

    const crabBuilder = new MeshBuilder();
    // Caparazón abombado facetado
    crabBuilder.rock(0, 0.08, 0, 0.22, 0.14, 0.17, [0.78, 0.24, 0.15], 0.4);
    // 6 patas articuladas (3 por lado)
    for (let side of [-1, 1]) {
      for (let k = -1; k <= 1; k++) {
        crabBuilder.box(side * 0.24, 0.05, k * 0.09, 0.18, 0.035, 0.035, [0.68, 0.2, 0.13], side * k * 0.25);
        crabBuilder.box(side * 0.34, 0.025, k * 0.11, 0.08, 0.07, 0.03, [0.62, 0.17, 0.11], 0);
      }
      // Pinzas delanteras levantadas
      crabBuilder.box(side * 0.19, 0.13, 0.19, 0.13, 0.08, 0.1, [0.89, 0.34, 0.18], side * -0.45);
      // Ojos en tallo
      crabBuilder.box(side * 0.08, 0.19, 0.11, 0.03, 0.07, 0.03, [0.15, 0.12, 0.1], 0);
    }

    const aloeBuilder = new MeshBuilder();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      const sx = -dz * 0.08;
      const sz = dx * 0.08;
      aloeBuilder.tri([0, 0.03, 0], [dx * 0.22 + sx, 0.28, dz * 0.22 + sz], [dx * 0.42, 0.12, dz * 0.42], [0.24, 0.62, 0.42]);
      aloeBuilder.tri([0, 0.03, 0], [dx * 0.42, 0.12, dz * 0.42], [dx * 0.22 - sx, 0.28, dz * 0.22 - sz], [0.19, 0.52, 0.35]);
    }

    // Vegetación extra densa sectorizada 4×2 con culling espacial por distancia/vista
    const foliageSectors = [];
    for (let sz = 0; sz < 2; sz++) {
      for (let sx = 0; sx < 4; sx++) {
        foliageSectors.push({
          builder: new MeshBuilder(),
          cx: -240 + sx * 160,
          cz: -220 + sz * 150
        });
      }
    }
    for (let i = 0; i < 1800; i++) {
      const gx = -305 + ((i * 73.1 + 17.3) % 610);
      const gz = -290 + ((i * 41.9 + 9.7) % 290);
      if (Math.abs(gx - getStreamXAt(gz)) < 2.2) continue;
      if (Math.hypot(gx - CONFIG.campfirePos[0], gz - CONFIG.campfirePos[1]) < 2.6) continue;
      if (Math.hypot(gx - CONFIG.shelterPos[0], gz - CONFIG.shelterPos[1]) < 3.2) continue;
      if (Math.hypot(gx - CONFIG.cabinPos[0], gz - CONFIG.cabinPos[1]) < 5.8) continue;
      if (Math.hypot(gx - CONFIG.survivorCampPos[0], gz - CONFIG.survivorCampPos[1]) < 9.5) continue;
      if (Math.hypot(gx - CONFIG.tribeTotemPos[0], gz - CONFIG.tribeTotemPos[1]) < 17.5) continue;
      if (Math.hypot(gx - 115, gz + 135) < 4.5 || Math.hypot(gx + 80, gz + 210) < 4.5) continue;
      const gy = getTerrainHeight(gx, gz);
      if (gy < 0.44) continue;
      const secX = clamp(Math.floor((gx + 320) / 160), 0, 3);
      const secZ = clamp(Math.floor((gz + 300) / 150), 0, 1);
      const foliageExtra = foliageSectors[secZ * 4 + secX].builder;
      const sc = 0.52 + (i % 5) * 0.16;
      const blades = 3;
      for (let b = 0; b < blades; b++) {
        const ang = (b / blades) * Math.PI * 2 + i * 0.9;
        const dx = Math.cos(ang);
        const dz = Math.sin(ang);
        const sx = -dz * 0.18 * sc;
        const sz = dx * 0.18 * sc;
        const isEastDark = gx > 80 && gz < -40;
        const c = isEastDark
          ? ((i + b) % 2 === 0 ? [0.14, 0.3, 0.15] : [0.19, 0.36, 0.18])
          : ((i + b) % 2 === 0 ? [0.22, 0.46, 0.18] : [0.29, 0.54, 0.22]);
        foliageExtra.tri(
          [gx, gy + 0.02, gz],
          [gx + dx * 0.55 * sc + sx, gy + 0.5 * sc, gz + dz * 0.55 * sc + sz],
          [gx + dx * 0.95 * sc, gy + 0.22 * sc, gz + dz * 0.95 * sc],
          c
        );
      }
      if (i % 3 === 0 && gz < -18) {
        // Árbol / silueta de dosel en la gran selva
        const th = 4.4 + (i % 4) * 1.4;
        foliageExtra.cylinder(gx, gy, gz, 0.28, 0.18, th, 5, [0.34, 0.23, 0.14]);
        const cc = gx > 80 ? [0.11, 0.26, 0.14] : [0.17, 0.4, 0.18];
        foliageExtra.rock(gx, gy + th + 0.3, gz, 2.3 + (i % 2) * 0.7, 1.5, 2.2, cc, i);
      } else if (i % 7 === 0) {
        foliageExtra.rock(gx + 0.22, gy, gz - 0.15, 0.18, 0.12, 0.17, [0.49, 0.48, 0.45], i);
      } else if (i % 13 === 0) {
        foliageExtra.box(gx, gy + 0.28 * sc, gz, 0.13, 0.11, 0.13, i % 2 === 0 ? [0.92, 0.78, 0.24] : [0.88, 0.42, 0.36], i);
      }
    }
    const foliageExtraSectors = foliageSectors
      .map((s) => ({ cx: s.cx, cz: s.cz, mesh: s.builder.upload(gl) }))
      .filter((s) => s.mesh.vertexCount > 0);

    // Nubes con volumen multicapa (layout flat 24 bytes: pos + color)
    const cloudVerts = [];
    const addFlatBox = (cx, cy, cz, sx, sy, sz, col) => {
      const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
      const r = col[0], g = col[1], b = col[2];
      const q = (p0, p1, p2, p3) => {
        cloudVerts.push(
          p0[0], p0[1], p0[2], r, g, b,
          p1[0], p1[1], p1[2], r, g, b,
          p2[0], p2[1], p2[2], r, g, b,
          p0[0], p0[1], p0[2], r, g, b,
          p2[0], p2[1], p2[2], r, g, b,
          p3[0], p3[1], p3[2], r, g, b
        );
      };
      const a = [cx - hx, cy - hy, cz + hz], bb = [cx + hx, cy - hy, cz + hz], c = [cx + hx, cy + hy, cz + hz], d = [cx - hx, cy + hy, cz + hz];
      const e = [cx - hx, cy - hy, cz - hz], f = [cx + hx, cy - hy, cz - hz], gg = [cx + hx, cy + hy, cz - hz], h = [cx - hx, cy + hy, cz - hz];
      q(a, bb, c, d); q(f, e, h, gg); q(bb, f, gg, c); q(e, a, d, h); q(d, c, gg, h); q(e, f, bb, a);
    };
    addFlatBox(0, 0, 0, 1.0, 0.75, 0.9, [0.97, 0.98, 1.0]);
    addFlatBox(-0.55, -0.14, 0.12, 0.75, 0.55, 0.72, [0.89, 0.91, 0.95]);
    addFlatBox(0.55, -0.1, -0.08, 0.82, 0.6, 0.78, [0.92, 0.94, 0.98]);
    const cloudArr = new Float32Array(cloudVerts);
    const cloudBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, cloudBuf);
    gl.bufferData(gl.ARRAY_BUFFER, cloudArr, gl.STATIC_DRAW);
    const cloudMesh = { buffer: cloudBuf, vertexCount: cloudArr.length / 6, triCount: cloudArr.length / 18 };

    const secretBuilder = new MeshBuilder();
    secretBuilder.box(0, 0.18, 0, 0.62, 0.36, 0.44, [0.58, 0.42, 0.22], 0.25);
    secretBuilder.box(0, 0.39, 0, 0.34, 0.08, 0.24, [0.94, 0.82, 0.42], 0.25);

    // 150 estrellas dispersas naturalmente en el domo celeste (sin formar anillos)
    const starData = [];
    const hash = (n) => {
      const s = Math.sin(n) * 43758.5453;
      return s - Math.floor(s);
    };
    for (let i = 0; i < 220; i++) {
      const theta = hash(i * 12.9898 + 1.23) * Math.PI * 2;
      const phi = 0.06 + Math.asin(hash(i * 78.233 + 4.56) * 0.99);
      const r = 130;
      starData.push(
        Math.cos(theta) * Math.cos(phi) * r,
        Math.sin(phi) * r,
        Math.sin(theta) * Math.cos(phi) * r
      );
    }
    const starBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, starBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(starData), gl.STATIC_DRAW);

    // Gotas de lluvia (80 líneas reutilizables en espacio local del jugador)
    const rainData = [];
    for (let i = 0; i < 80; i++) {
      const rx = ((i * 19.3) % 18) - 9;
      const ry = ((i * 7.1) % 10);
      const rz = ((i * 13.7) % 18) - 9;
      rainData.push(rx, ry, rz, rx, ry - 0.65, rz);
    }
    const rainBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, rainBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(rainData), gl.STATIC_DRAW);

    // Arrecife low-poly en el fondo marino (corales y rocas submarinas)
    const coralCols = [
      [0.86, 0.36, 0.34],
      [0.92, 0.62, 0.24],
      [0.64, 0.38, 0.78],
      [0.24, 0.68, 0.58]
    ];
    for (let i = 0; i < 28; i++) {
      const cx = -34 + ((i * 19.7 + 5.1) % 68);
      const cz = 16 + ((i * 11.3 + 2.9) % 24);
      const cy = getTerrainHeight(cx, cz);
      if (cy > -0.7) continue;
      world.rock(cx, cy, cz, 0.6 + (i % 3) * 0.28, 0.55 + (i % 4) * 0.22, 0.6 + (i % 2) * 0.25, coralCols[i % coralCols.length], i * 1.4);
    }

    // Peces low-poly en 3 especies/colores
    const makeFish = (bodyCol, finCol) => {
      const fb = new MeshBuilder();
      fb.rock(0, 0, 0, 0.14, 0.12, 0.34, bodyCol, 0.3);
      fb.tri([0, 0, -0.28], [0, 0.14, -0.52], [0, -0.14, -0.52], finCol);
      return fb.upload(gl);
    };
    const fishGold = makeFish([0.95, 0.66, 0.22], [0.92, 0.46, 0.16]);
    const fishBlue = makeFish([0.26, 0.64, 0.92], [0.16, 0.42, 0.72]);
    const fishCoral = makeFish([0.92, 0.36, 0.42], [0.98, 0.62, 0.52]);

    // Barco destrozado realista y más grande (~2.5x, landmark épico en el mar)
    const [wx, wz] = CONFIG.wreckPos;
    const wreck = new MeshBuilder();
    const hullDark = [0.24, 0.16, 0.11];
    const hullMid = [0.36, 0.25, 0.16];
    const deckCol = [0.48, 0.36, 0.24];
    const cabinCol = [0.68, 0.65, 0.58];
    const winDark = [0.09, 0.13, 0.16];
    const sailCol = [0.86, 0.82, 0.72];

    // Casco principal amplio (sección de popa y media)
    wreck.box(wx - 3.6, 0.6, wz, 9.6, 3.8, 5.2, hullDark, 0.18);
    wreck.box(wx - 3.6, 2.6, wz, 9.8, 0.5, 5.5, hullMid, 0.18);
    wreck.box(wx - 3.6, 2.9, wz, 9.2, 0.25, 4.8, deckCol, 0.18);
    // Franja roja de línea de flotación
    wreck.box(wx - 3.6, 0.2, wz, 9.75, 0.65, 5.3, [0.52, 0.17, 0.14], 0.18);

    // Proa afilada partida / escorada
    const pLeft = [wx + 1.2, 2.6, wz - 2.3];
    const pRight = [wx + 1.2, 2.6, wz + 2.3];
    const pTip = [wx + 7.4, 2.9, wz - 0.5];
    const pTipLow = [wx + 6.8, -0.8, wz - 0.4];
    const pBL = [wx + 1.2, -0.8, wz - 2.1];
    const pBR = [wx + 1.2, -0.8, wz + 2.1];
    wreck.tri(pLeft, pRight, pTip, deckCol);
    wreck.quad(pLeft, pTip, pTipLow, pBL, hullMid);
    wreck.quad(pTip, pRight, pBR, pTipLow, hullDark);

    // Barandillas de madera
    wreck.box(wx - 3.6, 3.35, wz - 2.4, 9.2, 0.55, 0.18, hullMid, 0.18);
    wreck.box(wx - 3.6, 3.35, wz + 2.4, 9.2, 0.55, 0.18, hullMid, 0.18);
    wreck.box(wx - 8.2, 3.45, wz, 0.25, 0.85, 5.0, hullDark, 0.18);

    // Puente / cabina de mando con ventanas oscuras
    wreck.box(wx - 5.2, 4.2, wz - 0.2, 4.8, 2.5, 3.8, cabinCol, 0.18);
    wreck.box(wx - 5.2, 5.55, wz - 0.2, 5.2, 0.3, 4.2, [0.42, 0.29, 0.2], 0.18);
    // Ventanas frontales y laterales
    wreck.box(wx - 2.75, 4.45, wz - 0.6, 0.14, 0.9, 2.6, winDark, 0.18);
    wreck.box(wx - 5.2, 4.45, wz + 1.72, 2.8, 0.85, 0.14, winDark, 0.18);
    wreck.box(wx - 5.2, 4.45, wz - 2.12, 2.8, 0.85, 0.14, winDark, 0.18);
    // Salvavidas naranja en el costado
    wreck.box(wx - 4.2, 3.4, wz - 2.62, 0.9, 0.9, 0.22, [0.92, 0.36, 0.12], 0.18);

    // Mástil principal alto partido + verga + vela rasgada colgando
    wreck.cylinder(wx + 0.6, 2.5, wz, 0.28, 0.18, 10.5, 6, [0.38, 0.26, 0.16], 2.2, -0.5);
    wreck.box(wx + 2.0, 9.6, wz - 0.4, 0.22, 0.22, 5.8, [0.35, 0.23, 0.14], 0.25);
    wreck.tri([wx + 2.0, 9.5, wz - 3.0], [wx + 2.0, 9.5, wz + 2.1], [wx + 2.9, 5.1, wz + 0.4], sailCol);
    wreck.tri([wx + 2.0, 9.5, wz + 2.1], [wx + 2.9, 5.1, wz + 0.4], [wx + 2.2, 4.6, wz + 1.9], [0.76, 0.72, 0.62]);
    // Segundo mástil más pequeño roto
    wreck.cylinder(wx - 3.4, 5.4, wz - 0.2, 0.2, 0.12, 4.6, 5, [0.32, 0.21, 0.13], -1.8, 0.6);

    // Caja sumergida con suministros en el arrecife alcanzable (restos flotados)
    wreck.box(CONFIG.wreckCratePos[0], getTerrainHeight(CONFIG.wreckCratePos[0], CONFIG.wreckCratePos[1]) + 0.3, CONFIG.wreckCratePos[1], 1.15, 0.72, 0.85, [0.58, 0.42, 0.22], 0.4);

    // Pieza de rescate #2/3: batería marina sellada sumergida en el arrecife (prueba de buceo / O2)
    const [bpx, bpz] = CONFIG.batteryPos;
    const bpy = getTerrainHeight(bpx, bpz);
    wreck.box(bpx, bpy + 0.28, bpz, 0.78, 0.56, 0.52, [0.88, 0.34, 0.12], -0.3);
    wreck.box(bpx, bpy + 0.6, bpz, 0.48, 0.12, 0.32, [0.22, 0.24, 0.26], -0.3);
    wreck.cylinder(bpx - 0.16, bpy + 0.64, bpz, 0.05, 0.05, 0.14, 5, [0.84, 0.82, 0.78]);
    wreck.cylinder(bpx + 0.16, bpy + 0.64, bpz, 0.05, 0.05, 0.14, 5, [0.84, 0.2, 0.18]);

    // Pieza de rescate #3/3: antena de emergencia en la cima norte (prueba de frío/viento)
    const [apx, apz] = CONFIG.antennaPos;
    const apy = getTerrainHeight(apx, apz);
    world.box(apx, apy + 0.18, apz, 0.76, 0.36, 0.76, [0.34, 0.36, 0.38], 0.25);
    world.cylinder(apx - 0.35, apy, apz + 0.32, 0.05, 0.04, 1.35, 4, [0.46, 0.48, 0.5]);
    world.cylinder(apx + 0.35, apy, apz + 0.32, 0.05, 0.04, 1.35, 4, [0.46, 0.48, 0.5]);
    world.cylinder(apx, apy + 0.25, apz, 0.04, 0.025, 3.1, 5, [0.76, 0.52, 0.26]); // mástil cobre
    world.box(apx, apy + 2.95, apz, 0.95, 0.06, 0.06, [0.72, 0.74, 0.76], 0.1);
    world.box(apx, apy + 3.35, apz, 0.18, 0.18, 0.18, [0.95, 0.36, 0.14], 0);

    // 18 luciérnagas nocturnas sutiles en el interior de la selva (gl.POINTS)
    const ffData = [];
    for (let i = 0; i < 18; i++) {
      const fx = -48 + ((i * 29.3 + 5.7) % 96);
      const fz = -54 + ((i * 21.9 + 3.1) % 40);
      const fy = getTerrainHeight(fx, fz) + 1.0 + (i % 4) * 0.42;
      ffData.push(fx, fy, fz);
    }
    const ffBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, ffBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(ffData), gl.STATIC_DRAW);

    // Lanza con asta, amarre de cuerda y punta triangular afilada (1ª persona)
    const spearShaft = buildFlatBoxMesh(gl, 0.042, 0.042, 1.24, [0.48, 0.31, 0.17]);
    const spearLash = buildFlatBoxMesh(gl, 0.068, 0.068, 0.11, [0.76, 0.62, 0.36]);
    const tipArr = new Float32Array([
      // cara superior izq / der
      0, 0.015, -0.34, 0.86, 0.9, 0.92,   -0.075, 0.0, 0.04, 0.64, 0.7, 0.74,   0, 0.032, 0.02, 0.92, 0.95, 0.96,
      0, 0.015, -0.34, 0.86, 0.9, 0.92,    0, 0.032, 0.02, 0.92, 0.95, 0.96,    0.075, 0.0, 0.04, 0.56, 0.62, 0.66,
      // cara inferior izq / der
      0, 0.015, -0.34, 0.5, 0.56, 0.6,     0, -0.028, 0.02, 0.42, 0.46, 0.5,   -0.075, 0.0, 0.04, 0.48, 0.52, 0.56,
      0, 0.015, -0.34, 0.5, 0.56, 0.6,     0.075, 0.0, 0.04, 0.44, 0.48, 0.52,   0, -0.028, 0.02, 0.42, 0.46, 0.5,
      // base trasera
      -0.075, 0.0, 0.04, 0.36, 0.4, 0.44,  0, -0.028, 0.02, 0.34, 0.38, 0.42,   0, 0.032, 0.02, 0.52, 0.56, 0.6,
       0.075, 0.0, 0.04, 0.36, 0.4, 0.44,  0, 0.032, 0.02, 0.52, 0.56, 0.6,     0, -0.028, 0.02, 0.34, 0.38, 0.42
    ]);
    const tipBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, tipBuf);
    gl.bufferData(gl.ARRAY_BUFFER, tipArr, gl.STATIC_DRAW);
    const spearTip = { buffer: tipBuf, vertexCount: tipArr.length / 6, triCount: tipArr.length / 18 };

    // Cabaña grande ampliada (5.8 x 5.2 m, paredes con ventanas, techo, cama, chimenea y puerta abatible)
    const [cx, cz] = CONFIG.cabinPos;
    const cy = getTerrainHeight(cx, cz);
    const woodWall = [0.46, 0.31, 0.18];
    const woodTrim = [0.35, 0.22, 0.12];
    const roofCol = [0.27, 0.48, 0.24];
    const cabinGhost = new MeshBuilder();
    cabinGhost.box(cx, cy + 0.08, cz, 5.8, 0.14, 5.2, [0.76, 0.68, 0.45], 0);
    cabinGhost.cylinder(cx - 2.8, cy, cz + 2.5, 0.08, 0.07, 2.5, 4, [0.76, 0.68, 0.45]);
    cabinGhost.cylinder(cx + 2.8, cy, cz + 2.5, 0.08, 0.07, 2.5, 4, [0.76, 0.68, 0.45]);

    // Cabaña grande en 8 etapas visuales paso a paso (bushcraft real)
    const cabS1 = new MeshBuilder(); // 1: piso elevado
    cabS1.box(cx, cy + 0.12, cz, 5.9, 0.24, 5.3, woodTrim, 0);
    const cabS2 = new MeshBuilder(); // 2: pared trasera
    cabS2.box(cx, cy + 1.5, cz - 2.55, 5.8, 2.6, 0.2, woodWall, 0);
    const cabS3 = new MeshBuilder(); // 3: pared izquierda con ventana
    cabS3.box(cx - 2.82, cy + 0.72, cz, 0.2, 1.05, 5.2, woodWall, 0);
    cabS3.box(cx - 2.82, cy + 2.4, cz, 0.2, 0.8, 5.2, woodWall, 0);
    cabS3.box(cx - 2.82, cy + 1.58, cz - 1.75, 0.2, 0.95, 1.7, woodWall, 0);
    cabS3.box(cx - 2.82, cy + 1.58, cz + 1.75, 0.2, 0.95, 1.7, woodWall, 0);
    const cabS4 = new MeshBuilder(); // 4: pared derecha con ventana
    cabS4.box(cx + 2.82, cy + 0.72, cz, 0.2, 1.05, 5.2, woodWall, 0);
    cabS4.box(cx + 2.82, cy + 2.4, cz, 0.2, 0.8, 5.2, woodWall, 0);
    cabS4.box(cx + 2.82, cy + 1.58, cz - 1.75, 0.2, 0.95, 1.7, woodWall, 0);
    cabS4.box(cx + 2.82, cy + 1.58, cz + 1.75, 0.2, 0.95, 1.7, woodWall, 0);
    const cabS5 = new MeshBuilder(); // 5: pared frontal y marco puerta
    cabS5.box(cx - 1.82, cy + 1.5, cz + 2.55, 2.15, 2.6, 0.2, woodWall, 0);
    cabS5.box(cx + 1.82, cy + 1.5, cz + 2.55, 2.15, 2.6, 0.2, woodWall, 0);
    cabS5.box(cx, cy + 2.52, cz + 2.55, 1.56, 0.56, 0.2, woodWall, 0);
    const cabS6 = new MeshBuilder(); // 6: techo izquierdo (2 caras con grosor)
    cabS6.quad([cx - 3.25, cy + 2.75, cz + 2.85], [cx, cy + 3.95, cz + 2.85], [cx, cy + 3.95, cz - 2.85], [cx - 3.25, cy + 2.75, cz - 2.85], roofCol);
    cabS6.quad([cx - 3.25, cy + 2.67, cz - 2.85], [cx, cy + 3.87, cz - 2.85], [cx, cy + 3.87, cz + 2.85], [cx - 3.25, cy + 2.67, cz + 2.85], [0.2, 0.36, 0.18]);
    const cabS7 = new MeshBuilder(); // 7: techo derecho (2 caras con grosor)
    cabS7.quad([cx, cy + 3.95, cz + 2.85], [cx + 3.25, cy + 2.75, cz + 2.85], [cx + 3.25, cy + 2.75, cz - 2.85], [cx, cy + 3.95, cz - 2.85], roofCol);
    cabS7.quad([cx, cy + 3.87, cz - 2.85], [cx + 3.25, cy + 2.67, cz - 2.85], [cx + 3.25, cy + 2.67, cz + 2.85], [cx, cy + 3.87, cz + 2.85], [0.2, 0.36, 0.18]);
    const cabS8 = new MeshBuilder(); // 8: cama elevada (el fogón rústico ventilado se arma aparte paso a paso)
    cabS8.box(cx - 1.7, cy + 0.5, cz - 1.35, 1.35, 0.4, 1.95, [0.58, 0.42, 0.24], 0);
    cabS8.box(cx - 1.7, cy + 0.76, cz - 1.35, 1.25, 0.16, 1.85, [0.76, 0.72, 0.62], 0);
    const cabinStages = [cabS1, cabS2, cabS3, cabS4, cabS5, cabS6, cabS7, cabS8].map((b) => b.upload(gl));

    // Fauna terrestre: jabalí y tortuga low-poly
    const boarBuilder = new MeshBuilder();
    boarBuilder.box(0, 0.52, 0, 0.62, 0.52, 1.08, [0.28, 0.19, 0.13], 0);
    boarBuilder.box(0, 0.58, 0.62, 0.42, 0.34, 0.38, [0.24, 0.16, 0.11], 0);
    boarBuilder.box(-0.16, 0.48, 0.84, 0.06, 0.14, 0.16, [0.88, 0.86, 0.78], 0); // colmillo izq
    boarBuilder.box(0.16, 0.48, 0.84, 0.06, 0.14, 0.16, [0.88, 0.86, 0.78], 0); // colmillo der
    for (const [lx, lz] of [[-0.22, -0.36], [0.22, -0.36], [-0.22, 0.34], [0.22, 0.34]]) {
      boarBuilder.box(lx, 0.2, lz, 0.12, 0.4, 0.12, [0.19, 0.13, 0.09], 0);
    }
    const turtleBuilder = new MeshBuilder();
    turtleBuilder.rock(0, 0.18, 0, 0.42, 0.22, 0.5, [0.24, 0.42, 0.2], 0.4);
    turtleBuilder.box(0, 0.14, 0.48, 0.18, 0.14, 0.22, [0.36, 0.52, 0.28], 0);
    for (const [fx, fz] of [[-0.36, 0.22], [0.36, 0.22], [-0.34, -0.24], [0.34, -0.24]]) {
      turtleBuilder.box(fx, 0.08, fz, 0.22, 0.08, 0.14, [0.32, 0.48, 0.25], 0.2);
    }

    // Tiburón de arrecife (patrulla cerca de la batería hundida; defendible con lanza)
    const sharkBuilder = new MeshBuilder();
    sharkBuilder.box(0, 0, 0, 0.48, 0.36, 1.85, [0.34, 0.41, 0.46], 0);
    sharkBuilder.box(0, -0.1, 0.05, 0.42, 0.18, 1.5, [0.76, 0.8, 0.82], 0); // vientre claro
    sharkBuilder.box(0, 0, 1.08, 0.34, 0.24, 0.48, [0.32, 0.39, 0.44], 0); // hocico
    sharkBuilder.box(0, 0.34, -0.05, 0.08, 0.48, 0.42, [0.28, 0.34, 0.38], -0.22); // aleta dorsal
    sharkBuilder.box(0, 0.06, -1.12, 0.08, 0.58, 0.42, [0.28, 0.34, 0.38], 0); // cola
    sharkBuilder.box(-0.46, -0.06, 0.28, 0.52, 0.07, 0.26, [0.32, 0.39, 0.44], 0.18); // aleta izq
    sharkBuilder.box(0.46, -0.06, 0.28, 0.52, 0.07, 0.26, [0.32, 0.39, 0.44], -0.18); // aleta der

    // Serpiente tropical nocturna (fauna lógica de isla)
    const snakeBuilder = new MeshBuilder();
    snakeBuilder.box(0, 0.08, 0, 0.12, 0.09, 0.62, [0.24, 0.36, 0.14], 0.15);
    snakeBuilder.box(0.08, 0.08, -0.45, 0.1, 0.08, 0.46, [0.3, 0.42, 0.16], -0.28);
    snakeBuilder.box(-0.04, 0.1, 0.36, 0.15, 0.11, 0.18, [0.42, 0.28, 0.12], 0);

    // Iguana verde tropical (nueva especie: cuerpo alargado, cresta dorsal, patas abiertas y cola larga)
    const iguanaBuilder = new MeshBuilder();
    iguanaBuilder.box(0, 0.16, 0, 0.18, 0.13, 0.66, [0.24, 0.62, 0.22], 0);
    iguanaBuilder.box(0, 0.25, 0.02, 0.05, 0.08, 0.56, [0.16, 0.44, 0.14], 0); // cresta dorsal
    iguanaBuilder.box(0, 0.18, 0.42, 0.16, 0.12, 0.24, [0.29, 0.68, 0.25], 0); // cabeza
    iguanaBuilder.box(0.03, 0.12, -0.58, 0.09, 0.07, 0.62, [0.2, 0.52, 0.18], 0.12); // cola larga
    for (const [lx, lz] of [[-0.17, 0.2], [0.17, 0.2], [-0.17, -0.18], [0.17, -0.18]]) {
      iguanaBuilder.box(lx, 0.08, lz, 0.18, 0.06, 0.09, [0.18, 0.48, 0.16], 0);
    }

    // Mono tropical capuchino (nueva especie: torso oscuro, rostro claro, brazos y cola enroscada)
    const monkeyBuilder = new MeshBuilder();
    monkeyBuilder.box(0, 0.42, 0, 0.28, 0.36, 0.24, [0.28, 0.19, 0.12], 0);
    monkeyBuilder.box(0, 0.46, 0.09, 0.2, 0.22, 0.1, [0.68, 0.56, 0.42], 0); // pecho claro
    monkeyBuilder.box(0, 0.72, 0.06, 0.24, 0.22, 0.22, [0.24, 0.16, 0.1], 0); // cabeza
    monkeyBuilder.box(0, 0.7, 0.16, 0.18, 0.14, 0.08, [0.72, 0.58, 0.44], 0); // cara
    monkeyBuilder.box(-0.19, 0.38, 0.02, 0.09, 0.3, 0.09, [0.25, 0.17, 0.11], 0.12);
    monkeyBuilder.box(0.19, 0.38, 0.02, 0.09, 0.3, 0.09, [0.25, 0.17, 0.11], -0.12);
    monkeyBuilder.box(-0.1, 0.15, -0.02, 0.09, 0.26, 0.09, [0.22, 0.15, 0.1], 0);
    monkeyBuilder.box(0.1, 0.15, -0.02, 0.09, 0.26, 0.09, [0.22, 0.15, 0.1], 0);
    monkeyBuilder.box(0, 0.56, -0.26, 0.06, 0.06, 0.42, [0.22, 0.14, 0.09], 0);
    monkeyBuilder.box(0, 0.74, -0.44, 0.06, 0.32, 0.06, [0.22, 0.14, 0.09], 0); // punta cola arriba

    // Toldo / Refugio abierto contra el sol (4 postes altos + techo, sin paredes)
    const [cpX, cpZ] = CONFIG.canopyPos;
    const cpY = getTerrainHeight(cpX, cpZ);
    const canopyGhost = new MeshBuilder();
    for (const [ox, oz] of [[-1.6, 1.5], [1.6, 1.5], [-1.6, -1.5], [1.6, -1.5]]) {
      canopyGhost.cylinder(cpX + ox, cpY, cpZ + oz, 0.06, 0.05, 2.3, 4, [0.85, 0.76, 0.48]);
    }
    const cnS1 = new MeshBuilder();
    cnS1.cylinder(cpX - 1.6, cpY, cpZ + 1.5, 0.09, 0.08, 2.5, 5, [0.44, 0.29, 0.16]);
    cnS1.cylinder(cpX + 1.6, cpY, cpZ + 1.5, 0.09, 0.08, 2.5, 5, [0.44, 0.29, 0.16]);
    const cnS2 = new MeshBuilder();
    cnS2.cylinder(cpX - 1.6, cpY, cpZ - 1.5, 0.09, 0.08, 2.5, 5, [0.44, 0.29, 0.16]);
    cnS2.cylinder(cpX + 1.6, cpY, cpZ - 1.5, 0.09, 0.08, 2.5, 5, [0.44, 0.29, 0.16]);
    const cnS3 = new MeshBuilder();
    cnS3.box(cpX, cpY + 2.45, cpZ + 1.5, 3.4, 0.12, 0.12, [0.46, 0.31, 0.18], 0);
    cnS3.box(cpX, cpY + 2.45, cpZ - 1.5, 3.4, 0.12, 0.12, [0.46, 0.31, 0.18], 0);
    cnS3.box(cpX - 1.6, cpY + 2.45, cpZ, 0.12, 0.12, 3.1, [0.46, 0.31, 0.18], 0);
    cnS3.box(cpX + 1.6, cpY + 2.45, cpZ, 0.12, 0.12, 3.1, [0.46, 0.31, 0.18], 0);
    const cnS4 = new MeshBuilder();
    cnS4.box(cpX, cpY + 2.58, cpZ, 3.8, 0.14, 3.6, [0.28, 0.56, 0.24], 0);
    const canopyStages = [cnS1, cnS2, cnS3, cnS4].map((b) => b.upload(gl));

    // Puerta abatible (origen en la bisagra izquierda)
    const cabinDoor = new MeshBuilder();
    cabinDoor.box(0.74, 1.12, 0, 1.48, 2.2, 0.12, [0.34, 0.21, 0.11], 0);

    // Personalización de la cabaña paso a paso: Ventanas (2 etapas) y Fogón rústico ventilado (3 etapas)
    const cabWinS1 = new MeshBuilder(); // 1/2: marcos de madera
    const cabWinS2 = new MeshBuilder(); // 2/2: contraventanas abiertas y travesaños
    for (const side of [-1, 1]) {
      const wx = cx + side * 2.86;
      const colFrame = [0.28, 0.18, 0.10];
      const colShut = [0.38, 0.25, 0.14];
      cabWinS1.box(wx, cy + 2.02, cz, 0.26, 0.1, 1.85, colFrame, 0);
      cabWinS1.box(wx, cy + 1.14, cz, 0.26, 0.1, 1.85, colFrame, 0);
      cabWinS1.box(wx, cy + 1.58, cz - 0.88, 0.26, 0.92, 0.1, colFrame, 0);
      cabWinS1.box(wx, cy + 1.58, cz + 0.88, 0.26, 0.92, 0.1, colFrame, 0);
      cabWinS2.box(wx + side * 0.08, cy + 1.58, cz - 1.24, 0.08, 0.88, 0.62, colShut, 0);
      cabWinS2.box(wx + side * 0.08, cy + 1.58, cz + 1.24, 0.08, 0.88, 0.62, colShut, 0);
      cabWinS2.box(wx, cy + 1.58, cz, 0.14, 0.86, 0.07, colFrame, 0);
    }
    const cabinWinStages = [cabWinS1, cabWinS2].map((b) => b.upload(gl));

    const cabStoveS1 = new MeshBuilder(); // 1/3: base de piedra en la esquina
    cabStoveS1.box(cx + 1.85, cy + 0.36, cz - 1.65, 1.1, 0.26, 0.96, [0.46, 0.45, 0.44], 0);
    const cabStoveS2 = new MeshBuilder(); // 2/3: paredes laterales y tiro corto ventilado
    cabStoveS2.box(cx + 1.85, cy + 1.05, cz - 1.65, 1.02, 1.25, 0.86, [0.44, 0.43, 0.42], 0);
    cabStoveS2.box(cx + 1.85, cy + 2.75, cz - 1.65, 0.56, 2.25, 0.56, [0.4, 0.39, 0.38], 0);
    const cabStoveS3 = new MeshBuilder(); // 3/3: rejilla metálica (siempre visible al terminar)
    cabStoveS3.box(cx + 1.85, cy + 0.76, cz - 1.18, 0.56, 0.04, 0.34, [0.25, 0.25, 0.26], 0);
    const cabinStoveStages = [cabStoveS1, cabStoveS2, cabStoveS3].map((b) => b.upload(gl));
    const cabStoveEmbers = new MeshBuilder(); // Brasas solo visibles con cabinStoveFuel > 0
    cabStoveEmbers.box(cx + 1.85, cy + 0.52, cz - 1.18, 0.52, 0.18, 0.32, [0.98, 0.48, 0.14], 0);
    cabStoveEmbers.box(cx + 1.85, cy + 0.64, cz - 1.18, 0.3, 0.16, 0.2, [1.0, 0.78, 0.26], 0);

    // Sombras de contacto del refugio, fogata y cabaña
    this.shelterShadowSpot = { x: CONFIG.shelterPos[0], z: CONFIG.shelterPos[1], r: 2.8, a: 0.48 };
    this.campfireShadowSpot = { x: CONFIG.campfirePos[0], z: CONFIG.campfirePos[1], r: 1.45, a: 0.42 };
    this.cabinShadowSpot = { x: CONFIG.cabinPos[0], z: CONFIG.cabinPos[1], r: 4.9, a: 0.54 };
    this.shadowSpots.push(this.shelterShadowSpot);
    this.shadowSpots.push(this.campfireShadowSpot);
    this.shadowSpots.push(this.cabinShadowSpot);

    // Quad de cielo atmosférico
    const skyBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    // Quad horizontal de sombra de contacto (pos + uv)
    const shadowBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, shadowBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      -1, 0, -1, 0, 0,
       1, 0, -1, 1, 0,
       1, 0,  1, 1, 1,
      -1, 0, -1, 0, 0,
       1, 0,  1, 1, 1,
      -1, 0,  1, 0, 1
    ]), gl.STATIC_DRAW);

    // Bayas silvestres (comestibles) vs. bayas oscuras (tóxicas)
    const wildBerryBuilder = new MeshBuilder();
    wildBerryBuilder.rock(0, 0.14, 0, 0.14, 0.12, 0.14, [0.9, 0.34, 0.24], 0.3);
    wildBerryBuilder.rock(0.11, 0.12, 0.08, 0.12, 0.1, 0.12, [0.95, 0.56, 0.2], 1.1);
    wildBerryBuilder.rock(-0.1, 0.11, 0.06, 0.11, 0.1, 0.11, [0.85, 0.25, 0.2], 2.0);
    const toxicBerryBuilder = new MeshBuilder();
    toxicBerryBuilder.rock(0, 0.14, 0, 0.14, 0.12, 0.14, [0.38, 0.14, 0.46], 0.5);
    toxicBerryBuilder.rock(0.11, 0.12, 0.08, 0.12, 0.1, 0.12, [0.48, 0.18, 0.42], 1.4);
    toxicBerryBuilder.rock(-0.1, 0.11, 0.06, 0.11, 0.1, 0.11, [0.28, 0.1, 0.34], 2.2);

    // Ahumador bushcraft junto a la fogata
    const [smX, smZ] = CONFIG.smokerPos;
    const smY = getTerrainHeight(smX, smZ);
    const smokerBuilder = new MeshBuilder();
    for (const [ox, oz] of [[-0.55, -0.45], [0.55, -0.45], [-0.55, 0.45], [0.55, 0.45]]) {
      smokerBuilder.cylinder(smX + ox, smY, smZ + oz, 0.06, 0.05, 1.55, 4, [0.34, 0.22, 0.13]);
    }
    smokerBuilder.box(smX, smY + 1.48, smZ, 1.25, 0.08, 1.05, [0.42, 0.28, 0.16], 0);
    smokerBuilder.box(smX, smY + 0.95, smZ, 1.15, 0.06, 0.92, [0.52, 0.36, 0.22], 0);
    smokerBuilder.box(smX, smY + 0.18, smZ, 0.55, 0.24, 0.48, [0.16, 0.15, 0.14], 0.2);

    // Paravientos semicircular de troncos detrás de la fogata (protege del Viento fuerte y lluvia)
    const wbBuilder = new MeshBuilder();
    const [wfX, wfZ] = CONFIG.campfirePos;
    const wfY = getTerrainHeight(wfX, wfZ);
    wbBuilder.box(wfX, wfY + 0.22, wfZ - 1.35, 1.95, 0.44, 0.24, [0.36, 0.24, 0.14], 0);
    wbBuilder.box(wfX, wfY + 0.62, wfZ - 1.35, 1.75, 0.36, 0.22, [0.42, 0.28, 0.16], 0);
    wbBuilder.box(wfX - 1.05, wfY + 0.42, wfZ - 0.95, 0.22, 0.84, 0.92, [0.34, 0.22, 0.13], 0.48);
    wbBuilder.box(wfX + 1.05, wfY + 0.42, wfZ - 0.95, 0.22, 0.84, 0.92, [0.34, 0.22, 0.13], -0.48);

    // Huerto básico (3 etapas visuales cerca del arroyo)
    const [gdX, gdZ] = CONFIG.gardenPos;
    const gdY = getTerrainHeight(gdX, gdZ);
    const garden1 = new MeshBuilder();
    garden1.box(gdX, gdY + 0.06, gdZ, 2.2, 0.12, 1.6, [0.26, 0.18, 0.11], 0);
    for (const [ox, oz] of [[-1.1, -0.8], [1.1, -0.8], [-1.1, 0.8], [1.1, 0.8]]) {
      garden1.box(gdX + ox, gdY + 0.14, gdZ + oz, 0.14, 0.26, 0.14, [0.42, 0.28, 0.16], 0);
    }
    const garden2 = new MeshBuilder();
    for (const ox of [-0.65, 0, 0.65]) {
      for (const oz of [-0.35, 0.35]) {
        garden2.box(gdX + ox, gdY + 0.24, gdZ + oz, 0.14, 0.28, 0.14, [0.24, 0.56, 0.22], ox);
      }
    }
    const garden3 = new MeshBuilder();
    for (const ox of [-0.65, 0, 0.65]) {
      for (const oz of [-0.35, 0.35]) {
        garden3.box(gdX + ox, gdY + 0.34, gdZ + oz, 0.28, 0.44, 0.28, [0.22, 0.52, 0.2], oz);
        garden3.rock(gdX + ox, gdY + 0.54, gdZ + oz, 0.12, 0.11, 0.12, [0.92, 0.36, 0.24], ox + oz);
      }
    }

    // Baliza de ruta (pila de piedras)
    const cairnBuilder = new MeshBuilder();
    cairnBuilder.rock(0, 0.14, 0, 0.34, 0.22, 0.34, [0.48, 0.47, 0.45], 0.2);
    cairnBuilder.rock(0, 0.34, 0, 0.24, 0.18, 0.24, [0.56, 0.55, 0.52], 1.1);
    cairnBuilder.rock(0, 0.5, 0, 0.14, 0.13, 0.14, [0.92, 0.72, 0.26], 2.0);

    // Quad vertical para silueta humana borrosa en la niebla nocturna (v=0 cabeza arriba)
    const stalkerBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, stalkerBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      -0.62, 0.00, 0, 0, 1,
       0.62, 0.00, 0, 1, 1,
       0.62, 2.08, 0, 1, 0,
      -0.62, 0.00, 0, 0, 1,
       0.62, 2.08, 0, 1, 0,
      -0.62, 2.08, 0, 0, 0
    ]), gl.STATIC_DRAW);

    // Viewmodel 1ª persona (mano derecha + antorcha)
    const hand = buildFlatBoxMesh(gl, 0.11, 0.12, 0.42, [0.76, 0.56, 0.4]);
    const torchStick = buildFlatBoxMesh(gl, 0.055, 0.44, 0.055, [0.4, 0.25, 0.13]);
    const torchTip = buildFlatBoxMesh(gl, 0.1, 0.14, 0.1, [1.0, 0.62, 0.18]);

    return {
      world: world.upload(gl),
      foliageExtraSectors,
      water: water.upload(gl),
      stream: stream.upload(gl),
      fireStages,
      shelterGhost: shelterGhost.upload(gl),
      shelterStages,
      coco: cocoBuilder.upload(gl),
      wood: woodBuilder.upload(gl),
      leaf: leafBuilder.upload(gl),
      aloe: aloeBuilder.upload(gl),
      stone: stoneBuilder.upload(gl),
      charcoal: charcoalBuilder.upload(gl),
      fiber: fiberBuilder.upload(gl),
      waterFilterGhost: waterFilterGhost.upload(gl),
      waterFilterStages,
      solarStillStages,
      torch: torchDrop.upload(gl),
      spear: spearDrop.upload(gl),
      fishingRod: rodDrop.upload(gl),
      rodStick,
      rodReel,
      rodLine,
      axeHandle,
      axeHead,
      fish: fishGold,
      fishBlue,
      fishCoral,
      fishTuna,
      wreck: wreck.upload(gl),
      fireflies: { buffer: ffBuf, vertexCount: 18 },
      spearShaft,
      spearLash,
      spearTip,
      cabinGhost: cabinGhost.upload(gl),
      cabinStages,
      cabinDoor: cabinDoor.upload(gl),
      cabinWinStages,
      cabinStoveStages,
      cabinStoveEmbers: cabStoveEmbers.upload(gl),
      boar: boarBuilder.upload(gl),
      turtle: turtleBuilder.upload(gl),
      shark: sharkBuilder.upload(gl),
      snake: snakeBuilder.upload(gl),
      iguana: iguanaBuilder.upload(gl),
      monkey: monkeyBuilder.upload(gl),
      canopyGhost: canopyGhost.upload(gl),
      canopyStages,
      crab: crabBuilder.upload(gl),
      secret: secretBuilder.upload(gl),
      wildBerry: wildBerryBuilder.upload(gl),
      toxicBerry: toxicBerryBuilder.upload(gl),
      smoker: smokerBuilder.upload(gl),
      windbreak: wbBuilder.upload(gl),
      garden1: garden1.upload(gl),
      garden2: garden2.upload(gl),
      garden3: garden3.upload(gl),
      cairn: cairnBuilder.upload(gl),
      stars: { buffer: starBuf, vertexCount: 220 },
      rain: { buffer: rainBuf, vertexCount: 160 },
      skyQuad: { buffer: skyBuf, vertexCount: 4 },
      shadowQuad: { buffer: shadowBuf, vertexCount: 6 },
      stalkerQuad: { buffer: stalkerBuf, vertexCount: 6 },
      hand,
      torchStick,
      torchTip,
      smoke: buildFlatBoxMesh(gl, 1, 1, 1, [0.85, 0.87, 0.89]),
      flame: buildFlatBoxMesh(gl, 1, 1, 1, [1.0, 0.62, 0.18]),
      cloud: cloudMesh,
      bird: buildBirdMesh(gl)
    };
  }

  buildWorldData() {
    this.pickups = [
      { id: "c1", type: "coco", x: -7.8, z: -1.1, rot: 0.4, collected: false },
      { id: "c2", type: "coco", x: -5.4, z: -6.9, rot: 1.2, collected: false },
      { id: "c3", type: "coco", x: 5.5, z: -4.8, rot: 2.1, collected: false },
      { id: "c4", type: "coco", x: 9.2, z: -0.6, rot: 0.9, collected: false },
      { id: "c5", type: "coco", x: -25.1, z: -3.2, rot: 1.5, collected: false },
      { id: "c6", type: "coco", x: 26.8, z: -4.4, rot: 0.7, collected: false },
      { id: "w1", type: "wood", x: -11.4, z: -2.6, rot: 0.6, collected: false },
      { id: "w2", type: "wood", x: 10.8, z: -3.4, rot: 2.2, collected: false },
      { id: "w3", type: "wood", x: -14.2, z: -8.5, rot: 1.1, collected: false },
      { id: "w4", type: "wood", x: 8.6, z: -12.4, rot: 2.7, collected: false },
      { id: "w5", type: "wood", x: 14.4, z: -4.2, rot: 0.2, collected: false },
      { id: "w6", type: "wood", x: -16.9, z: -4.5, rot: 1.7, collected: false },
      { id: "w7", type: "wood", x: -21.5, z: -11.2, rot: 0.4, collected: false },
      { id: "w8", type: "wood", x: 21.8, z: -12.4, rot: 1.9, collected: false },
      { id: "w9", type: "wood", x: -12.0, z: -20.5, rot: 2.3, collected: false },
      { id: "w10", type: "wood", x: 10.5, z: -23.0, rot: 0.9, collected: false },
      { id: "l1", type: "leaf", x: -9.8, z: -4.4, rot: 0.3, collected: false },
      { id: "l2", type: "leaf", x: -11.9, z: -9.5, rot: 1.6, collected: false },
      { id: "l3", type: "leaf", x: 11.2, z: -8.1, rot: 2.5, collected: false },
      { id: "l4", type: "leaf", x: 8.6, z: -2.8, rot: 0.8, collected: false },
      { id: "l5", type: "leaf", x: -5.6, z: -4.9, rot: 1.9, collected: false },
      { id: "l6", type: "leaf", x: -24.0, z: -7.5, rot: 1.2, collected: false },
      { id: "l7", type: "leaf", x: 24.5, z: -9.8, rot: 2.8, collected: false },
      { id: "l8", type: "leaf", x: 4.2, z: -22.2, rot: 0.5, collected: false },
      { id: "a1", type: "aloe", x: 10.6, z: -4.2, rot: 0.4, collected: false },
      { id: "a2", type: "aloe", x: -12.4, z: -4.8, rot: 1.5, collected: false },
      { id: "a3", type: "aloe", x: 16.8, z: -13.5, rot: 2.2, collected: false },
      { id: "a4", type: "aloe", x: -19.2, z: -14.2, rot: 0.9, collected: false },
      { id: "a5", type: "aloe", x: 1.8, z: -18.5, rot: 2.8, collected: false },
      { id: "st1", type: "stone", x: -12.6, z: 2.1, rot: 0.4, collected: false },
      { id: "st2", type: "stone", x: 9.8, z: 2.9, rot: 1.7, collected: false },
      { id: "st3", type: "stone", x: -24.5, z: -8.2, rot: 2.2, collected: false },
      { id: "st4", type: "stone", x: 26.2, z: -11.4, rot: 0.9, collected: false },
      { id: "ch1", type: "charcoal", x: CONFIG.survivorCampPos[0] + 0.5, z: CONFIG.survivorCampPos[1] + 0.4, rot: 0.3, collected: false },
      { id: "fb1", type: "fiber", x: -7.2, z: -3.2, rot: 0.5, collected: false },
      { id: "fb2", type: "fiber", x: 6.4, z: -2.6, rot: 1.4, collected: false },
      { id: "fb3", type: "fiber", x: -16.5, z: -6.4, rot: 2.1, collected: false },
      { id: "fb4", type: "fiber", x: 15.2, z: -9.8, rot: 0.8, collected: false },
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
      { id: "fb10", type: "fiber", x: 14.2, z: -32.5, rot: 0.4, collected: false }
    ];

    // +120 recursos repartidos por bioma en toda la gran isla (680×320 m)
    for (let i = 0; i < 120; i++) {
      const h = (n) => { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
      const rx = -290 + h(i * 3.1 + 1.7) * 580;
      const rz = -270 + h(i * 5.7 + 4.3) * 275;
      if (Math.hypot(rx, rz) < 38) continue; // no amontonar en playa inicial
      const ry = getTerrainHeight(rx, rz);
      if (ry < 0.35) continue;
      let type = "wood";
      if (rz > -2) type = i % 3 === 0 ? "stone" : "coco";
      else if (ry > 5.2) type = i % 3 === 0 ? "aloe" : (i % 2 === 0 ? "stone" : "charcoal");
      else {
        const types = ["wood", "leaf", "fiber", "aloe", "stone"];
        type = types[i % types.length];
      }
      this.pickups.push({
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
      this.pickups.push({ id: `wb_${i}`, type: "wildBerry", x: bx, z: bz, rot: i * 0.9, collected: false });
    }
    for (let i = 0; i < 14; i++) {
      const tx = (i % 2 === 0 ? 1 : -1) * (55 + ((i * 31.7) % 165));
      const tz = -52 - ((i * 29.1) % 180);
      if (getTerrainHeight(tx, tz) < 0.5) continue;
      this.pickups.push({ id: `tb_${i}`, type: "toxicBerry", x: tx, z: tz, rot: i * 1.1, collected: false });
    }

    this.crabs = [
      { x: -18, z: 5.8, baseX: -18, dir: 1, speed: 1.1, phase: 0.2 },
      { x: -8, z: 6.1, baseX: -8, dir: -1, speed: 0.95, phase: 1.4 },
      { x: 2, z: 6.3, baseX: 2, dir: 1, speed: 1.2, phase: 2.3 },
      { x: 9.5, z: 5.9, baseX: 9.5, dir: -1, speed: 1.05, phase: 3.1 },
      { x: 21, z: 5.7, baseX: 21, dir: 1, speed: 1.0, phase: 4.2 },
      { x: 32, z: 6.0, baseX: 32, dir: -1, speed: 1.15, phase: 5.0 },
      { x: -33, z: 5.6, baseX: -33, dir: 1, speed: 1.05, phase: 0.8 }
    ];

    this.boars = [
      [-28, -32], [36, -42], [-90, -78], [98, -86],
      [-145, -130], [155, -148], [-198, -195], [180, -225],
      [-55, -110], [65, -118], [-125, -45], [135, -52],
      [-230, -90], [235, -105], [-30, -165], [32, -185],
      [-165, -230], [115, -195], [-265, -175], [260, -180],
      [-85, -145], [88, -155]
    ].map(([bx, bz], i) => ({ x: bx, z: bz, baseX: bx, baseZ: bz, angle: i * 1.1, speed: 2.3 + (i % 3) * 0.4, hp: 3, alive: true, hitCd: 0 }));

    this.turtles = [
      [-14, 3.2], [17, 3.4], [-62, 3.2], [58, 2.8], [-135, 3.5], [142, 3.1], [-210, 3.6],
      [-38, 3.1], [34, 3.0], [-95, 3.3], [92, 2.9], [-172, 3.4], [178, 3.2],
      [-245, 3.5], [242, 3.3], [-278, 3.2], [275, 3.1], [4, 3.6]
    ].map(([tx, tz], i) => ({ x: tx, z: tz, baseX: tx, dir: i % 2 === 0 ? 1 : -1, speed: 0.42, hp: 2, alive: true }));

    this.snakes = [
      [-22, -19], [28, -24], [-52, -48], [66, -54],
      [-115, -92], [122, -110], [168, -165], [-162, -142],
      [-74, -28], [82, -34], [-185, -62], [192, -74],
      [-45, -135], [48, -148], [-118, -185], [128, -192],
      [-240, -145], [245, -138], [-15, -225], [22, -238]
    ].map(([sx, sz], i) => ({ x: sx, z: sz, baseX: sx, baseZ: sz, angle: i * 0.9, biteCd: 0 }));

    this.iguanas = [
      [-18, -9], [21, -11], [-48, -22], [44, -26], [-82, -55], [78, -60],
      [-132, -88], [138, -92], [-178, -148], [182, -152], [-62, -152], [64, -144],
      [-212, -42], [218, -48], [-105, -218], [108, -225], [-25, -75], [28, -82]
    ].map(([ix, iz], i) => ({ x: ix, z: iz, baseX: ix, baseZ: iz, angle: i * 1.4, hp: 2, alive: true, speed: 3.1 }));

    this.monkeys = [
      [-26, -18], [-22, -21], [34, -28], [-98, -48], [96, -52],
      [-168, -158], [-162, -172], [158, -128], [-112, -122], [118, -162],
      [-228, -122], [224, -118], [-58, -195], [62, -205]
    ].map(([mx, mz], i) => ({ x: mx, z: mz, baseX: mx, baseZ: mz, angle: i * 0.8, callCd: 0, dropDone: false, hopPhase: i * 1.3 }));

    this.secrets = [
      { id: "compass", x: -31.5, z: 1.8, found: false, label: "Examinar brújula averiada" },
      { id: "crate", x: 33.2, z: 2.4, found: false, label: "Abrir caja del naufragio" },
      { id: "bottle", x: 0.8, z: -62.5, found: false, label: "Leer botella en la cima de la montaña" },
      { id: "wreck", x: CONFIG.wreckCratePos[0], z: CONFIG.wreckCratePos[1], found: false, label: "Saquear restos del barco en el arrecife" },
      { id: "survivors", x: CONFIG.survivorCampPos[0], z: CONFIG.survivorCampPos[1], found: false, label: "Examinar campamento abandonado" },
      { id: "tribe", x: CONFIG.tribeTotemPos[0], z: CONFIG.tribeTotemPos[1], found: false, label: "Examinar tótem extraño" }
    ];

    this.fishes = [];
    const speciesInfo = [
      { name: "Sardina", pullDur: 0.65, zBase: 14, zStep: 5.5, speed: 0.38, r: 2.8, depth: -1.1 },
      { name: "Pargo", pullDur: 1.15, zBase: 26, zStep: 6.5, speed: 0.52, r: 3.6, depth: -1.8 },
      { name: "Pez loro", pullDur: 1.45, zBase: 38, zStep: 7.0, speed: 0.66, r: 4.2, depth: -2.5 },
      { name: "Atún", pullDur: 2.15, zBase: 54, zStep: 8.5, speed: 0.88, r: 5.4, depth: -3.2 }
    ];
    for (let i = 0; i < 36; i++) {
      const sp = i < 10 ? 0 : (i < 20 ? 1 : (i < 28 ? 2 : 3));
      const meta = speciesInfo[sp];
      this.fishes.push({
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

  // ============================================================================
  // 8. UI Y EVENTOS (CERO innerHTML)
  // ============================================================================
  buildHotbar() {
    this.dom.hotbar.textContent = "";
    this.slotEls = [];
    const slotItems = ["coco", "wood", "leaf", "torch", "aloe", "fish"];
    for (let i = 0; i < 6; i++) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "slot" + (slotItems[i] ? "" : " empty");

      const keyEl = document.createElement("span");
      keyEl.className = "slot-key";
      keyEl.textContent = String(i + 1);

      const iconEl = slotItems[i] ? createItemIconSvg(slotItems[i]) : null;

      const nameEl = document.createElement("span");
      nameEl.className = "slot-name";
      nameEl.textContent = slotItems[i] ? ITEM_META[slotItems[i]].name : "—";

      const qtyEl = document.createElement("span");
      qtyEl.className = "slot-qty";
      qtyEl.textContent = slotItems[i] ? "0" : "";

      btn.appendChild(keyEl);
      if (iconEl) btn.appendChild(iconEl);
      btn.appendChild(nameEl);
      btn.appendChild(qtyEl);
      btn.addEventListener("click", () => this.selectHotbarSlot(i));

      this.dom.hotbar.appendChild(btn);
      this.slotEls.push({ btn, qtyEl, itemId: slotItems[i] });
    }
    this.updateHotbarUI();
  }

  bindEvents() {
    window.addEventListener("resize", () => this.resize());

    this.dom.btnStart.addEventListener("click", () => {
      this.audio.unlock();
      if (this.dom.playerNameInput) {
        const cleaned = this.sanitizePlayerName(this.dom.playerNameInput.value);
        this.playerName = cleaned || "Náufrago";
      }
      this.startShipPrologue();
    });

    if (this.dom.btnSkipShip) {
      this.dom.btnSkipShip.addEventListener("click", () => {
        this.audio.unlock();
        this.shouldBlinkOnWake = true;
        this.playMicroIntro(() => this.startNewGame());
      });
    }

    if (this.dom.prologueTypewriter) {
      this.dom.prologueTypewriter.addEventListener("click", () => {
        if (this.typewriterTimer) {
          clearInterval(this.typewriterTimer);
          this.typewriterTimer = null;
        }
        this.dom.prologueTypewriter.textContent = this.typewriterFullText;
      });
    }

    this.dom.btnContinue.addEventListener("click", () => {
      this.audio.unlock();
      if (this.touchMode) this.enterFullscreenLandscape();
      this.loadSavedGame();
      this.beginPlaying();
    });

    if (this.dom.btnStartIsland) {
      this.dom.btnStartIsland.addEventListener("click", () => {
        this.audio.unlock();
        if (this.touchMode) this.enterFullscreenLandscape();
        if (this.dom.playerNameInput) {
          const cleaned = this.sanitizePlayerName(this.dom.playerNameInput.value);
          this.playerName = cleaned || "Náufrago";
        }
        this.shouldBlinkOnWake = true;
        this.playMicroIntro(() => this.startNewGame());
      });
    }
    if (this.dom.btnFullscreen) {
      const canFs = Boolean(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
      this.dom.btnFullscreen.classList.toggle("hidden", !canFs);
      this.dom.btnFullscreen.addEventListener("click", () => this.toggleFullscreen());
      const syncFs = () => this.updateFullscreenUI();
      document.addEventListener("fullscreenchange", syncFs);
      document.addEventListener("webkitfullscreenchange", syncFs);
      this.updateFullscreenUI();
    }
    if (this.dom.btnRotateFs) {
      this.dom.btnRotateFs.addEventListener("click", () => {
        this.enterFullscreenLandscape();
      });
    }
    if (this.dom.btnRotateDismiss && this.dom.rotateOverlay) {
      this.dom.btnRotateDismiss.addEventListener("click", () => {
        this.dom.rotateOverlay.classList.add("dismissed");
      });
    }
    if (this.dom.radioSubtitle) {
      this.dom.radioSubtitle.addEventListener("click", () => {
        this.radioSubTimer = 0;
        this.dom.radioSubtitle.classList.add("hidden");
      });
    }
    if (this.dom.microIntro) {
      this.dom.microIntro.addEventListener("click", () => this.finishMicroIntro());
    }

    if (this.dom.btnDeleteSave) {
      this.dom.btnDeleteSave.addEventListener("click", () => {
        if (!window.confirm("¿Seguro que quieres borrar la partida guardada?")) return;
        this.clearSave();
        this.playerName = "";
        this.checkSavedGame();
        this.enterPrologue();
        this.showToast("Partida guardada eliminada.");
      });
    }

    this.dom.btnRestart.addEventListener("click", () => {
      this.audio.unlock();
      this.clearSave();
      this.startNewGame();
    });
    if (this.dom.btnVictoryContinue) {
      this.dom.btnVictoryContinue.addEventListener("click", () => {
        if (this.dom.victoryOverlay) this.dom.victoryOverlay.classList.add("hidden");
        this.state = STATES.PLAYING;
        this.updateClickHint();
        this.showToast("Rescate en camino. Puedes seguir explorando y sobreviviendo.");
      });
    }
    if (this.dom.btnVictoryRestart) {
      this.dom.btnVictoryRestart.addEventListener("click", () => {
        this.audio.unlock();
        if (this.dom.victoryOverlay) this.dom.victoryOverlay.classList.add("hidden");
        this.clearSave();
        this.startNewGame();
      });
    }

    this.dom.btnShipPause.addEventListener("click", () => this.togglePause());
    this.dom.btnShipMute.addEventListener("click", () => this.dom.btnMute.click());
    this.dom.btnShipQuality.addEventListener("click", () => this.dom.btnQuality.click());
    this.dom.btnPause.addEventListener("click", () => this.togglePause());
    this.dom.btnResume.addEventListener("click", () => this.togglePause(false));
    if (this.dom.btnPauseGuide) this.dom.btnPauseGuide.addEventListener("click", () => { this.togglePause(false); this.toggleGuide(true); });
    this.dom.btnPauseJournal.addEventListener("click", () => this.toggleJournal(true));
    if (this.dom.btnPauseControls) this.dom.btnPauseControls.addEventListener("click", () => this.toggleControls(true));
    if (this.dom.btnTitleControls) this.dom.btnTitleControls.addEventListener("click", () => this.toggleControls(true));
    if (this.dom.btnControlsClose) this.dom.btnControlsClose.addEventListener("click", () => this.toggleControls(false));
    if (this.dom.btnCtrlMute) this.dom.btnCtrlMute.addEventListener("click", () => this.dom.btnMute.click());
    if (this.dom.btnCtrlQuality) this.dom.btnCtrlQuality.addEventListener("click", () => this.dom.btnQuality.click());
    if (this.dom.ctrlSensSlider) {
      this.dom.ctrlSensSlider.value = String(this.lookSens);
      if (this.dom.ctrlSensVal) this.dom.ctrlSensVal.textContent = `${this.lookSens.toFixed(1)}×`;
      this.dom.ctrlSensSlider.addEventListener("input", () => {
        this.lookSens = clamp(parseFloat(this.dom.ctrlSensSlider.value) || 1.0, 0.5, 2.0);
        if (this.dom.ctrlSensVal) this.dom.ctrlSensVal.textContent = `${this.lookSens.toFixed(1)}×`;
        try { localStorage.setItem("naufrago_sens_v1", this.lookSens.toFixed(1)); } catch (_) {}
      });
    }
    if (this.dom.ctrlVolSlider) {
      this.dom.ctrlVolSlider.value = String(this.masterVol);
      if (this.dom.ctrlVolVal) this.dom.ctrlVolVal.textContent = `${this.masterVol}%`;
      this.dom.ctrlVolSlider.addEventListener("input", () => {
        this.masterVol = clamp(parseInt(this.dom.ctrlVolSlider.value, 10) || 0, 0, 100);
        if (this.dom.ctrlVolVal) this.dom.ctrlVolVal.textContent = `${this.masterVol}%`;
        this.audio.setVolume(this.masterVol / 100);
        try { localStorage.setItem("naufrago_vol_v1", String(this.masterVol)); } catch (_) {}
      });
    }
    if (this.dom.btnExportSave) this.dom.btnExportSave.addEventListener("click", () => this.exportSaveJson());
    if (this.dom.btnImportSave && this.dom.inputImportSave) {
      this.dom.btnImportSave.addEventListener("click", () => this.dom.inputImportSave.click());
      this.dom.inputImportSave.addEventListener("change", (ev) => this.importSaveJson(ev));
    }
    this.dom.btnPauseMute.addEventListener("click", () => this.dom.btnMute.click());
    this.dom.btnPauseQuality.addEventListener("click", () => this.dom.btnQuality.click());
    this.dom.btnPauseRestart.addEventListener("click", () => {
      if (!window.confirm("¿Seguro que quieres reiniciar la partida? Se perderá el progreso actual.")) return;
      this.audio.unlock();
      this.clearSave();
      this.startNewGame();
    });

    this.dom.btnMap.addEventListener("click", () => this.toggleMap());
    this.dom.btnMapClose.addEventListener("click", () => this.toggleMap(false));
    this.dom.btnGuide.addEventListener("click", () => this.toggleGuide());
    this.dom.btnGuideClose.addEventListener("click", () => this.toggleGuide(false));
    this.dom.btnInventory.addEventListener("click", () => this.toggleInventory());
    this.dom.btnInventoryClose.addEventListener("click", () => this.toggleInventory(false));
    this.dom.btnJournal.addEventListener("click", () => this.toggleJournal());
    this.dom.btnJournalClose.addEventListener("click", () => this.toggleJournal(false));
    for (const tabBtn of this.dom.journalTabs) {
      tabBtn.addEventListener("click", () => {
        const tab = tabBtn.dataset.jtab;
        if (tab === "cronica" || tab === "pistas" || tab === "manual") {
          this.journalTab = tab;
          this.renderJournal();
        }
      });
    }

    if (this.dom.btnHand) {
      this.dom.btnHand.addEventListener("click", () => this.toggleHandHidden());
    }
    this.dom.btnMute.addEventListener("click", () => {
      this.audio.unlock();
      this.audio.setMuted(!this.audio.muted);
      this.dom.btnMute.textContent = this.audio.muted ? "Silencio" : "Sonido";
      this.dom.btnMute.classList.toggle("active", this.audio.muted);
      this.dom.btnPauseMute.textContent = "Sonido: " + (this.audio.muted ? "Silencio" : "Activo");
      if (this.dom.btnCtrlMute) this.dom.btnCtrlMute.textContent = "Sonido: " + (this.audio.muted ? "Silencio" : "Activo");
      if (this.dom.btnShipMute) this.dom.btnShipMute.textContent = this.audio.muted ? "Silencio" : "Sonido";
    });

    this.dom.btnQuality.addEventListener("click", () => {
      const order = CONFIG.qualityOrder;
      const idx = order.indexOf(this.quality);
      this.quality = order[(idx + 1) % order.length];
      const label = CONFIG.quality[this.quality].label;
      this.dom.btnQuality.textContent = label;
      this.dom.btnPauseQuality.textContent = "Calidad: " + label;
      if (this.dom.btnCtrlQuality) this.dom.btnCtrlQuality.textContent = "Calidad: " + label;
      if (this.dom.btnShipQuality) this.dom.btnShipQuality.textContent = label;
      this.resize();
      this.showToast("Calidad gráfica: " + label);
    });

    this.dom.btnDebug.addEventListener("click", () => {
      this.showDebug = !this.showDebug;
      this.dom.debugPanel.classList.toggle("hidden", !this.showDebug);
      this.dom.btnDebug.classList.toggle("active", this.showDebug);
    });

    // Panel admin/pruebas (?debug=1 o tecla F2)
    try {
      const qs = new URLSearchParams(window.location.search);
      if (qs.get("debug") === "1") {
        this.adminOpen = true;
        this.dom.adminPanel.classList.remove("hidden");
      }
    } catch (_) {
      // ignore
    }

    this.dom.admRes.addEventListener("click", () => {
      this.inventory.coco = clamp((this.inventory.coco || 0) + 5, 0, 99);
      this.inventory.wood = clamp((this.inventory.wood || 0) + 5, 0, 99);
      this.inventory.leaf = clamp((this.inventory.leaf || 0) + 5, 0, 99);
      this.inventory.aloe = clamp((this.inventory.aloe || 0) + 5, 0, 99);
      this.inventory.stone = clamp((this.inventory.stone || 0) + 5, 0, 99);
      this.inventory.charcoal = clamp((this.inventory.charcoal || 0) + 2, 0, 99);
      this.inventory.fiber = clamp((this.inventory.fiber || 0) + 5, 0, 99);
      this.inventory.rope = clamp((this.inventory.rope || 0) + 2, 0, 99);
      this.updateHotbarUI();
      this.showToast("Admin: +5 materiales.");
    });
    if (this.dom.admFood) {
      this.dom.admFood.addEventListener("click", () => {
        this.inventory.coco = clamp((this.inventory.coco || 0) + 5, 0, 99);
        this.inventory.fish = clamp((this.inventory.fish || 0) + 5, 0, 99);
        this.inventory.cookedFish = clamp((this.inventory.cookedFish || 0) + 3, 0, 99);
        this.inventory.smokedFish = clamp((this.inventory.smokedFish || 0) + 2, 0, 99);
        this.inventory.crab = clamp((this.inventory.crab || 0) + 5, 0, 99);
        this.inventory.cookedCrab = clamp((this.inventory.cookedCrab || 0) + 3, 0, 99);
        this.inventory.meat = clamp((this.inventory.meat || 0) + 4, 0, 99);
        this.inventory.smokedMeat = clamp((this.inventory.smokedMeat || 0) + 2, 0, 99);
        this.inventory.wildBerry = clamp((this.inventory.wildBerry || 0) + 4, 0, 99);
        this.inventory.toxicBerry = clamp((this.inventory.toxicBerry || 0) + 2, 0, 99);
        this.inventory.rawWater = clamp((this.inventory.rawWater || 0) + 3, 0, 99);
        this.inventory.boiledWater = clamp((this.inventory.boiledWater || 0) + 3, 0, 99);
        this.inventory.bandage = clamp((this.inventory.bandage || 0) + 5, 0, 99);
        this.updateHotbarUI();
        this.showToast("Admin: +Comida, Agua, Bayas y +5 Vendas.");
      });
    }
    if (this.dom.admHurt) {
      this.dom.admHurt.addEventListener("click", () => {
        this.woundTimer = 35;
        this.coldTimer = 35;
        this.wetness = 85;
        this.warmth = 24;
        this.damageFlash = 0.85;
        this.audio.playHurt();
        this.updateConditionsUI();
        this.showToast("Admin: probando Herida + Resfriado + Humedad.");
      });
    }
    if (this.dom.admTpBeach) this.dom.admTpBeach.addEventListener("click", () => { this.player.x = 0; this.player.z = 4.5; this.inWater = false; this.underwater = false; this.oxygen = 100; this.showToast("TP: Playa inicial."); });
    if (this.dom.admTpCamp) this.dom.admTpCamp.addEventListener("click", () => { this.player.x = CONFIG.survivorCampPos[0] + 4; this.player.z = CONFIG.survivorCampPos[1] + 5; this.inWater = false; this.underwater = false; this.oxygen = 100; this.showToast("TP: Campamento sobrevivientes (Oeste)."); });
    if (this.dom.admTpTotem) this.dom.admTpTotem.addEventListener("click", () => { this.player.x = CONFIG.tribeTotemPos[0] - 4; this.player.z = CONFIG.tribeTotemPos[1] + 5; this.inWater = false; this.underwater = false; this.oxygen = 100; this.showToast("TP: Tótem de la tribu (Este)."); });
    if (this.dom.admTpPeak) this.dom.admTpPeak.addEventListener("click", () => { this.player.x = 0; this.player.z = -62; this.inWater = false; this.underwater = false; this.oxygen = 100; this.showToast("TP: Cima de la montaña."); });
    if (this.dom.admFly) {
      this.dom.admFly.addEventListener("click", () => {
        this.adminFly = !this.adminFly;
        if (this.adminFly) this.flyY = getTerrainHeight(this.player.x, this.player.z) + 2.5;
        this.dom.admFly.textContent = this.adminFly ? "Volar: ON" : "Volar x6";
        this.dom.admFly.classList.toggle("active", this.adminFly);
        this.showToast(this.adminFly ? "Admin: vuelo x6 activo (Espacio subir / C bajar)." : "Admin: vuelo desactivado.");
      });
    }
    if (this.dom.admGod) {
      this.dom.admGod.addEventListener("click", () => {
        this.adminGod = !this.adminGod;
        if (this.adminGod) {
          this.stats = { health: 100, energy: 100, hunger: 100, thirst: 100 };
          this.warmth = 100; this.wetness = 0; this.oxygen = 100; this.morale = 100;
          this.burnTimer = 0; this.woundTimer = 0; this.coldTimer = 0; this.stomachSickTimer = 0;
          if (this.dom.damageVignette) this.dom.damageVignette.style.opacity = "0";
          if (this.dom.coldVignette) this.dom.coldVignette.style.opacity = "0";
          if (this.dom.moraleRow) this.dom.moraleRow.classList.add("hidden");
          this.updateConditionsUI();
        }
        this.dom.admGod.textContent = this.adminGod ? "God: ON" : "Godmode";
        this.dom.admGod.classList.toggle("active", this.adminGod);
        this.showToast(this.adminGod ? "Admin: Godmode activo (inmortal)." : "Admin: Godmode desactivado.");
      });
    }
    if (this.dom.admScare) {
      this.dom.admScare.addEventListener("click", () => {
        this.audio.unlock();
        if (this.nightFactor < 0.65) {
          this.minutes = 22 * 60;
          this.nightFactor = 1.0;
          this.updateHudUI();
        }
        const syaw = this.player.yaw;
        const sx = clamp(this.player.x - Math.sin(syaw) * 22, CONFIG.bounds.minX + 6, CONFIG.bounds.maxX - 6);
        const sz = clamp(this.player.z - Math.cos(syaw) * 22, CONFIG.bounds.minZ + 6, 4.5);
        this.stalkers = [{ active: true, x: sx, z: sz, alpha: 0.8, seen: false, seenTime: 0, life: 24, scale: 1.04, dayOk: false }];
        const pan = Math.random() > 0.5 ? 0.65 : -0.65;
        this.audio.playStalkingFootsteps(pan);
        setTimeout(() => { if (this.state === STATES.PLAYING) this.audio.playTwigSnap(-pan * 0.8); }, 1400);
        this.showToast(this.audio.muted ? "Admin: silueta al frente (ojo: sonido silenciado)." : "Admin: silueta en la niebla + pisadas atrás.");
      });
    }
    this.dom.admHeal.addEventListener("click", () => {
      this.stats = { health: 100, energy: 100, hunger: 100, thirst: 100 };
      this.warmth = 100;
      this.wetness = 0;
      this.oxygen = 100;
      this.morale = 100;
      this.burnTimer = 0;
      this.stomachSickTimer = 0;
      this.woundTimer = 0;
      this.coldTimer = 0;
      this.coldExposure = 0;
      this.damageFlash = 0;
      if (this.dom.damageVignette) this.dom.damageVignette.style.opacity = "0";
      if (this.dom.coldVignette) this.dom.coldVignette.style.opacity = "0";
      if (this.dom.moraleRow) this.dom.moraleRow.classList.add("hidden");
      this.updateConditionsUI();
      this.updateHudUI();
      this.showToast("Admin: vitales, moral y afecciones al 100%.");
    });
    if (this.dom.admMorale) {
      this.dom.admMorale.addEventListener("click", () => {
        this.morale = 100;
        if (this.dom.moraleRow) this.dom.moraleRow.classList.add("hidden");
        this.updateHudUI();
        this.showToast("Admin: moral restaurada al 100%.");
      });
    }
    if (this.dom.admDry) {
      this.dom.admDry.addEventListener("click", () => {
        this.wetness = 0;
        this.warmth = 100;
        this.coldTimer = 0;
        this.coldExposure = 0;
        if (this.dom.coldVignette) this.dom.coldVignette.style.opacity = "0";
        this.updateConditionsUI();
        this.updateHudUI();
        this.showToast("Admin: seco y con calor al 100%.");
      });
    }
    if (this.dom.admDay) {
      this.dom.admDay.addEventListener("click", () => {
        this.minutes = CONFIG.startMinutes;
        this.weather = "Soleado";
        this.weatherTimer = 120;
        this.updateHudUI();
        this.showToast("Admin: mañana soleada (08:30).");
      });
    }
    if (this.dom.admRescue) {
      this.dom.admRescue.addEventListener("click", () => {
        this.flags.hasTransmitter = true;
        this.flags.hasBattery = true;
        this.flags.hasAntenna = true;
        this.showToast("Admin: 3/3 piezas de rescate añadidas.");
      });
    }
    if (this.dom.admEnding) {
      this.dom.admEnding.addEventListener("click", () => {
        this.audio.unlock();
        this.adminOpen = false;
        if (this.dom.adminPanel) this.dom.adminPanel.classList.add("hidden");
        this.flags.hasTransmitter = true;
        this.flags.hasBattery = true;
        this.flags.hasAntenna = true;
        this.flags.rescueDone = false;
        const [rx, rz] = CONFIG.survivorCampPos;
        this.player.x = rx + 2.5;
        this.player.z = rz + 6.5;
        this.player.yaw = 0.12;
        this.player.pitch = 0.24;
        this.inWater = false;
        this.underwater = false;
        this.oxygen = 100;
        this.triggerRescueEnding();
      });
    }
    this.dom.admTime.addEventListener("click", () => {
      this.advanceMinutes(180);
      this.updateHudUI();
      this.showToast("Admin: +3 horas.");
    });
    this.dom.admNight.addEventListener("click", () => {
      this.minutes = 22 * 60;
      this.updateHudUI();
      this.showToast("Admin: noche despejada (22:00).");
    });
    this.dom.admWeather.addEventListener("click", () => {
      const ws = ["Soleado", "Calor extremo", "Nublado", "Niebla densa", "Viento fuerte", "Lluvia", "Tormenta"];
      this.weather = ws[(ws.indexOf(this.weather) + 1) % ws.length];
      this.weatherTimer = 90;
      this.updateHudUI();
      this.showToast("Admin: clima -> " + this.weather);
    });
    const bindBuild = (el, fn, msg) => {
      if (!el) return;
      el.addEventListener("click", () => {
        fn();
        this.audio.playPickup(true);
        this.updateHotbarUI();
        this.scheduleSave(true);
        this.showToast(msg);
      });
    };
    bindBuild(this.dom.admBFire, () => { this.campfireStage = 4; this.flags.campfireLit = true; this.campfireFuel = 100; }, "Admin: fogata encendida.");
    bindBuild(this.dom.admBShelter, () => { this.shelterStage = 6; this.flags.shelterBuilt = true; }, "Admin: refugio lean-to listo.");
    bindBuild(this.dom.admBCanopy, () => { this.canopyStage = 4; this.canopyBuilt = true; }, "Admin: toldo solar listo.");
    bindBuild(this.dom.admBFilter, () => { this.waterFilterStage = 4; this.waterFilterBuilt = true; }, "Admin: filtro de agua listo.");
    bindBuild(this.dom.admBStill, () => { this.solarStillStage = 3; this.solarStillTimer = 0; }, "Admin: destilador solar listo en la playa.");
    bindBuild(this.dom.admBSmoker, () => { this.smokerBuilt = true; }, "Admin: ahumador listo.");
    bindBuild(this.dom.admBWind, () => { this.windbreakBuilt = true; }, "Admin: paravientos listo.");
    bindBuild(this.dom.admBGarden, () => { this.gardenStage = 3; this.gardenWatered = true; }, "Admin: huerto listo y regado.");
    bindBuild(this.dom.admBCabin, () => { this.cabinStage = 8; this.cabinBuilt = true; }, "Admin: cabaña grande lista (sin extras).");
    bindBuild(this.dom.admBCabExt, () => { this.cabinStage = 8; this.cabinBuilt = true; this.cabinWinStage = 2; this.cabinStoveStage = 3; this.cabinStoveFuel = 100; }, "Admin: ventanas y fogón rústico de la cabaña listos.");
    this.dom.admGear.addEventListener("click", () => {
      this.inventory.map = Math.max(1, this.inventory.map || 0);
      this.inventory.spear = Math.max(1, this.inventory.spear || 0);
      this.inventory.axe = Math.max(1, this.inventory.axe || 0);
      this.inventory.torch = Math.max(1, this.inventory.torch || 0);
      this.torchFuel = 100;
      this.torchLowWarned = false;
      this.inventory.fishingRod = Math.max(1, this.inventory.fishingRod || 0);
      this.rodDur = 10;
      this.spearDur = 14;
      this.axeDur = 18;
      this.inventory.palmHat = Math.max(1, this.inventory.palmHat || 0);
      this.inventory.canteen = Math.max(1, this.inventory.canteen || 0);
      this.canteenCharges = 4;
      this.mapFog.fill(1);
      this.dom.btnMap.classList.remove("hidden");
      this.updateHotbarUI();
      this.showToast("Admin: Mapa, Lanza, Hacha, Antorcha, Caña, Sombrero y Cantimplora.");
    });

    this.dom.btnTouchAction.addEventListener("touchstart", (e) => {
      e.preventDefault();
      this.audio.unlock();
      if (this.fishingState === "waiting" || this.fishingState === "bite") {
        this.useFishingRod();
        return;
      }
      this.holdingAction = true;
      if (!this.isHoldFireTarget()) this.interact();
    }, { passive: false });
    const endTouchAction = () => {
      this.holdingAction = false;
      this.holdProgress = 0;
    };
    this.dom.btnTouchAction.addEventListener("touchend", endTouchAction, { passive: true });
    this.dom.btnTouchAction.addEventListener("touchcancel", endTouchAction, { passive: true });

    this.dom.btnTouchAction.addEventListener("click", () => {
      if (this.touchMode) return;
      this.audio.unlock();
      this.interact();
    });

    // Pointer lock y ataque con lanza (clic con ratón capturado)
    this.canvas.addEventListener("click", () => {
      if ((this.state !== STATES.PLAYING && this.state !== STATES.SHIP_PROLOGUE) || this.touchMode) return;
      this.audio.unlock();
      if (document.pointerLockElement === this.canvas) {
        const holdingRod = !this.handHidden && !this.torchLit && (this.inventory.fishingRod || 0) > 0 && (this.inWater || this.player.z > 0.5 || (this.inventory.spear || 0) <= 0);
        if (this.state === STATES.PLAYING) {
          if (holdingRod) this.useFishingRod();
          else if (!this.handHidden && (this.inventory.spear || 0) > 0 && !this.torchLit) this.thrustSpear();
        }
        return;
      }
      if (this.canvas.requestPointerLock) {
        this.canvas.requestPointerLock();
      }
    });

    // Zoom solo con clic derecho o tecla Z (elimina conflicto de doble clic con lanza)
    this.canvas.addEventListener("contextmenu", (e) => {
      if (this.state === STATES.PLAYING) {
        e.preventDefault();
        this.toggleZoom();
      }
    });

    document.addEventListener("pointerlockchange", () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
      this.updateClickHint();
    });

    document.addEventListener("mousemove", (e) => {
      if ((this.state !== STATES.PLAYING && this.state !== STATES.SHIP_PROLOGUE) || !this.pointerLocked) return;
      const sens = this.lookSens || 1.0;
      this.player.yaw -= e.movementX * 0.0024 * sens;
      this.player.pitch = clamp(this.player.pitch - e.movementY * 0.0022 * sens, -1.05, 1.05);
    });

    // Teclado
    document.addEventListener("keydown", (e) => {
      if (this.dom.playerNameInput && document.activeElement === this.dom.playerNameInput) {
        if (e.code === "Enter") {
          const targetBtn = (!CONFIG.prologueEnabled && this.dom.btnStartIsland) ? this.dom.btnStartIsland : this.dom.btnStart;
          targetBtn.click();
        }
        return;
      }
      if (this.microIntroCb && (e.code === "Space" || e.code === "Enter" || e.code === "Escape")) {
        e.preventDefault();
        this.finishMicroIntro();
        return;
      }
      if (this.state === STATES.PROLOGUE && !this.controlsOpen && (e.code === "Enter" || e.code === "Space")) {
        this.audio.unlock();
        if (this.hasSave) this.dom.btnContinue.click();
        else {
          const targetBtn = (!CONFIG.prologueEnabled && this.dom.btnStartIsland) ? this.dom.btnStartIsland : this.dom.btnStart;
          targetBtn.click();
        }
        return;
      }

      if (e.code === "KeyP" || e.code === "Escape") {
        if (this.dom.victoryOverlay && !this.dom.victoryOverlay.classList.contains("hidden")) {
          e.preventDefault();
          this.dom.victoryOverlay.classList.add("hidden");
          this.state = STATES.PLAYING;
          this.updateClickHint();
        } else if (this.controlsOpen) {
          e.preventDefault();
          this.toggleControls(false);
        } else if (this.state === STATES.JOURNAL) {
          e.preventDefault();
          this.toggleJournal(false);
        } else if (this.state === STATES.INVENTORY) {
          e.preventDefault();
          this.toggleInventory(false);
        } else if (this.state === STATES.GUIDE) {
          e.preventDefault();
          this.toggleGuide(false);
        } else if (this.state === STATES.MAP) {
          e.preventDefault();
          this.toggleMap(false);
        } else if (this.state === STATES.PLAYING || this.state === STATES.SHIP_PROLOGUE || this.state === STATES.PAUSED) {
          e.preventDefault();
          this.togglePause();
        }
        return;
      }

      if (e.code === "KeyG" || e.code === "KeyR") {
        if (this.state === STATES.PLAYING || this.state === STATES.GUIDE) {
          e.preventDefault();
          this.toggleGuide();
        }
        return;
      }

      if (e.code === "KeyK") {
        if (this.state === STATES.PLAYING || this.state === STATES.MAP) {
          e.preventDefault();
          this.toggleMap();
        }
        return;
      }

      if (e.code === "KeyI") {
        if (this.state === STATES.PLAYING || this.state === STATES.INVENTORY) {
          e.preventDefault();
          this.toggleInventory();
        }
        return;
      }

      if (e.code === "KeyJ" || e.code === "Tab") {
        if (this.state === STATES.PLAYING || this.state === STATES.PAUSED || this.state === STATES.JOURNAL) {
          e.preventDefault();
          this.toggleJournal();
        }
        return;
      }

      if (e.code === "F2") {
        e.preventDefault();
        this.adminOpen = !this.adminOpen;
        this.dom.adminPanel.classList.toggle("hidden", !this.adminOpen);
        if (this.adminOpen && document.pointerLockElement === this.canvas) {
          document.exitPointerLock();
        }
        this.updateClickHint();
        return;
      }

      if (e.code === "KeyM") {
        this.dom.btnMute.click();
        return;
      }

      if (e.code === "KeyH" && this.state === STATES.PLAYING) {
        this.toggleHandHidden();
        return;
      }

      if (e.code === "KeyX" && this.state === STATES.PLAYING && !e.repeat) {
        this.dropHeldItem();
        return;
      }

      if (e.code === "KeyB" && this.state === STATES.PLAYING && !e.repeat) {
        this.placeShelterHere();
        return;
      }

      if (e.code === "KeyN" && this.state === STATES.PLAYING && !e.repeat) {
        this.placeCairnHere();
        return;
      }

      if (e.code === "KeyF" && this.state === STATES.PLAYING && !e.repeat) {
        const slot = this.slotEls[this.selectedSlot];
        if (slot && slot.itemId && (ITEM_META[slot.itemId] || {}).usable) {
          this.useHotbarSlot(this.selectedSlot);
        }
        return;
      }

      if (this.state !== STATES.PLAYING && this.state !== STATES.SHIP_PROLOGUE) return;

      this.keys.add(e.code);
      if (this.state === STATES.SHIP_PROLOGUE) {
        if (e.code === "KeyE" && !e.repeat) this.shipInteract();
        return;
      }
      if (e.code === "KeyC") {
        this.isCrouching = !this.isCrouching;
        return;
      }
      if (e.code === "KeyZ") {
        this.toggleZoom();
        return;
      }
      if (e.code === "KeyT") {
        this.toggleTorch();
        return;
      }
      if (e.code === "KeyE") {
        this.holdingAction = true;
        if (!e.repeat && !this.isHoldTarget()) {
          this.interact();
        }
      } else if (e.code.startsWith("Digit")) {
        const idx = Number(e.code.slice(5)) - 1;
        if (idx >= 0 && idx < 6) this.selectHotbarSlot(idx);
      }
    });

    document.addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
      if (e.code === "KeyE") {
        this.holdingAction = false;
        this.holdProgress = 0;
      }
    });

    // Auto-pausa al cambiar de pestaña o minimizar (evita morir en segundo plano)
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && this.state === STATES.PLAYING) {
        this.audio.setFireProximity(0);
        this.audio.setTribeTension(0);
        this.saveNow();
        this.togglePause(true);
      }
    });

    // Detección táctil
    if ("ontouchstart" in window || navigator.maxTouchPoints > 0) {
      this.touchMode = true;
    }

    this.dom.joystickZone.addEventListener("touchstart", (e) => {
      if (this.joyTouchId !== null) return;
      const t = e.changedTouches[0];
      this.joyTouchId = t.identifier;
      this.joyOrigin.x = t.clientX;
      this.joyOrigin.y = t.clientY;
      this.audio.unlock();
    }, { passive: true });

    this.dom.joystickZone.addEventListener("touchmove", (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier !== this.joyTouchId) continue;
        const dx = t.clientX - this.joyOrigin.x;
        const dy = t.clientY - this.joyOrigin.y;
        const maxR = 34;
        const dist = Math.hypot(dx, dy);
        const cx = dist > maxR ? (dx / dist) * maxR : dx;
        const cy = dist > maxR ? (dy / dist) * maxR : dy;
        this.joyVec.x = cx / maxR;
        this.joyVec.y = cy / maxR;
        this.dom.joystickKnob.style.transform = `translate(${cx}px, ${cy}px)`;
      }
    }, { passive: true });

    const endJoy = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.joyTouchId) {
          this.joyTouchId = null;
          this.joyVec.x = 0;
          this.joyVec.y = 0;
          this.dom.joystickKnob.style.transform = "translate(0, 0)";
        }
      }
    };
    this.dom.joystickZone.addEventListener("touchend", endJoy, { passive: true });
    this.dom.joystickZone.addEventListener("touchcancel", endJoy, { passive: true });

    this.dom.lookZone.addEventListener("touchstart", (e) => {
      if (this.lookTouchId !== null) return;
      const t = e.changedTouches[0];
      this.lookTouchId = t.identifier;
      this.lookLast.x = t.clientX;
      this.lookLast.y = t.clientY;
      this.lookStart.x = t.clientX;
      this.lookStart.y = t.clientY;
      this.lookMoved = false;
      this.audio.unlock();
    }, { passive: true });

    this.dom.lookZone.addEventListener("touchmove", (e) => {
      if (this.state !== STATES.PLAYING && this.state !== STATES.SHIP_PROLOGUE) return;
      for (const t of e.changedTouches) {
        if (t.identifier !== this.lookTouchId) continue;
        const dx = t.clientX - this.lookLast.x;
        const dy = t.clientY - this.lookLast.y;
        this.lookLast.x = t.clientX;
        this.lookLast.y = t.clientY;
        if (Math.hypot(t.clientX - this.lookStart.x, t.clientY - this.lookStart.y) > 10) {
          this.lookMoved = true;
        }
        const sens = this.lookSens || 1.0;
        this.player.yaw -= dx * 0.0062 * sens;
        this.player.pitch = clamp(this.player.pitch - dy * 0.0048 * sens, -1.0, 1.0);
      }
    }, { passive: true });

    const endLook = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.lookTouchId) {
          this.lookTouchId = null;
          if (!this.lookMoved && this.state === STATES.PLAYING) {
            const now = performance.now();
            if (now - this.lastTapTime < 280) {
              // Doble tap en cámara -> Zoom
              this.lastTapTime = 0;
              if (this.tapActionTimer) { clearTimeout(this.tapActionTimer); this.tapActionTimer = null; }
              this.toggleZoom();
            } else {
              this.lastTapTime = now;
              if (this.tapActionTimer) clearTimeout(this.tapActionTimer);
              this.tapActionTimer = setTimeout(() => {
                this.tapActionTimer = null;
                if (this.state !== STATES.PLAYING || this.handHidden || this.torchLit) return;
                const holdingRod = (this.inventory.fishingRod || 0) > 0 && (this.inWater || this.player.z > 0.5 || (this.inventory.spear || 0) <= 0);
                if (holdingRod) this.useFishingRod();
                else if ((this.inventory.spear || 0) > 0) this.thrustSpear();
              }, 260);
            }
          }
        }
      }
    };
    this.dom.lookZone.addEventListener("touchend", endLook, { passive: true });
    this.dom.lookZone.addEventListener("touchcancel", endLook, { passive: true });
  }

  resize() {
    const q = CONFIG.quality[this.quality] || CONFIG.quality.normal;
    const maxDprTouch = this.touchMode ? 1.5 : (q.dpr || CONFIG.maxDpr);
    const dpr = Math.min(window.devicePixelRatio || 1, q.dpr || CONFIG.maxDpr, maxDprTouch);
    const w = Math.max(240, Math.floor(window.innerWidth * dpr * q.scale));
    const h = Math.max(160, Math.floor(window.innerHeight * dpr * q.scale));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.gl.viewport(0, 0, w, h);
    mat4Perspective(this.projMat, this.currentFov || CONFIG.fovRad, w / h, CONFIG.near, CONFIG.far);
  }

  toggleZoom() {
    this.isZoomed = !this.isZoomed;
  }

  toggleTorch() {
    if (this.state !== STATES.PLAYING) return;
    if (this.torchLit) {
      this.torchLit = false;
      this.showToast("Antorcha guardada.");
      return;
    }
    if ((this.inventory.torch || 0) > 0) {
      if (this.underwater) {
        this.showToast("No puedes encender la antorcha bajo el agua.");
        return;
      }
      if ((this.weather === "Lluvia" || this.weather === "Tormenta") && !this.shelteredNow) {
        this.showToast(this.weather === "Tormenta" ? "La tormenta impide encender la antorcha." : "La lluvia impide encender la antorcha al aire libre.");
        return;
      }
      this.torchLit = true;
      this.audio.playPickup(true);
      this.showToast(`Antorcha encendida (${Math.round(this.torchFuel ?? 100)}%).`);
      this.scheduleSave();
      return;
    }
    const nearLitCampfire = this.flags.campfireLit && Math.hypot(this.player.x - this.campfirePos[0], this.player.z - this.campfirePos[1]) <= 4.2;
    const nearLitStove = this.cabinBuilt && this.cabinStoveStage >= 3 && (this.cabinStoveFuel || 0) > 0
      && Math.hypot(this.player.x - this.cabinPos[0], this.player.z - this.cabinPos[1]) <= 4.5;
    if (!this.flags.campfireLit && !(this.cabinBuilt && this.cabinStoveStage >= 3 && (this.cabinStoveFuel || 0) > 0)) {
      this.showToast("Primero necesitas una fogata o el fogón de la cabaña encendido para prender la antorcha.");
      return;
    }
    if (!nearLitCampfire && !nearLitStove) {
      this.showToast("Acércate a la fogata o al fogón encendido para prender la antorcha.");
      return;
    }
    const tc = CONFIG.costs.torch;
    if (this.inventory.wood >= tc.wood && this.inventory.leaf >= tc.leaf) {
      this.inventory.wood -= tc.wood;
      this.inventory.leaf -= tc.leaf;
      this.inventory.torch = (this.inventory.torch || 0) + 1;
      this.torchFuel = 100;
      this.torchLowWarned = false;
      this.torchLit = true;
      this.audio.playPickup(true);
      this.unlockJournal("fire");
      this.showToast(nearLitStove && !nearLitCampfire ? "Antorcha encendida en el fogón (T para apagar)." : "Antorcha encendida en la fogata (T para apagar).");
      this.updateHotbarUI();
      this.scheduleSave(true);
    } else {
      this.showToast("Antorcha: necesitas 1 Madera, 1 Hoja y estar junto a la fogata.");
    }
  }

  isHoldFireTarget() {
    return Boolean(this.activeTarget && this.activeTarget.action === "campfire_step" && this.campfireStage === 3);
  }

  isHoldTarget() {
    return this.isHoldFireTarget()
      || Boolean(this.activeTarget && this.activeTarget.action === "knock_coco");
  }

  useFishingRod() {
    if (this.state !== STATES.PLAYING || this.handHidden || this.torchLit) return;
    if ((this.inventory.fishingRod || 0) <= 0) return;
    if (!this.inWater && this.player.z <= 0.5) {
      this.showToast("Acércate al mar o mete los pies en la orilla para lanzar la caña.");
      return;
    }
    if (this.fishingState === "idle") {
      const hasFishNear = this.fishes.some((fi) => !fi.caught && Math.hypot(fi.x - this.player.x, fi.z - this.player.z) < 26);
      if (!hasFishNear) {
        this.showToast("No se ve actividad de peces aquí. Prueba otra zona de la costa o el arrecife.");
        return;
      }
      this.fishingState = "waiting";
      this.fishingTimer = 8.0 + Math.random() * 5.0;
      this.fishingBiteTimer = 0;
      this.fishingAnim = 0.45;
      this.audio.playSpearThrust();
      setTimeout(() => { if (this.fishingState === "waiting") this.audio.playShoreWave(); }, 180);
      this.showToast("Lanzaste la caña… espera a que pique (8–13 s).");
    } else if (this.fishingState === "waiting") {
      this.fishingState = "idle";
      this.fishingTimer = 0;
      this.fishingAnim = 0.3;
      this.showToast("Recogiste el sedal demasiado pronto.");
    } else if (this.fishingState === "bite") {
      this.fishingState = "idle";
      this.fishingBiteTimer = 0;
      this.fishingAnim = 0.5;
      let caught = null;
      let bestD = 26;
      for (const fi of this.fishes) {
        if (fi.caught) continue;
        const d = Math.hypot(fi.x - this.player.x, fi.z - this.player.z);
        if (d < bestD) { bestD = d; caught = fi; }
      }
      if (!caught) {
        this.showToast("El pez se alejó antes de tirar.");
        return;
      }
      caught.caught = true;
      const bonus = caught.species === 3 ? 2 : 1;
      this.inventory.fish = clamp((this.inventory.fish || 0) + bonus, 0, 99);
      if (caught.species === 3) this.stats.energy = clamp(this.stats.energy + 10, 0, 100);
      this.rodDur = (this.rodDur ?? 10) - 1;
      if (this.rodDur <= 0) {
        this.inventory.fishingRod = Math.max(0, (this.inventory.fishingRod || 1) - 1);
        this.rodDur = this.inventory.fishingRod > 0 ? 10 : 0;
        this.showToast(`¡Buena captura! (+${bonus} Pez). Tu caña de pescar se rompió.`);
      } else {
        this.showToast(`¡Buena captura! ${caught.name || "Pez"} (+${bonus} Pez · caña ${this.rodDur}/10).`);
      }
      this.audio.playPickup(true);
      this.updateHotbarUI();
      this.scheduleSave(true);
    }
  }

  startEatAnim() {
    this.audio.playEat();
    this.handActionMode = 2;
    this.handActionTimer = 0.56;
  }

  placeStructureHere(kind = "auto") {
    const pick = kind === "auto"
      ? (!this.flags.shelterBuilt ? "shelter" : (this.campfireStage < 4 ? "campfire" : (!this.canopyBuilt ? "canopy" : (!this.cabinBuilt ? "cabin" : null))))
      : kind;
    if (!pick) {
      this.showToast("Todas tus estructuras principales ya están terminadas.");
      return;
    }
    if (pick === "shelter" && this.flags.shelterBuilt) {
      this.showToast("El refugio ya está construido. Podrás moverlo antes de terminarlo.");
      return;
    }
    if (pick === "campfire" && this.campfireStage >= 4) {
      this.showToast("La fogata ya está terminada. Puedes moverla antes de encenderla.");
      return;
    }
    if (pick === "canopy" && this.canopyBuilt) {
      this.showToast("El toldo solar ya está construido.");
      return;
    }
    if (pick === "cabin" && this.cabinBuilt) {
      this.showToast("La cabaña grande ya está construida.");
      return;
    }
    const dist = pick === "cabin" ? 5.2 : 3.2;
    const nx = clamp(this.player.x - Math.sin(this.player.yaw) * dist, CONFIG.bounds.minX + 6, CONFIG.bounds.maxX - 6);
    const nz = clamp(this.player.z - Math.cos(this.player.yaw) * dist, CONFIG.bounds.minZ + 6, 4.5);
    if (getTerrainHeight(nx, nz) < 0.25) {
      this.showToast("No puedes colocar estructuras en el agua.");
      return;
    }
    if (pick !== "campfire" && Math.hypot(nx - this.campfirePos[0], nz - this.campfirePos[1]) < 2.6) {
      this.showToast("Demasiado cerca de la fogata.");
      return;
    }
    if (pick !== "cabin" && Math.hypot(nx - this.cabinPos[0], nz - this.cabinPos[1]) < 5.5) {
      this.showToast("Demasiado cerca de la cabaña.");
      return;
    }
    if (Math.hypot(nx - CONFIG.waterFilterPos[0], nz - CONFIG.waterFilterPos[1]) < 2.2) {
      this.showToast("Demasiado cerca del filtro de agua.");
      return;
    }
    if (Math.hypot(nx - CONFIG.gardenPos[0], nz - CONFIG.gardenPos[1]) < 2.4) {
      this.showToast("Demasiado cerca del huerto.");
      return;
    }
    if (pick === "shelter") {
      this.shelterPos = [nx, nz];
      if (this.shelterShadowSpot) { this.shelterShadowSpot.x = nx; this.shelterShadowSpot.z = nz; }
      this.showToast("Refugio colocado delante de ti (pulsa E para construir etapas).");
    } else if (pick === "campfire") {
      this.campfirePos = [nx, nz];
      if (this.campfireShadowSpot) { this.campfireShadowSpot.x = nx; this.campfireShadowSpot.z = nz; }
      if (this.fireWorldPos) {
        this.fireWorldPos[0] = nx;
        this.fireWorldPos[1] = getTerrainHeight(nx, nz) + 0.55;
        this.fireWorldPos[2] = nz;
      }
      this.showToast("Fogata colocada delante de ti (pulsa E para armarla).");
    } else if (pick === "canopy") {
      this.canopyPos = [nx, nz];
      this.showToast("Toldo solar colocado delante de ti (pulsa E para armarlo).");
    } else if (pick === "cabin") {
      this.cabinPos = [nx, nz];
      if (this.cabinShadowSpot) { this.cabinShadowSpot.x = nx; this.cabinShadowSpot.z = nz; }
      this.showToast("Guía de cabaña colocada delante de ti (pulsa E para levantarla).");
    }
    this.audio.playStep();
    this.scheduleSave(true);
  }

  placeShelterHere() {
    this.placeStructureHere("auto");
  }

  toggleHandHidden() {
    this.handHidden = !this.handHidden;
    if (this.dom.btnHand) {
      this.dom.btnHand.textContent = this.handHidden ? "Mano (off)" : "Mano";
      this.dom.btnHand.classList.toggle("active", this.handHidden);
    }
    this.showToast(this.handHidden ? "Objeto en mano oculto (H para mostrar)." : "Mano visible (H para ocultar).");
  }

  dropHeldItem() {
    if (this.inWater) {
      this.showToast("No sueltes herramientas en el agua.");
      return;
    }
    let type = null;
    const preferRod = this.inWater || this.player.z > 0.5 || (this.inventory.spear || 0) <= 0;
    if (this.torchLit && (this.inventory.torch || 0) > 0) {
      type = "torch";
      this.torchLit = false;
    } else if (preferRod && (this.inventory.fishingRod || 0) > 0) {
      type = "fishingRod";
    } else if ((this.inventory.spear || 0) > 0) {
      type = "spear";
    } else if ((this.inventory.fishingRod || 0) > 0) {
      type = "fishingRod";
    }
    if (!type) {
      this.showToast("No tienes una herramienta en la mano para soltar.");
      return;
    }
    this.inventory[type] = Math.max(0, (this.inventory[type] || 0) - 1);
    const dx = -Math.sin(this.player.yaw) * 1.45;
    const dz = -Math.cos(this.player.yaw) * 1.45;
    this.pickups.push({
      id: `drop_${type}_${Date.now()}`,
      type,
      x: clamp(this.player.x + dx, CONFIG.bounds.minX + 2, CONFIG.bounds.maxX - 2),
      z: clamp(this.player.z + dz, CONFIG.bounds.minZ + 2, CONFIG.bounds.maxZ - 2),
      rot: this.player.yaw,
      collected: false
    });
    this.audio.playStep();
    this.showToast(`Soltaste ${ITEM_META[type].name} (pulsa E mirando al suelo para recogerlo).`);
    this.updateHotbarUI();
    this.scheduleSave(true);
  }

  // ============================================================================
  // 9. ESTADOS, PRÓLOGO, BITÁCORA Y PERSISTENCIA
  // ============================================================================
  sanitizePlayerName(raw) {
    if (typeof raw !== "string") return "";
    return raw.replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑüÜ0-9 ]/g, "").trim().slice(0, 12);
  }

  enterPrologue() {
    this.state = STATES.PROLOGUE;
    this.dom.prologue.classList.remove("hidden", "fade-out");
    this.dom.hud.classList.add("hidden");
    this.dom.gameover.classList.add("hidden");
    this.dom.journalModal.classList.add("hidden");
    if (this.dom.playerNameInput) {
      this.dom.playerNameInput.value = this.playerName || "";
    }
    if (this.typewriterTimer) {
      clearInterval(this.typewriterTimer);
      this.typewriterTimer = null;
    }
    if (this.hasSave) {
      this.audio.setStormLevel(0.12);
      return;
    }
    this.typewriterFullText =
      "A mis 24 años embarqué como ayudante de máquinas y mantenimiento en el M/V Christine.\n\n" +
      "A las 03:12 la tormenta partió el timón y el motor murió en seco. Intentamos enviar el Mayday antes de que una ola negra quebrara el mástil principal.\n\n" +
      "Ahora despierto solo en una isla desconocida, con arena en la boca y el sol quemándome la espalda.";
    const target = this.dom.prologueTypewriter;
    if (target) {
      target.textContent = "";
      let idx = 0;
      this.typewriterTimer = setInterval(() => {
        idx += 1;
        if (idx >= this.typewriterFullText.length) {
          target.textContent = this.typewriterFullText;
          clearInterval(this.typewriterTimer);
          this.typewriterTimer = null;
          return;
        }
        target.textContent = this.typewriterFullText.slice(0, idx);
      }, 46);
    }
    this.audio.setStormLevel(0.18);
  }

  startShipPrologue() { startShipPrologueView(this); }

  showShipDialogue(speaker, text, duration = 5.0) { showShipDialogueView(this, speaker, text, duration); }

  getShipPrompt() { return getShipPromptView(this); }

  shipInteract() { shipInteractView(this); }

  stepShipPrologue(dt) { stepShipPrologueView(this, dt); }

  renderShipPrologue() { renderShipPrologueView(this); }

  startNewGame() {
    if (this.typewriterTimer) {
      clearInterval(this.typewriterTimer);
      this.typewriterTimer = null;
    }
    this.player = this.createInitialPlayer();
    this.stats = { health: 100, energy: 100, hunger: 100, thirst: 100 };
    this.inventory = { coco: 0, wood: 0, leaf: 0, torch: 0, aloe: 0, fish: 0, spear: 0, map: 0, stone: 0, charcoal: 0, cookedFish: 0, fiber: 0, rope: 0, axe: 0, bandage: 0, fishingRod: 0, crab: 0, cookedCrab: 0, meat: 0, cookedMeat: 0, rawWater: 0, boiledWater: 0, smokedFish: 0, smokedMeat: 0, wildBerry: 0, toxicBerry: 0, palmHat: 0, canteen: 0, seaWater: 0, seaSalt: 0, saltedFish: 0 };
    this.warmth = 100;
    this.wetness = 0;
    this.morale = 100;
    this.smokerBuilt = false;
    this.windbreakBuilt = false;
    this.canteenCharges = 0;
    this.gardenStage = 0;
    this.gardenWatered = false;
    this.gardenTimer = 0;
    this.cairns = [];
    this.stomachSickTimer = 0;
    this.woundTimer = 0;
    this.coldTimer = 0;
    this.coldExposure = 0;
    this.fireRainWarnTimer = 0;
    this.lastLoopErrMsg = "";
    this.lastLoopErrTime = 0;
    this.journalTab = "cronica";
    this.controlsOpen = false;
    this.handHidden = false;
    this.lastConditionsKey = "";
    this.waterFilterBuilt = false;
    this.waterFilterStage = 0;
    this.canopyBuilt = false;
    this.canopyStage = 0;
    this.adminFly = false;
    this.adminGod = false;
    this.flyY = 0;
    this.chopCooldown = 0;
    this.mapFog = new Uint8Array(48 * 36);
    this.drumTimer = 14.0;
    this.stalkAudioTimer = 75.0 + Math.random() * 55.0;
    this.stalkerTimer = 90.0 + Math.random() * 70.0;
    this.stalkers = [];
    this.distantTorchTimer = 45.0 + Math.random() * 45.0;
    this.distantTorch = { active: false, x: 0, z: 0, vx: 0, vz: 0, life: 0, maxLife: 18 };
    this.radioMsgIdx = 0;
    this.campSightingDone = false;
    this.tribeWarned = false;
    this.oxygen = 100;
    this.inWater = false;
    this.underwater = false;
    this.swimY = 0;
    this.cabinBuilt = false;
    this.cabinStage = 0;
    this.cabinWinStage = 0;
    this.cabinStoveStage = 0;
    this.cabinStoveFuel = 0;
    this.torchFuel = 100;
    this.torchLowWarned = false;
    this.fishingState = "idle";
    this.fishingTimer = 0;
    this.fishingBiteTimer = 0;
    this.fishingAnim = 0;
    this.waterFilterTimer = 0;
    this.solarStillStage = 0;
    this.solarStillTimer = 0;
    this.smokerTimer = 0;
    this.smokerItem = "";
    this.rodDur = 10;
    this.spearDur = 14;
    this.axeDur = 18;
    this.victoryDelayTimer = 0;
    this.shark = { x: CONFIG.batteryPos[0] + 6, z: CONFIG.batteryPos[1] + 2, angle: 0, hp: 3, biteCd: 0, respawnTimer: 0 };
    this.shelteredNow = false;
    this.cabinDoorOpen = false;
    this.cabinDoorAngle = 0;
    this.chimneySmokeTimer = 0;
    this.gullTimer = 5.0;
    this.cricketTimer = 2.0;
    this.spearCooldown = 0;
    this.fishes = [];
    this.burnTimer = 0;
    this.burnHitCooldown = 0;
    this.damageFlash = 0;
    if (this.dom.damageVignette) this.dom.damageVignette.style.opacity = "0";
    if (this.dom.coldVignette) this.dom.coldVignette.style.opacity = "0";
    if (this.dom.moraleRow) this.dom.moraleRow.classList.add("hidden");
    if (this.dom.radioSubtitle) this.dom.radioSubtitle.classList.add("hidden");
    this.radioSubTimer = 0;
    this.rescueFlare = null;
    if (this.dom.victoryOverlay) this.dom.victoryOverlay.classList.add("hidden");
    this.adminOpen = false;
    this.handHidden = false;
    if (this.dom.adminPanel) this.dom.adminPanel.classList.add("hidden");
    if (this.dom.controlsModal) this.dom.controlsModal.classList.add("hidden");
    if (this.dom.btnHand) {
      this.dom.btnHand.textContent = "Mano";
      this.dom.btnHand.classList.remove("active");
    }
    if (this.shelterShadowSpot) {
      this.shelterShadowSpot.x = CONFIG.shelterPos[0];
      this.shelterShadowSpot.z = CONFIG.shelterPos[1];
    }
    this.torchLit = false;
    this.selectedSlot = 0;
    this.day = CONFIG.startDay;
    this.minutes = CONFIG.startMinutes;
    this.flags = { campfireLit: false, shelterBuilt: false };
    this.campfireStage = 0; // 0..4 (yesca, leño1, leño2, encender)
    this.shelterStage = 0;  // 0..6 (posteI, posteD, viga, hoja1, hoja2, hoja3)
    this.shelterPos = [...CONFIG.shelterPos];
    this.journalReturnState = STATES.PLAYING;
    if (this.keys && this.keys.clear) this.keys.clear();
    this.joyVec = { x: 0, y: 0 };
    this.isCrouching = false;
    this.isSprinting = false;
    this.currentEyeHeight = CONFIG.eyeHeight;
    this.isZoomed = false;
    this.currentFov = CONFIG.fovRad;
    this.holdingAction = false;
    this.holdProgress = 0;
    this.holdCrackleTimer = 0;
    this.lightningFlash = 0;
    this.accumulator = 0;
    this.wakeAnimTimer = 0;
    this.unlockedJournal = new Set();
    this.buildWorldData();
    for (const p of this.pickups) p.collected = false;
    for (const s of this.secrets) s.found = false;
    this.unlockJournal("wake", true);
    this.beginPlaying();
    this.scheduleSave(true);
  }

  beginPlaying() {
    this.state = STATES.PLAYING;
    this.audio.setStormLevel(0);
    if (this.dom.shipHud) this.dom.shipHud.classList.add("hidden");
    if (this.dom.lightningFlash) this.dom.lightningFlash.style.opacity = "0";
    this.dom.prologue.classList.add("fade-out");
    setTimeout(() => {
      if (this.state !== STATES.PROLOGUE) {
        this.dom.prologue.classList.add("hidden");
      }
    }, 550);
    this.dom.gameover.classList.add("hidden");
    this.dom.pauseModal.classList.add("hidden");
    this.dom.inventoryModal.classList.add("hidden");
    this.dom.guideModal.classList.add("hidden");
    this.dom.mapModal.classList.add("hidden");
    this.dom.journalModal.classList.add("hidden");
    this.dom.hud.classList.remove("hidden");
    this.dom.btnMap.classList.toggle("hidden", !((this.inventory.map || 0) > 0));
    this.dom.touchControls.classList.toggle("hidden", !this.touchMode);
    if (this.dom.pauseVersion) {
      this.dom.pauseVersion.textContent = `Versión ${CONFIG.version} · Caché SW: ${CONFIG.cacheName}`;
    }
    this.dom.btnQuality.textContent = CONFIG.quality[this.quality].label;
    this.updateHotbarUI();
    this.updateHudUI();
    this.updateClickHint();
    if (this.shouldBlinkOnWake && this.dom.eyelids) {
      this.shouldBlinkOnWake = false;
      this.wakeAnimTimer = this.wakeAnimDuration;
      this.currentEyeHeight = 0.28;
      this.player.pitch = 0.26;
      this.player.yaw = -0.32;
      this.dom.eyelids.classList.remove("hidden", "opening");
      void this.dom.eyelids.offsetWidth;
      this.dom.eyelids.classList.add("opening");
      setTimeout(() => {
        this.dom.eyelids.classList.add("hidden");
        this.dom.eyelids.classList.remove("opening");
      }, 4500);
    }
  }

  toggleInventory(force) {
    const open = force !== undefined ? force : this.state !== STATES.INVENTORY;
    if (open && this.state === STATES.PLAYING) {
      this.state = STATES.INVENTORY;
      if (document.pointerLockElement === this.canvas) {
        document.exitPointerLock();
      }
      this.keys.clear();
      this.renderInventory();
      this.dom.inventoryModal.classList.remove("hidden");
      this.updateClickHint();
    } else if (!open && this.state === STATES.INVENTORY) {
      this.state = STATES.PLAYING;
      this.dom.inventoryModal.classList.add("hidden");
      this.updateClickHint();
    }
  }

  toggleGuide(force) {
    const open = force !== undefined ? force : this.state !== STATES.GUIDE;
    if (open && this.state === STATES.PLAYING) {
      this.state = STATES.GUIDE;
      if (document.pointerLockElement === this.canvas) document.exitPointerLock();
      this.keys.clear();
      this.renderGuide();
      this.dom.guideModal.classList.remove("hidden");
      this.updateClickHint();
    } else if (!open && this.state === STATES.GUIDE) {
      this.state = STATES.PLAYING;
      this.dom.guideModal.classList.add("hidden");
      this.updateClickHint();
    }
  }

  toggleControls(force) {
    if (!this.dom.controlsModal) return;
    const open = force !== undefined ? force : !this.controlsOpen;
    this.controlsOpen = open;
    if (open) {
      if (this.dom.btnCtrlMute) this.dom.btnCtrlMute.textContent = "Sonido: " + (this.audio.muted ? "Silencio" : "Activo");
      if (this.dom.btnCtrlQuality) this.dom.btnCtrlQuality.textContent = "Calidad: " + CONFIG.quality[this.quality].label;
      this.dom.controlsModal.classList.remove("hidden");
    } else {
      this.dom.controlsModal.classList.add("hidden");
      this.updateClickHint();
    }
  }

  renderGuide() { renderGuideView(this); }

  toggleMap(force) {
    if ((this.inventory.map || 0) <= 0 && force !== false) {
      this.showToast("Necesitas trazar un Mapa en Recetas (G) o Inventario (I).");
      return;
    }
    const open = force !== undefined ? force : this.state !== STATES.MAP;
    if (open && this.state === STATES.PLAYING) {
      this.state = STATES.MAP;
      if (document.pointerLockElement === this.canvas) document.exitPointerLock();
      this.keys.clear();
      this.renderMap();
      this.dom.mapModal.classList.remove("hidden");
      this.updateClickHint();
    } else if (!open && this.state === STATES.MAP) {
      this.state = STATES.PLAYING;
      this.dom.mapModal.classList.add("hidden");
      this.updateClickHint();
    }
  }

  revealMapAround(wx, wz, radius) {
    const cols = 48, rows = 36;
    const minX = -340, spanX = 680, minZ = -320, spanZ = 480;
    const r2 = radius * radius;
    for (let r = 0; r < rows; r++) {
      const cz = minZ + ((r + 0.5) / rows) * spanZ;
      for (let c = 0; c < cols; c++) {
        const cx = minX + ((c + 0.5) / cols) * spanX;
        const dx = cx - wx, dz = cz - wz;
        if (dx * dx + dz * dz <= r2) this.mapFog[r * cols + c] = 1;
      }
    }
  }

  renderMap() { renderMapView(this); }

  renderInventory() { renderInventoryView(this); }

  togglePause(force) {
    const pause = force !== undefined ? force : this.state !== STATES.PAUSED;
    if (pause && (this.state === STATES.PLAYING || this.state === STATES.SHIP_PROLOGUE)) {
      this.pauseReturnState = this.state;
      this.state = STATES.PAUSED;
      if (document.pointerLockElement === this.canvas) {
        document.exitPointerLock();
      }
      this.keys.clear();
      this.joyVec.x = 0;
      this.joyVec.y = 0;
      this.dom.pauseModal.classList.remove("hidden");
      this.dom.btnPauseMute.textContent = "Sonido: " + (this.audio.muted ? "Silencio" : "Activo");
      this.dom.btnPauseQuality.textContent = "Calidad: " + CONFIG.quality[this.quality].label;
      this.updateClickHint();
    } else if (!pause && this.state === STATES.PAUSED) {
      this.state = this.pauseReturnState || STATES.PLAYING;
      this.dom.pauseModal.classList.add("hidden");
      this.updateClickHint();
    }
  }

  toggleJournal(force) {
    const open = force !== undefined ? force : this.state !== STATES.JOURNAL;
    if (open && (this.state === STATES.PLAYING || this.state === STATES.PAUSED)) {
      this.journalReturnState = this.state;
      this.state = STATES.JOURNAL;
      if (document.pointerLockElement === this.canvas) {
        document.exitPointerLock();
      }
      this.renderJournal();
      this.dom.pauseModal.classList.add("hidden");
      this.dom.journalModal.classList.remove("hidden");
      this.keys.clear();
    } else if (!open && this.state === STATES.JOURNAL) {
      this.dom.journalModal.classList.add("hidden");
      if (this.journalReturnState === STATES.PAUSED) {
        this.state = STATES.PAUSED;
        this.dom.pauseModal.classList.remove("hidden");
      } else {
        this.state = STATES.PLAYING;
      }
      this.updateClickHint();
    }
  }

  useBandage() {
    if ((this.inventory.bandage || 0) < 1) return;
    if (this.stats.health >= 100 && this.woundTimer <= 0 && this.burnTimer <= 0) {
      this.showToast("No necesitas una venda ahora.");
      return;
    }
    this.inventory.bandage--;
    this.stats.health = clamp(this.stats.health + 28, 0, 100);
    this.woundTimer = 0;
    this.burnTimer = 0;
    this.damageFlash = 0;
    this.audio.playPickup(true);
    this.handActionMode = 1;
    this.handActionTimer = 0.28;
    this.updateConditionsUI();
    this.showToast("Aplicaste una venda: +28 Salud, herida y quemadura tratadas.");
    this.scheduleSave();
  }

  updateConditionsUI() {
    if (!this.dom.hudConditions) return;
    const chips = [];
    if (this.woundTimer > 0) chips.push(["Herida", ""]);
    if (this.burnTimer > 0) chips.push(["Quemadura", ""]);
    if (this.coldTimer > 0) chips.push(["Resfriado", "cold"]);
    if (this.stomachSickTimer > 0) chips.push(["Malestar", "sick"]);
    const rescueCount = (this.flags.hasTransmitter ? 1 : 0) + (this.flags.hasBattery ? 1 : 0) + (this.flags.hasAntenna ? 1 : 0);
    if (rescueCount > 0 && !this.flags.rescueDone) chips.push([`Rescate ${rescueCount}/3`, "cold"]);
    else if (this.flags.rescueDone) chips.push(["Rescate activo", "cold"]);
    const key = chips.map((c) => c[0]).join("|");
    if (key === this.lastConditionsKey) return;
    this.lastConditionsKey = key;
    this.dom.hudConditions.textContent = "";
    if (chips.length === 0) {
      this.dom.hudConditions.classList.add("hidden");
      return;
    }
    this.dom.hudConditions.classList.remove("hidden");
    for (const [label, cls] of chips) {
      const span = document.createElement("span");
      span.className = "cond-chip" + (cls ? " " + cls : "");
      span.textContent = label;
      this.dom.hudConditions.appendChild(span);
    }
  }

  renderJournal() {
    if (this.dom.journalHeading) {
      this.dom.journalHeading.textContent = `Diario de ${this.playerName || "Náufrago"}`;
    }
    for (const btn of this.dom.journalTabs) {
      const active = btn.dataset.jtab === this.journalTab;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    }
    this.dom.journalEntries.textContent = "";
    const filtered = JOURNAL_ENTRIES.filter((e) => (e.tab || "cronica") === this.journalTab);
    for (const entry of filtered) {
      const unlocked = entry.tab === "manual" || this.unlockedJournal.has(entry.id);
      const card = document.createElement("article");
      card.className = "journal-entry" + (unlocked ? "" : " locked");

      const h3 = document.createElement("h3");
      h3.textContent = unlocked ? entry.title : "Entrada bloqueada";

      const p = document.createElement("p");
      p.textContent = unlocked
        ? entry.text
        : (entry.tab === "pistas"
          ? "Explora la isla, el arrecife y sus campamentos para hallar esta pista."
          : "Explora la playa y realiza acciones de supervivencia para desbloquear esta nota.");

      card.appendChild(h3);
      card.appendChild(p);
      this.dom.journalEntries.appendChild(card);
    }
  }

  unlockJournal(id, silent = false) {
    if (!JOURNAL_IDS.has(id) || this.unlockedJournal.has(id)) return;
    this.unlockedJournal.add(id);
    if (!silent) {
      const meta = JOURNAL_ENTRIES.find((e) => e.id === id);
      this.showToast("Diario: " + (meta ? meta.title : id));
    }
    this.scheduleSave();
  }

  enterFullscreenLandscape() {
    const el = document.documentElement;
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    const lockLandscape = () => {
      try {
        if (screen.orientation && typeof screen.orientation.lock === "function") {
          screen.orientation.lock("landscape").catch(() => {});
        }
      } catch (_) {}
      setTimeout(() => this.resize(), 180);
    };
    try {
      if (req && !(document.fullscreenElement || document.webkitFullscreenElement)) {
        const res = req.call(el);
        if (res && typeof res.then === "function") res.then(lockLandscape).catch(() => lockLandscape());
        else lockLandscape();
      } else {
        lockLandscape();
      }
    } catch (_) {
      lockLandscape();
    }
  }

  toggleFullscreen() {
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (fsEl) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      try {
        if (exit) exit.call(document);
        if (screen.orientation && typeof screen.orientation.unlock === "function") screen.orientation.unlock();
      } catch (_) {}
      return;
    }
    this.enterFullscreenLandscape();
  }

  updateFullscreenUI() {
    if (!this.dom.btnFullscreen) return;
    const active = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    this.dom.btnFullscreen.textContent = active ? "Salir FS" : "Pantalla";
    this.dom.btnFullscreen.classList.toggle("active", active);
  }

  updateClickHint() {
    const show = this.state === STATES.PLAYING && !this.touchMode && !this.pointerLocked;
    this.dom.clickHint.classList.toggle("hidden", !show);
  }

  showRadioSubtitle(msg, duration = 6.2) {
    if (!this.dom.radioSubtitle || !this.dom.radioSubtitleText) {
      this.showToast(msg);
      return;
    }
    this.dom.radioSubtitleText.textContent = msg;
    this.dom.radioSubtitle.classList.remove("hidden");
    this.radioSubTimer = duration;
  }

  playMicroIntro(onDone) {
    if (!this.dom.microIntro || !this.dom.microIntroText) {
      onDone();
      return;
    }
    this.dom.prologue.classList.add("hidden");
    if (this.dom.shipHud) this.dom.shipHud.classList.add("hidden");
    this.dom.microIntro.classList.remove("hidden");
    this.microIntroCb = onDone;
    const lines = [
      "«…Mayday, Mayday. M/V Christine haciendo agua al norte del arrecife…»",
      "La tormenta partió la cubierta antes del amanecer. El mar te arrastró hacia una isla desconocida.",
      "Si alguien más llegó a tierra… busca humo alto hacia el oeste."
    ];
    let idx = 0;
    this.dom.microIntroText.textContent = lines[0];
    this.audio.playRadioStatic(1.1);
    if (this.microIntroTimer) clearInterval(this.microIntroTimer);
    this.microIntroTimer = setInterval(() => {
      idx++;
      if (idx >= lines.length) {
        this.finishMicroIntro();
        return;
      }
      this.dom.microIntroText.textContent = lines[idx];
    }, 3100);
  }

  finishMicroIntro() {
    if (this.microIntroTimer) {
      clearInterval(this.microIntroTimer);
      this.microIntroTimer = null;
    }
    if (this.dom.microIntro) this.dom.microIntro.classList.add("hidden");
    const cb = this.microIntroCb;
    this.microIntroCb = null;
    if (cb) cb();
  }

  showToast(msg) {
    this.dom.toast.textContent = msg;
    this.dom.toast.classList.remove("hidden");
    this.toastTimer = 3.2;
  }

  checkSavedGame() {
    const parsed = this.readValidatedSave();
    this.hasSave = Boolean(parsed);
    if (this.hasSave && typeof parsed.playerName === "string") {
      const clean = this.sanitizePlayerName(parsed.playerName);
      if (clean) this.playerName = clean;
    }
    this.dom.btnContinue.classList.toggle("hidden", !this.hasSave);
    if (this.dom.btnTitleControls) this.dom.btnTitleControls.classList.toggle("hidden", !this.hasSave);
    if (this.dom.btnDeleteSave) this.dom.btnDeleteSave.classList.toggle("hidden", !this.hasSave);
    this.dom.btnStart.classList.toggle("hidden", this.hasSave || !CONFIG.prologueEnabled);
    if (this.dom.btnStartIsland) this.dom.btnStartIsland.classList.toggle("hidden", this.hasSave);
    if (this.dom.prologueNameWrap) this.dom.prologueNameWrap.classList.toggle("hidden", this.hasSave);
    if (this.dom.prologueLinesWrap) this.dom.prologueLinesWrap.classList.toggle("hidden", this.hasSave);
    if (this.dom.prologueKeys) this.dom.prologueKeys.classList.toggle("hidden", this.hasSave);
    if (this.dom.saveSummary) {
      if (this.hasSave) {
        const hh = String(Math.floor(parsed.minutes / 60)).padStart(2, "0");
        const mm = String(Math.floor(parsed.minutes % 60)).padStart(2, "0");
        const name = this.playerName || "Náufrago";
        this.dom.saveSummary.textContent = `Partida guardada: ${name} · Día ${Math.floor(parsed.day)} · ${hh}:${mm}`;
        this.dom.saveSummary.classList.remove("hidden");
      } else {
        this.dom.saveSummary.classList.add("hidden");
      }
    }
  }

  readValidatedSave() {
    return readValidatedSave();
  }

  loadSavedGame() {
    const d = this.readValidatedSave();
    if (!d) return;
    this.player.x = d.player.x;
    this.player.z = d.player.z;
    this.player.yaw = d.player.yaw;
    this.player.pitch = d.player.pitch;
    this.stats.health = d.stats.health;
    this.stats.energy = d.stats.energy;
    this.stats.hunger = d.stats.hunger;
    this.stats.thirst = d.stats.thirst;
    this.inventory.coco = Math.floor(d.inventory.coco);
    this.inventory.wood = Math.floor(d.inventory.wood);
    this.inventory.leaf = Math.floor(d.inventory.leaf);
    this.inventory.torch = typeof d.inventory.torch === "number" && Number.isFinite(d.inventory.torch)
      ? clamp(Math.floor(d.inventory.torch), 0, 99)
      : 0;
    this.inventory.aloe = typeof d.inventory.aloe === "number" && Number.isFinite(d.inventory.aloe)
      ? clamp(Math.floor(d.inventory.aloe), 0, 99)
      : 0;
    this.inventory.fish = typeof d.inventory.fish === "number" && Number.isFinite(d.inventory.fish)
      ? clamp(Math.floor(d.inventory.fish), 0, 99)
      : 0;
    this.inventory.spear = typeof d.inventory.spear === "number" && Number.isFinite(d.inventory.spear)
      ? clamp(Math.floor(d.inventory.spear), 0, 1)
      : 0;
    this.inventory.map = typeof d.inventory.map === "number" && Number.isFinite(d.inventory.map)
      ? clamp(Math.floor(d.inventory.map), 0, 1)
      : 0;
    this.cabinBuilt = Boolean(d.cabinBuilt);
    this.cabinStage = this.cabinBuilt
      ? 8
      : (typeof d.cabinStage === "number" && Number.isFinite(d.cabinStage) ? clamp(Math.floor(d.cabinStage), 0, 7) : 0);
    this.cabinWinStage = typeof d.cabinWinStage === "number" && Number.isFinite(d.cabinWinStage)
      ? clamp(Math.floor(d.cabinWinStage), 0, 2)
      : (d.cabinWindows ? 2 : 0);
    this.cabinStoveStage = typeof d.cabinStoveStage === "number" && Number.isFinite(d.cabinStoveStage)
      ? clamp(Math.floor(d.cabinStoveStage), 0, 3)
      : 0;
    this.cabinStoveFuel = typeof d.cabinStoveFuel === "number" && Number.isFinite(d.cabinStoveFuel)
      ? clamp(d.cabinStoveFuel, 0, 100)
      : (this.cabinStoveStage >= 3 ? 100 : 0);
    this.waterFilterBuilt = Boolean(d.waterFilterBuilt);
    this.waterFilterStage = this.waterFilterBuilt
      ? 4
      : (typeof d.waterFilterStage === "number" && Number.isFinite(d.waterFilterStage) ? clamp(Math.floor(d.waterFilterStage), 0, 3) : 0);
    this.waterFilterTimer = typeof d.waterFilterTimer === "number" && Number.isFinite(d.waterFilterTimer) ? clamp(d.waterFilterTimer, 0, 120) : 0;
    this.solarStillStage = typeof d.solarStillStage === "number" && Number.isFinite(d.solarStillStage) ? clamp(Math.floor(d.solarStillStage), 0, 3) : 0;
    this.solarStillTimer = typeof d.solarStillTimer === "number" && Number.isFinite(d.solarStillTimer) ? clamp(d.solarStillTimer, 0, 120) : 0;
    this.smokerTimer = typeof d.smokerTimer === "number" && Number.isFinite(d.smokerTimer) ? clamp(d.smokerTimer, 0, 120) : 0;
    this.smokerItem = (d.smokerItem === "fish" || d.smokerItem === "meat") ? d.smokerItem : "";
    this.rodDur = typeof d.rodDur === "number" && Number.isFinite(d.rodDur) ? clamp(Math.floor(d.rodDur), 0, 10) : 10;
    this.spearDur = typeof d.spearDur === "number" && Number.isFinite(d.spearDur) ? clamp(Math.floor(d.spearDur), 0, 14) : 14;
    this.axeDur = typeof d.axeDur === "number" && Number.isFinite(d.axeDur) ? clamp(Math.floor(d.axeDur), 0, 18) : 18;
    this.canopyBuilt = Boolean(d.canopyBuilt);
    this.canopyStage = this.canopyBuilt
      ? 4
      : (typeof d.canopyStage === "number" && Number.isFinite(d.canopyStage) ? clamp(Math.floor(d.canopyStage), 0, 3) : 0);
    for (const k of ["stone", "charcoal", "cookedFish", "fiber", "rope", "axe", "bandage", "fishingRod", "crab", "cookedCrab", "meat", "cookedMeat", "rawWater", "boiledWater", "smokedFish", "smokedMeat", "wildBerry", "toxicBerry", "palmHat", "canteen", "seaWater", "seaSalt", "saltedFish"]) {
      this.inventory[k] = typeof d.inventory[k] === "number" && Number.isFinite(d.inventory[k])
        ? clamp(Math.floor(d.inventory[k]), 0, 99)
        : 0;
    }
    this.burnTimer = typeof d.burnTimer === "number" && Number.isFinite(d.burnTimer)
      ? clamp(d.burnTimer, 0, 30)
      : 0;
    this.woundTimer = typeof d.woundTimer === "number" && Number.isFinite(d.woundTimer)
      ? clamp(d.woundTimer, 0, 60)
      : 0;
    this.coldTimer = typeof d.coldTimer === "number" && Number.isFinite(d.coldTimer)
      ? clamp(d.coldTimer, 0, 60)
      : 0;
    this.stomachSickTimer = typeof d.stomachSickTimer === "number" && Number.isFinite(d.stomachSickTimer)
      ? clamp(d.stomachSickTimer, 0, 45)
      : 0;
    this.wetness = typeof d.wetness === "number" && Number.isFinite(d.wetness)
      ? clamp(d.wetness, 0, 100)
      : 0;
    this.warmth = typeof d.warmth === "number" && Number.isFinite(d.warmth)
      ? clamp(d.warmth, 0, 100)
      : 100;
    this.morale = typeof d.morale === "number" && Number.isFinite(d.morale)
      ? clamp(d.morale, 0, 100)
      : 100;
    this.smokerBuilt = Boolean(d.smokerBuilt);
    this.windbreakBuilt = Boolean(d.windbreakBuilt);
    this.canteenCharges = typeof d.canteenCharges === "number" && Number.isFinite(d.canteenCharges)
      ? clamp(Math.floor(d.canteenCharges), 0, 4)
      : 0;
    this.gardenStage = typeof d.gardenStage === "number" && Number.isFinite(d.gardenStage)
      ? clamp(Math.floor(d.gardenStage), 0, 3)
      : 0;
    this.gardenWatered = Boolean(d.gardenWatered);
    this.gardenTimer = typeof d.gardenTimer === "number" && Number.isFinite(d.gardenTimer)
      ? clamp(d.gardenTimer, 0, 300)
      : 0;
    this.cairns = [];
    if (Array.isArray(d.cairns)) {
      for (const pair of d.cairns.slice(0, 12)) {
        if (Array.isArray(pair) && pair.length === 2 && typeof pair[0] === "number" && typeof pair[1] === "number" && Number.isFinite(pair[0]) && Number.isFinite(pair[1])) {
          this.cairns.push({ x: clamp(pair[0], -320, 320), z: clamp(pair[1], -300, 100) });
        }
      }
    }
    this.torchLit = Boolean(d.torchLit && this.inventory.torch > 0);
    this.torchFuel = typeof d.torchFuel === "number" && Number.isFinite(d.torchFuel) ? clamp(d.torchFuel, 0, 100) : 100;
    this.torchLowWarned = this.torchFuel <= 20;
    const secSet = new Set(Array.isArray(d.secrets) ? d.secrets.filter((x) => typeof x === "string") : []);
    for (const s of this.secrets) s.found = secSet.has(s.id);
    this.day = Math.floor(d.day);
    this.minutes = d.minutes;
    if (typeof d.playerName === "string") {
      const clean = this.sanitizePlayerName(d.playerName);
      if (clean) this.playerName = clean;
    }
    this.flags.campfireLit = Boolean(d.flags && d.flags.campfireLit);
    this.flags.shelterBuilt = Boolean(d.flags && d.flags.shelterBuilt);
    this.flags.hasTransmitter = Boolean(d.flags && d.flags.hasTransmitter);
    this.flags.hasBattery = Boolean(d.flags && d.flags.hasBattery);
    this.flags.hasAntenna = Boolean(d.flags && d.flags.hasAntenna);
    this.flags.rescueDone = Boolean(d.flags && d.flags.rescueDone);
    this.campfireFuel = this.flags.campfireLit
      ? (typeof d.campfireFuel === "number" && Number.isFinite(d.campfireFuel) ? clamp(d.campfireFuel, 1, 100) : 100)
      : 0;
    this.campfireStage = this.flags.campfireLit
      ? 4
      : (typeof d.campfireStage === "number" && Number.isFinite(d.campfireStage) ? clamp(Math.floor(d.campfireStage), 0, 3) : 0);
    this.shelterStage = this.flags.shelterBuilt
      ? 6
      : (typeof d.shelterStage === "number" && Number.isFinite(d.shelterStage) ? clamp(Math.floor(d.shelterStage), 0, 5) : 0);
    if (Array.isArray(d.shelterPos) && d.shelterPos.length === 2
      && typeof d.shelterPos[0] === "number" && Number.isFinite(d.shelterPos[0])
      && typeof d.shelterPos[1] === "number" && Number.isFinite(d.shelterPos[1])) {
      this.shelterPos = [clamp(d.shelterPos[0], -300, 300), clamp(d.shelterPos[1], -280, 4.5)];
      if (this.shelterShadowSpot) {
        this.shelterShadowSpot.x = this.shelterPos[0];
        this.shelterShadowSpot.z = this.shelterPos[1];
      }
    }
    const loadPos = (arr) => (Array.isArray(arr) && arr.length === 2 && typeof arr[0] === "number" && typeof arr[1] === "number" && Number.isFinite(arr[0]) && Number.isFinite(arr[1]))
      ? [clamp(arr[0], -300, 300), clamp(arr[1], -280, 4.5)]
      : null;
    const savedFire = loadPos(d.campfirePos);
    if (savedFire) {
      this.campfirePos = savedFire;
      if (this.campfireShadowSpot) { this.campfireShadowSpot.x = savedFire[0]; this.campfireShadowSpot.z = savedFire[1]; }
      if (this.fireWorldPos) {
        this.fireWorldPos[0] = savedFire[0];
        this.fireWorldPos[1] = getTerrainHeight(savedFire[0], savedFire[1]) + 0.55;
        this.fireWorldPos[2] = savedFire[1];
      }
    }
    const savedCanopy = loadPos(d.canopyPos);
    if (savedCanopy) this.canopyPos = savedCanopy;
    const savedCabin = loadPos(d.cabinPos);
    if (savedCabin) {
      this.cabinPos = savedCabin;
      if (this.cabinShadowSpot) { this.cabinShadowSpot.x = savedCabin[0]; this.cabinShadowSpot.z = savedCabin[1]; }
    }
    if (Array.isArray(d.drops)) {
      const allowed = new Set(["torch", "spear", "fishingRod"]);
      for (let i = 0; i < Math.min(d.drops.length, 12); i++) {
        const dr = d.drops[i];
        if (!dr || !allowed.has(dr.t) || typeof dr.x !== "number" || !Number.isFinite(dr.x) || typeof dr.z !== "number" || !Number.isFinite(dr.z)) continue;
        this.pickups.push({
          id: `drop_${dr.t}_load_${i}`,
          type: dr.t,
          x: clamp(dr.x, -108, 108),
          z: clamp(dr.z, -100, 100),
          rot: 0,
          collected: false
        });
      }
    }

    const colSet = new Set(Array.isArray(d.collected) ? d.collected.filter((x) => typeof x === "string") : []);
    for (const p of this.pickups) p.collected = colSet.has(p.id);

    this.unlockedJournal = new Set();
    if (Array.isArray(d.journal)) {
      for (const id of d.journal) {
        if (typeof id === "string" && JOURNAL_IDS.has(id)) {
          this.unlockedJournal.add(id);
        }
      }
    }
    this.unlockedJournal.add("wake");
    if (typeof d.mapFog === "string") decodeMapFog(d.mapFog, this.mapFog);
    if (Array.isArray(d.cocos)) {
      const cmap = new Map(d.cocos.filter((e) => Array.isArray(e) && typeof e[0] === "string" && typeof e[1] === "number" && Number.isFinite(e[1])));
      for (const pm of this.palmTrees) {
        if (cmap.has(pm.id)) pm.cocosLeft = clamp(Math.floor(cmap.get(pm.id)), 0, pm.initCocos || 3);
      }
    }
    if (Array.isArray(d.chops)) {
      const hmap = new Map(d.chops.filter((e) => Array.isArray(e) && typeof e[0] === "string" && typeof e[1] === "number" && Number.isFinite(e[1])));
      for (const pm of this.palmTrees) {
        if (hmap.has(pm.id)) pm.chopLeft = clamp(Math.floor(hmap.get(pm.id)), 0, 3);
      }
    }
    this.updateConditionsUI();
    this.updateHotbarUI();
  }

  exportSaveJson() {
    try {
      const payload = buildSavePayload(this);
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `naufrago-save-dia${Math.max(1, Math.floor(this.day))}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      this.showToast("Partida exportada en formato .json.");
    } catch (_) {
      this.showToast("No se pudo exportar la partida.");
    }
  }

  importSaveJson(ev) {
    const file = ev && ev.target && ev.target.files ? ev.target.files[0] : null;
    if (ev && ev.target) ev.target.value = "";
    if (!file) return;
    if (file.size > 16000) {
      this.showToast("Archivo demasiado grande o inválido.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const valid = parseImportedSave(String(reader.result || ""));
      if (!valid) {
        this.showToast("Guardado .json inválido o rechazado por seguridad.");
        return;
      }
      writeSave(valid);
      this.hasSave = true;
      this.loadSavedGame();
      this.toggleControls(false);
      this.beginPlaying();
      this.showToast("Partida importada correctamente.");
    };
    reader.onerror = () => this.showToast("No se pudo leer el archivo.");
    reader.readAsText(file);
  }

  saveNow() {
    if (this.state === STATES.GAMEOVER) return;
    writeSave(buildSavePayload(this));
  }

  scheduleSave(immediate = false) {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    if (immediate) {
      this.saveNow();
      return;
    }
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.saveNow();
    }, CONFIG.saveDebounceMs);
  }

  clearSave() {
    removeSave();
  }

  // ============================================================================
  // 10. INTERACCIÓN Y BUSHCRAFT
  // ============================================================================
  selectHotbarSlot(index) {
    this.selectedSlot = index;
    const slot = this.slotEls[index];
    if (slot && slot.itemId) {
      const qty = this.inventory[slot.itemId] || 0;
      this.showToast(`${ITEM_META[slot.itemId].name} (x${qty}) · pulsa E para usar`);
    }
    this.updateHotbarUI();
  }

  useHotbarSlot(index) {
    this.selectedSlot = index;
    const slot = this.slotEls[index];
    if (slot && slot.itemId === "coco" && this.inventory.coco > 0 && this.state === STATES.PLAYING) {
      this.inventory.coco--;
      this.stats.thirst = clamp(this.stats.thirst + CONFIG.cocoRestore.thirst, 0, 100);
      this.stats.hunger = clamp(this.stats.hunger + CONFIG.cocoRestore.hunger, 0, 100);
      this.stats.energy = clamp(this.stats.energy + CONFIG.cocoRestore.energy, 0, 100);
      this.startEatAnim();
      this.unlockJournal("water");
      this.showToast("Bebiste y comiste un coco (+Sed, +Hambre)");
      this.scheduleSave();
    } else if (slot && slot.itemId === "torch" && this.state === STATES.PLAYING) {
      this.toggleTorch();
    } else if (slot && slot.itemId === "aloe" && (this.inventory.aloe || 0) > 0 && this.state === STATES.PLAYING) {
      this.inventory.aloe--;
      this.stats.health = clamp(this.stats.health + 22, 0, 100);
      this.burnTimer = 0;
      this.audio.playPickup(true);
      this.handActionMode = 1;
      this.handActionTimer = 0.28;
      this.unlockJournal("medicine");
      this.showToast("Aplicaste aloe: +Salud y quemadura aliviada.");
      this.scheduleSave();
    } else if (slot && slot.itemId === "fish" && (this.inventory.fish || 0) > 0 && this.state === STATES.PLAYING) {
      this.inventory.fish--;
      this.stats.hunger = clamp(this.stats.hunger + 32, 0, 100);
      this.stats.energy = clamp(this.stats.energy + 12, 0, 100);
      this.startEatAnim();
      this.showToast("Comiste pescado (+Hambre, +Energía).");
      this.scheduleSave();
    }
    this.updateHotbarUI();
  }

  updateHotbarUI() {
    for (let i = 0; i < this.slotEls.length; i++) {
      const s = this.slotEls[i];
      s.btn.classList.toggle("selected", i === this.selectedSlot);
      if (s.itemId) {
        s.qtyEl.textContent = String(this.inventory[s.itemId] || 0);
      }
    }
  }

  findInteractTarget() {
    if (this.adminFly && Math.abs(this.flyY - getTerrainHeight(this.player.x, this.player.z)) > 4.0) {
      return null;
    }
    const fwdX = -Math.sin(this.player.yaw);
    const fwdZ = -Math.cos(this.player.yaw);
    let best = null;
    let bestScore = Infinity;

    const consider = (tx, tz, label, action, data, maxRange = CONFIG.interactRange) => {
      const dx = tx - this.player.x;
      const dz = tz - this.player.z;
      const dist = Math.hypot(dx, dz);
      if (dist > maxRange) return;
      if (this.adminFly && Math.abs(this.flyY - getTerrainHeight(tx, tz)) > 4.2) return;
      const dot = dist > 0.01 ? (dx * fwdX + dz * fwdZ) / dist : 1;
      if (dot < CONFIG.interactDotMin && dist > 1.35) return;
      const score = dist - dot * 1.1;
      if (score < bestScore) {
        bestScore = score;
        best = { label, action, data };
      }
    };

    for (const p of this.pickups) {
      if (p.collected) continue;
      const label = ITEM_META[p.type]
        ? (p.type === "coco" ? "Recolectar coco"
          : p.type === "wood" ? "Recolectar madera seca"
            : p.type === "aloe" ? "Recolectar aloe (medicina)"
              : p.type === "stone" ? "Recolectar piedra"
                : p.type === "charcoal" ? "Recolectar carbón"
                  : p.type === "fiber" ? "Recolectar fibra vegetal"
                    : p.type === "leaf" ? "Recolectar hoja de palma"
                      : `Recoger ${ITEM_META[p.type].name}`)
        : "Recoger objeto";
      consider(p.x, p.z, label, "pickup", p);
    }

    // Palmeras con cocos (mantener E para agitar y tumbar)
    for (const pm of this.palmTrees) {
      if (pm.cocosLeft <= 0) continue;
      consider(pm.x, pm.z, `Mantén [E] para mover palma (${pm.cocosLeft} cocos)`, "knock_coco", pm);
    }

    // Peces en el mar y arrecife (según especie requieren mano, lanza o caña)
    const hasRod = !this.handHidden && (this.inventory.fishingRod || 0) > 0;
    const hasSpear = !this.handHidden && (this.inventory.spear || 0) > 0;
    if (this.inWater || hasRod || this.player.z > 0.5) {
      const fishRange = hasRod ? 9.5 : (CONFIG.interactRange + (hasSpear ? 2.2 : 0));
      for (const fi of this.fishes) {
        if (fi.caught) continue;
        const fname = fi.name || "Pez";
        if (fi.species === 3 && !hasRod) {
          consider(fi.x, fi.z, `${fname} (requiere caña de pescar)`, "need_tool", { msg: "El atún requiere una caña de pescar (G)." }, fishRange);
        } else if ((fi.species === 1 || fi.species === 2) && !hasRod && !hasSpear) {
          consider(fi.x, fi.z, `${fname} (requiere lanza o caña)`, "need_tool", { msg: `Para atrapar ${fname} necesitas lanza o caña.` }, fishRange);
        } else {
          const lbl = hasRod
            ? (this.fishingState === "bite" ? "¡PICA! Clic izq. (o E) para tirar" : (this.fishingState === "waiting" ? "Esperando picada…" : "Caña: clic izq. (o E) para lanzar"))
            : (hasSpear ? `Pescar ${fname} con lanza` : `Atrapar ${fname}`);
          consider(fi.x, fi.z, lbl, "catch_fish", fi, fishRange);
        }
      }
    }

    // Cabaña grande paso a paso (8 etapas visuales tras terminar el refugio lean-to)
    const [cabX, cabZ] = this.cabinPos;
    const cabinUnlocked = this.cabinBuilt || this.cabinStage > 0 || (this.flags.shelterBuilt && (this.inventory.wood || 0) >= 4);
    if (!this.cabinBuilt && cabinUnlocked) {
      const cSteps = [
        { need: "wood", qty: 4, label: "Construir base y suelo (4 Madera)" },
        { need: "wood", qty: 3, label: "Levantar pared trasera (3 Madera)" },
        { need: "wood", qty: 3, label: "Levantar pared izquierda (3 Madera)" },
        { need: "wood", qty: 3, label: "Levantar pared derecha (3 Madera)" },
        { need: "wood", qty: 3, label: "Levantar frente y marco (3 Madera)" },
        { need: "leaf", qty: 8, label: "Cubrir techo izquierdo (8 Hojas)" },
        { need: "leaf", qty: 8, label: "Cubrir techo derecho (8 Hojas)" },
        { need: "wood", qty: 4, label: "Armar cama, chimenea y puerta (4 Madera)" }
      ];
      const st = cSteps[this.cabinStage] || cSteps[0];
      const have = this.inventory[st.need] || 0;
      const lbl = have >= st.qty
        ? `Cabaña (${this.cabinStage + 1}/8): ${st.label}`
        : `Cabaña (${this.cabinStage + 1}/8): falta ${st.qty} ${st.need === "wood" ? "Madera" : "Hojas"}`;
      consider(cabX, cabZ + 2.1, lbl, "cabin_step", st);
    } else if (this.cabinBuilt) {
      consider(cabX, cabZ + 2.0, this.cabinDoorOpen ? "Cerrar puerta de la cabaña" : "Abrir puerta de la cabaña", "cabin_door", null);
      consider(cabX - 1.2, cabZ - 0.9, "Dormir en la cama (+100 E, +22 S, +28 M, 6 h)", "cabin_sleep", null);
      // Ventanas paso a paso (2 etapas)
      if (this.cabinWinStage < 2) {
        const wSteps = [
          { need: "wood", qty: 1, label: "Colocar marcos de madera (1 Madera)" },
          { need: "rope", qty: 1, extra: "wood", extraQty: 1, label: "Montar contraventanas (1 Madera, 1 Cuerda)" }
        ];
        const ws = wSteps[this.cabinWinStage] || wSteps[0];
        const okW = (this.inventory[ws.need] || 0) >= ws.qty && (!ws.extra || (this.inventory[ws.extra] || 0) >= ws.extraQty);
        consider(cabX - 2.1, cabZ, okW ? `Ventanas (${this.cabinWinStage + 1}/2): ${ws.label}` : `Ventanas (${this.cabinWinStage + 1}/2): falta ${ws.label}`, "cabin_win_step", ws);
      }
      // Fogón rústico ventilado paso a paso (3 etapas)
      if (this.cabinStoveStage < 3) {
        const sSteps = [
          { need: "stone", qty: 2, label: "Base de piedra en la esquina (2 Piedra)" },
          { need: "stone", qty: 2, extra: "wood", extraQty: 1, label: "Paredes y tiro ventilado (2 Piedra, 1 Madera)" },
          { need: "wood", qty: 1, extra: "leaf", extraQty: 1, label: "Encender brasas y rejilla (1 Madera, 1 Hoja)" }
        ];
        const ss = sSteps[this.cabinStoveStage] || sSteps[0];
        const okS = (this.inventory[ss.need] || 0) >= ss.qty && (!ss.extra || (this.inventory[ss.extra] || 0) >= ss.extraQty);
        consider(cabX + 1.85, cabZ - 1.1, okS ? `Fogón cabaña (${this.cabinStoveStage + 1}/3): ${ss.label}` : `Fogón (${this.cabinStoveStage + 1}/3): falta ${ss.label}`, "cabin_stove_step", ss);
      } else if ((this.cabinStoveFuel || 0) <= 0) {
        consider(cabX + 1.85, cabZ - 1.1, (this.inventory.wood || 0) >= 1 ? "Encender / recargar fogón de la cabaña (1 Madera)" : "Fogón apagado (falta 1 Madera)", "cabin_stove_refuel", null);
      } else {
        const sPct = Math.round(this.cabinStoveFuel || 0);
        if ((this.inventory.rawWater || 0) > 0) {
          consider(cabX + 1.85, cabZ - 1.1, `Hervir agua en el fogón (${sPct}%)`, "campfire_boil", null);
        } else if ((this.inventory.fish || 0) > 0) {
          consider(cabX + 1.85, cabZ - 1.1, `Asar pescado en el fogón (${sPct}%)`, "campfire_cook", null);
        } else if ((this.inventory.meat || 0) > 0) {
          consider(cabX + 1.85, cabZ - 1.1, `Asar carne en el fogón (${sPct}%)`, "campfire_cook_meat", null);
        } else if ((this.inventory.crab || 0) > 0) {
          consider(cabX + 1.85, cabZ - 1.1, `Asar cangrejo en el fogón (${sPct}%)`, "campfire_cook_crab", null);
        } else if ((this.inventory.seaWater || 0) > 0) {
          consider(cabX + 1.85, cabZ - 1.1, `Evaporar agua de mar → Sal (${sPct}%)`, "campfire_salt", null);
        } else if ((this.inventory.wood || 0) >= 1) {
          consider(cabX + 1.85, cabZ - 1.1, `Alimentar fogón de la cabaña (${sPct}%)`, "cabin_stove_refuel", null);
        }
      }
    }

    // Hallazgos ocultos de la isla
    for (const sec of this.secrets) {
      if (sec.found) continue;
      consider(sec.x, sec.z, sec.label, "secret", sec);
    }

    // Radio VHF del campamento oeste (reparable al reunir 3/3 piezas de rescate)
    const rCount = (this.flags.hasTransmitter ? 1 : 0) + (this.flags.hasBattery ? 1 : 0) + (this.flags.hasAntenna ? 1 : 0);
    const radioLabel = this.flags.rescueDone
      ? "Escuchar confirmación de rescate (VHF)"
      : (rCount >= 3 ? "Reparar radio VHF y pedir rescate (3/3)" : `Escuchar radio VHF del campamento (${rCount}/3 piezas)`);
    consider(CONFIG.survivorCampPos[0] + 1.5, CONFIG.survivorCampPos[1] - 1.2, radioLabel, "camp_radio", null);

    // Transmisor oxidado oculto en el asentamiento del Este (pieza clave #1 del rescate)
    if (!this.flags.hasTransmitter) {
      consider(CONFIG.tribeTotemPos[0] + 3.2, CONFIG.tribeTotemPos[1] - 1.2, "Recoger transmisor oxidado (rescate 1/3)", "tribe_transmitter", null);
    }

    // Batería marina sellada sumergida junto al arrecife (pieza clave #2 del rescate: buceo / O2)
    if (!this.flags.hasBattery) {
      consider(CONFIG.batteryPos[0], CONFIG.batteryPos[1], "Recuperar batería sellada del arrecife (rescate 2/3)", "rescue_battery", null);
    }

    // Antena de emergencia en la cima norte (pieza clave #3 del rescate: frío / viento)
    if (!this.flags.hasAntenna) {
      consider(CONFIG.antennaPos[0], CONFIG.antennaPos[1], "Desmontar antena de la cima norte (rescate 3/3)", "rescue_antenna", null);
    }

    // Ahumador bushcraft junto a la fogata (se mueve automáticamente con ella)
    const smx = this.campfirePos[0] + 2.2;
    const smz = this.campfirePos[1];
    if (!this.smokerBuilt) {
      const ok = (this.inventory.wood || 0) >= 2 && (this.inventory.rope || 0) >= 1;
      consider(smx, smz, ok ? "Construir Ahumador (2 Madera + 1 Cuerda)" : "Ahumador: requiere 2 Madera + 1 Cuerda", "smoker_build", null);
    } else if (this.smokerItem) {
      if (this.smokerTimer > 0) {
        const sLeft = Math.ceil(this.smokerTimer);
        consider(smx, smz, `Ahumando ${this.smokerItem === "fish" ? "pescado" : "carne"}… (${sLeft} s)`, "need_tool", { msg: `El ahumador tardará ${sLeft} s más (2 min en total).` });
      } else {
        consider(smx, smz, `Recoger ${this.smokerItem === "fish" ? "Pez ahumado" : "Carne ahumada"}`, "smoker_collect", null);
      }
    } else if ((this.inventory.fish || 0) > 0) {
      consider(smx, smz, "Ahumar pescado (2 min reales)", "smoker_fish", null);
    } else if ((this.inventory.meat || 0) > 0) {
      consider(smx, smz, "Ahumar carne (2 min reales)", "smoker_meat", null);
    }

    // Paravientos detrás de la fogata (reduce gasto en Viento fuerte y Lluvia)
    if (!this.windbreakBuilt) {
      const okWb = (this.inventory.wood || 0) >= 3 && (this.inventory.rope || 0) >= 1;
      consider(this.campfirePos[0], this.campfirePos[1] - 1.4, okWb ? "Construir Paravientos (3 Madera + 1 Cuerda)" : "Paravientos: requiere 3 Madera + 1 Cuerda", "windbreak_build", null);
    }

    // Huerto básico cerca del arroyo (plantar → regar → crecer % → cosechar bayas y aloe)
    const [gdx, gdz] = CONFIG.gardenPos;
    if (this.gardenStage === 0) {
      const ok = (this.inventory.wood || 0) >= 2 && (this.inventory.fiber || 0) >= 2;
      consider(gdx, gdz, ok ? "Plantar huerto (2 Madera + 2 Fibra)" : "Huerto: requiere 2 Madera + 2 Fibra", "garden_plant", null);
    } else if (this.gardenStage === 1 && !this.gardenWatered) {
      consider(gdx, gdz, (this.inventory.rawWater || 0) > 0 ? "Regar huerto (1 Agua cruda)" : "Huerto seco (necesita Agua cruda o lluvia)", "garden_water", null);
    } else if ((this.gardenStage === 1 || this.gardenStage === 2) && this.gardenWatered) {
      const pct = clamp(Math.round((this.gardenTimer / 120) * 100), 0, 99);
      consider(gdx, gdz, `Huerto creciendo (${pct}%)`, "need_tool", { msg: `Tu huerto va al ${pct}%. Vuelve cuando madure.` });
    } else if (this.gardenStage === 3) {
      consider(gdx, gdz, "Cosechar huerto (+3 Bayas silvestres, +1 Aloe)", "garden_harvest", null);
    }

    // Destilador solar en la playa (3 etapas bushcraft; solo destila con sol y sin tormenta)
    const [ssx, ssz] = CONFIG.solarStillPos;
    if (this.solarStillStage < 3) {
      const ssSteps = [
        { need: "stone", qty: 1, extra: "wood", extraQty: 1, label: "Cavar hueco y borde (1 Piedra, 1 Madera)" },
        { need: "leaf", qty: 2, extra: "fiber", extraQty: 1, label: "Embudo colector (2 Hojas, 1 Fibra)" },
        { need: "leaf", qty: 1, extra: "stone", extraQty: 1, label: "Cubierta sellada y piedra (1 Hoja, 1 Piedra)" }
      ];
      const st = ssSteps[this.solarStillStage] || ssSteps[0];
      const ok = (this.inventory[st.need] || 0) >= st.qty && (this.inventory[st.extra] || 0) >= st.extraQty;
      consider(ssx, ssz, ok ? `Destilador solar (${this.solarStillStage + 1}/3): ${st.label}` : `Destilador (${this.solarStillStage + 1}/3): falta ${st.label}`, "still_step", st);
    } else if (this.solarStillTimer > 0) {
      const left = Math.ceil(this.solarStillTimer);
      const activeSun = this.nightFactor < 0.55 && this.weather !== "Tormenta";
      consider(ssx, ssz, activeSun ? `Destilando agua con sol… (${left} s)` : "Destilador en pausa (necesita luz solar)", "need_tool", { msg: activeSun ? `Quedan ${left} s de destilación solar.` : "El destilador solar solo avanza de día y sin tormenta." });
    } else {
      consider(ssx, ssz, "Beber agua del destilador (+50 Sed pura)", "still_drink", null);
    }

    // Recoger agua de mar en la orilla para evaporarla y obtener sal marina
    if (this.player.z >= 3.2 && this.player.z <= 11.5 && (this.inventory.seaWater || 0) < 5) {
      consider(this.player.x, 7.2, "Recoger agua de mar (para sal)", "collect_seawater", null, 5.2);
    }

    // Filtro de agua junto al arroyo (invisible hasta tener todo; luego se construye en 4 etapas visuales)
    const [wfx, wfz] = CONFIG.waterFilterPos;
    if (!this.waterFilterBuilt) {
      const wfSteps = [
        { need: "wood", needLabel: "1 Madera", label: "Colocar 1er poste del trípode (1 Madera)" },
        { need: "wood", needLabel: "1 Madera", label: "Completar trípode y embudo (1 Madera)" },
        { need: "stone", needLabel: "2 Piedra", qty: 2, label: "Colocar lecho de piedras (2 Piedra)" },
        { need: "charcoal", needLabel: "1 Carbón", label: "Añadir capa de carbón (1 Carbón)" }
      ];
      const allReady = (this.inventory.wood || 0) >= 2 && (this.inventory.stone || 0) >= 2 && (this.inventory.charcoal || 0) >= 1;
      if (this.waterFilterStage > 0 || allReady) {
        const st = wfSteps[this.waterFilterStage] || wfSteps[0];
        const qtyNeed = st.qty || 1;
        const has = (this.inventory[st.need] || 0) >= qtyNeed;
        const lbl = has
          ? `Filtro (${this.waterFilterStage + 1}/4): ${st.label}`
          : `Filtro (${this.waterFilterStage + 1}/4): falta ${st.needLabel}`;
        consider(wfx, wfz, lbl, "filter_step", st);
      }
    } else if ((this.waterFilterTimer || 0) > 0) {
      const wLeft = Math.ceil(this.waterFilterTimer);
      consider(wfx, wfz, `Filtrando agua… (${wLeft} s)`, "need_tool", { msg: `El filtro tarda ${wLeft} s en preparar la siguiente toma (2 min reales).` });
    } else {
      consider(wfx, wfz, "Beber agua filtrada (+68 Sed, +8 Salud)", "filter_drink", null);
    }

    // Talar árboles con Hacha (palmeras / árboles / coníferas)
    if ((this.inventory.axe || 0) > 0 && this.chopCooldown <= 0) {
      for (const pm of this.palmTrees) {
        if (pm.chopLeft === undefined) pm.chopLeft = 3;
        if (pm.chopLeft > 0) {
          consider(pm.x, pm.z, `Talar árbol con hacha (${pm.chopLeft} cortes)`, "chop_tree", pm);
        }
      }
    }

    // Arroyo de agua dulce
    const sx = getStreamXAt(this.player.z);
    if (this.player.z < 10 && this.player.z > -12) {
      consider(sx, this.player.z, "Beber agua dulce", "drink", null);
    }

    // Fogata manual (4 etapas: yesca -> leño 1 -> leño 2 -> encender por fricción)
    const [fx, fz] = this.campfirePos;
    if (!this.flags.campfireLit) {
      const fSteps = [
        { ox: 0, oz: 0, need: "leaf", needLabel: "1 Hoja", label: "Colocar yesca (1 Hoja)" },
        { ox: -0.25, oz: 0.15, need: "wood", needLabel: "1 Madera", label: "Colocar primer tronco (1 Madera)" },
        { ox: 0.25, oz: -0.15, need: "wood", needLabel: "1 Madera", label: "Colocar segundo tronco (1 Madera)" },
        { ox: 0, oz: 0, need: null, needLabel: "", label: "Mantén [E] para encender por fricción" }
      ];
      const st = fSteps[this.campfireStage] || fSteps[0];
      const has = !st.need || this.inventory[st.need] >= 1;
      const lbl = has
        ? `Fogata (${this.campfireStage + 1}/4): ${st.label}`
        : `Fogata (${this.campfireStage + 1}/4): falta ${st.needLabel}`;
      consider(fx + st.ox, fz + st.oz, lbl, "campfire_step", st);
    } else {
      const pct = Math.round(this.campfireFuel);
      if ((this.inventory.rawWater || 0) > 0) {
        consider(fx, fz, `Hervir agua en la fogata (${pct}%)`, "campfire_boil", null);
      } else if ((this.inventory.fish || 0) > 0) {
        consider(fx, fz, `Asar pescado en la fogata (${pct}%)`, "campfire_cook", null);
      } else if ((this.inventory.meat || 0) > 0) {
        consider(fx, fz, `Asar carne en la fogata (${pct}%)`, "campfire_cook_meat", null);
      } else if ((this.inventory.crab || 0) > 0) {
        consider(fx, fz, `Asar cangrejo en la fogata (${pct}%)`, "campfire_cook_crab", null);
      } else if ((this.inventory.seaWater || 0) > 0) {
        consider(fx, fz, `Evaporar agua de mar → Sal (${pct}%)`, "campfire_salt", null);
      } else {
        const lbl = this.inventory.wood >= 1
          ? `Alimentar fogata (+leña · ${pct}%)`
          : `Fogata encendida (${pct}% · falta Madera)`;
        consider(fx, fz, lbl, "campfire_refuel", null);
      }
    }

    // Refugio manual (6 etapas alrededor de la estructura)
    // Toldo abierto contra el sol (4 etapas sin paredes)
    const [cnX, cnZ] = this.canopyPos;
    if (!this.canopyBuilt) {
      const cnSteps = [
        { need: "wood", qty: 2, label: "Colocar 2 postes delanteros (2 Madera)" },
        { need: "wood", qty: 2, label: "Colocar 2 postes traseros (2 Madera)" },
        { need: "wood", qty: 2, label: "Armar vigas superiores (2 Madera)" },
        { need: "leaf", qty: 4, label: "Cubrir techo alto de palma (4 Hojas)" }
      ];
      const st = cnSteps[this.canopyStage] || cnSteps[0];
      const have = this.inventory[st.need] || 0;
      const lbl = have >= st.qty
        ? `Toldo solar (${this.canopyStage + 1}/4): ${st.label}`
        : `Toldo solar (${this.canopyStage + 1}/4): falta ${st.qty} ${st.need === "wood" ? "Madera" : "Hojas"}`;
      consider(cnX, cnZ + 1.5, lbl, "canopy_step", st);
    }

    // Refugio lean-to por etapas
    const [rx, rz] = this.shelterPos;
    if (!this.flags.shelterBuilt) {
      const sSteps = [
        { ox: -1.35, oz: 0.95, need: "wood", needLabel: "1 Madera", label: "Colocar poste izquierdo (1 Madera)" },
        { ox: 1.35, oz: 0.95, need: "wood", needLabel: "1 Madera", label: "Colocar poste derecho (1 Madera)" },
        { ox: 0, oz: 0.95, need: "wood", needLabel: "1 Madera", label: "Colocar viga superior (1 Madera)" },
        { ox: -1.04, oz: 0.0, need: "leaf", needLabel: "1 Hoja", label: "Cubrir techo izquierdo (1 Hoja)" },
        { ox: 0, oz: 0.0, need: "leaf", needLabel: "1 Hoja", label: "Cubrir techo central (1 Hoja)" },
        { ox: 1.04, oz: 0.0, need: "leaf", needLabel: "1 Hoja", label: "Cubrir techo derecho (1 Hoja)" }
      ];
      const st = sSteps[this.shelterStage] || sSteps[0];
      const has = this.inventory[st.need] >= 1;
      const lbl = has
        ? `Refugio (${this.shelterStage + 1}/6): ${st.label}`
        : `Refugio (${this.shelterStage + 1}/6): falta ${st.needLabel}`;
      consider(rx + st.ox, rz + st.oz, lbl, "shelter_step", st);
    } else {
      consider(rx, rz, "Descansar y guardar partida", "rest", null);
    }

    return best;
  }

  triggerRescueEnding() {
    this.flags.rescueDone = true;
    this.audio.playRadioStatic(2.0);
    this.audio.playRescueFlare();
    this.unlockJournal("rescue_ending", true);
    this.updateConditionsUI();
    this.scheduleSave(true);
    // Bengala ascendente visible sobre el campamento oeste antes de mostrar el modal
    const [rx, rz] = CONFIG.survivorCampPos;
    this.rescueFlare = { x: rx + 1.66, y: getTerrainHeight(rx, rz) + 2.0, z: rz - 1.24, vy: 11.5, life: 9.0, maxLife: 9.0 };
    this.showRadioSubtitle("«…copiamos tu baliza en Canal 16. Vemos tu bengala sobre la costa. Rescate en camino…»", 5.5);
    this.victoryDelayTimer = 4.5;
  }

  consumeSpearUse() {
    this.spearDur = (this.spearDur ?? 14) - 1;
    if (this.spearDur <= 0) {
      this.inventory.spear = Math.max(0, (this.inventory.spear || 1) - 1);
      this.spearDur = this.inventory.spear > 0 ? 14 : 0;
      this.showToast("¡Tu lanza se astilló y se rompió! Fabrica otra.");
      this.updateHotbarUI();
      this.scheduleSave(true);
    }
  }

  thrustSpear() {
    if (this.spearCooldown > 0 || (this.inventory.spear || 0) <= 0) return;
    this.spearCooldown = 0.42;
    this.handActionMode = 1;
    this.handActionTimer = 0.28;
    this.audio.playSpearThrust();

    const fwdX = -Math.sin(this.player.yaw);
    const fwdZ = -Math.cos(this.player.yaw);

    // 0. Defenderse del tiburón de arrecife (3 golpes para ahuyentarlo)
    if (this.shark && this.shark.respawnTimer <= 0 && this.shark.hp > 0) {
      const sdx = this.shark.x - this.player.x;
      const sdz = this.shark.z - this.player.z;
      const sdist = Math.hypot(sdx, sdz);
      if (sdist <= 5.2 && sdist > 0.01 && (sdx * fwdX + sdz * fwdZ) / sdist > 0.55) {
        this.shark.hp--;
        this.damageFlash = 0.2;
        this.audio.playPickup(true);
        if (this.shark.hp <= 0) {
          this.shark.respawnTimer = 90;
          this.inventory.meat = clamp((this.inventory.meat || 0) + 2, 0, 99);
          this.showToast("¡Ahuyentaste al tiburón de arrecife! (+2 Carne cruda)");
        } else {
          this.shark.fleeTimer = 5.5;
          this.showToast(`Golpeaste al tiburón (${this.shark.hp}/3 restantes). ¡Huye un momento!`);
        }
        this.consumeSpearUse();
        return;
      }
    }

    // 1. Intentar pescar un pez al frente (hasta 6.2 m)
    for (const fi of this.fishes) {
      if (fi.caught) continue;
      const dx = fi.x - this.player.x;
      const dz = fi.z - this.player.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= 6.2 && dist > 0.01) {
        const dot = (dx * fwdX + dz * fwdZ) / dist;
        if (dot > 0.65) {
          if (fi.species === 3) {
            this.showToast("El atún es demasiado rápido: usa una caña de pescar.");
            return;
          }
          fi.caught = true;
          this.inventory.fish = (this.inventory.fish || 0) + 1;
          this.audio.playPickup(true);
          this.showToast(`¡Ensartaste ${fi.name || "un pez"} con la lanza!`);
          this.consumeSpearUse();
          this.updateHotbarUI();
          this.scheduleSave();
          return;
        }
      }
    }

    // 2. Cazar / espantar cangrejos (2 golpes con la lanza = comida)
    for (const cr of this.crabs) {
      if (cr.alive === false) continue;
      const dx = cr.x - this.player.x;
      const dz = cr.z - this.player.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= 4.4 && dist > 0.01 && (dx * fwdX + dz * fwdZ) / dist > 0.62) {
        cr.hp = (cr.hp ?? 2) - 1;
        this.audio.playStep();
        if (cr.hp <= 0) {
          cr.alive = false;
          this.inventory.crab = clamp((this.inventory.crab || 0) + 1, 0, 99);
          this.showToast("¡Cazaste un cangrejo! (+1 Cangrejo, ásalo en la fogata)");
          this.scheduleSave();
        } else {
          cr.dir = dx >= 0 ? 1 : -1;
          cr.x = clamp(cr.x + cr.dir * 1.4, -46, 46);
          this.showToast("¡Golpeaste al cangrejo! (1 golpe más)");
        }
        return;
      }
      if (dist <= 5.2) {
        cr.dir = dx >= 0 ? 1 : -1;
        cr.x = clamp(cr.x + cr.dir * 2.2, -280, 280);
      }
    }

    // 3. Cazar jabalíes de la selva (3 golpes = +1 Carne cruda)
    for (const bo of (this.boars || [])) {
      if (!bo.alive) continue;
      const dx = bo.x - this.player.x;
      const dz = bo.z - this.player.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= 4.6 && dist > 0.01 && (dx * fwdX + dz * fwdZ) / dist > 0.6) {
        bo.hp--;
        this.audio.playHurt();
        if (bo.hp <= 0) {
          bo.alive = false;
          this.inventory.meat = clamp((this.inventory.meat || 0) + 1, 0, 99);
          this.showToast("¡Cazaste un jabalí! (+1 Carne cruda, ásala en la fogata)");
          this.scheduleSave();
        } else {
          bo.angle = Math.atan2(dx, dz);
          this.showToast(`¡Golpeaste al jabalí! (${bo.hp} golpes más)`);
        }
        return;
      }
    }

    // 4. Cazar tortugas costeras (2 golpes = +1 Carne cruda)
    for (const tu of (this.turtles || [])) {
      if (!tu.alive) continue;
      const dx = tu.x - this.player.x;
      const dz = tu.z - this.player.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= 4.4 && dist > 0.01 && (dx * fwdX + dz * fwdZ) / dist > 0.6) {
        tu.hp--;
        this.audio.playStep();
        if (tu.hp <= 0) {
          tu.alive = false;
          this.inventory.meat = clamp((this.inventory.meat || 0) + 1, 0, 99);
          this.showToast("¡Cazaste una tortuga! (+1 Carne cruda)");
          this.scheduleSave();
        } else {
          this.showToast("¡Golpeaste a la tortuga! (1 golpe más)");
        }
        return;
      }
    }

    // 5. Cazar iguanas tropicales (2 golpes = +1 Carne cruda)
    for (const ig of (this.iguanas || [])) {
      if (!ig.alive) continue;
      const dx = ig.x - this.player.x;
      const dz = ig.z - this.player.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= 4.4 && dist > 0.01 && (dx * fwdX + dz * fwdZ) / dist > 0.6) {
        ig.hp--;
        this.audio.playStep();
        if (ig.hp <= 0) {
          ig.alive = false;
          this.inventory.meat = clamp((this.inventory.meat || 0) + 1, 0, 99);
          this.showToast("¡Cazaste una iguana! (+1 Carne cruda, ásala en la fogata)");
          this.scheduleSave();
        } else {
          ig.angle = Math.atan2(dx, dz);
          this.showToast("¡Golpeaste a la iguana! (1 golpe más)");
        }
        return;
      }
    }
  }

  interact() {
    if (!this.activeTarget) {
      // E solo interactúa con el mundo (nunca come comida por accidente; usar F para barra rápida)
      if (!this.handHidden && (this.inventory.spear || 0) > 0 && !this.torchLit) {
        this.thrustSpear();
      }
      return;
    }
    const t = this.activeTarget;
    this.handActionMode = 1;
    this.handActionTimer = 0.28;

    if (t.action === "pickup") {
      const p = t.data;
      p.collected = true;
      this.inventory[p.type]++;
      this.audio.playPickup(false);
      if (p.type === "coco") this.unlockJournal("water");
      if (p.type === "wood") this.unlockJournal("fire");
      this.showToast("+" + 1 + " " + ITEM_META[p.type].name);
      this.updateHotbarUI();
      this.scheduleSave();
    } else if (t.action === "knock_coco") {
      const pm = t.data;
      if (pm.cocosLeft > 0) {
        pm.cocosLeft--;
        const angle = Math.atan2(this.player.z - pm.z, this.player.x - pm.x);
        this.pickups.push({
          id: `${pm.id}_drop_${pm.cocosLeft}`,
          type: "coco",
          x: pm.x + Math.cos(angle) * 1.35,
          z: pm.z + Math.sin(angle) * 1.35,
          rot: angle,
          collected: false
        });
        this.audio.playStep();
        this.showToast("¡Cayó un coco al pie de la palma!");
      }
    } else if (t.action === "secret") {
      const sec = t.data;
      sec.found = true;
      this.audio.playPickup(true);
      this.unlockJournal(sec.id);
      if (sec.id === "wreck") {
        this.inventory.wood = clamp((this.inventory.wood || 0) + 2, 0, 99);
        this.inventory.aloe = clamp((this.inventory.aloe || 0) + 1, 0, 99);
        this.unlockJournal("christine_log", true);
        if (this.unlockedJournal.has("christine_battery")) this.unlockJournal("christine_link");
        this.updateHotbarUI();
        this.showToast("Barco hundido: +2 Madera, +1 Aloe y cuaderno de radio (Pistas).");
      } else if (sec.id === "survivors") {
        this.inventory.rope = clamp((this.inventory.rope || 0) + 1, 0, 99);
        this.inventory.bandage = clamp((this.inventory.bandage || 0) + 1, 0, 99);
        this.unlockJournal("christine_battery", true);
        this.unlockJournal("old_wreck_note", true);
        this.unlockJournal("camp_supplies", true);
        if (this.unlockedJournal.has("christine_log")) this.unlockJournal("christine_link");
        this.updateHotbarUI();
        this.showToast("Campamento oeste: +1 Cuerda, +1 Venda, batería y notas (Pistas).");
      } else if (sec.id === "tribe") {
        this.unlockJournal("night_presence", true);
        this.showToast("Tótem antiguo: restos de otro naufragio en tu Diario (Pistas).");
      } else {
        this.showToast("Hallazgo añadido a tu Diario personal.");
      }
      this.scheduleSave(true);
    } else if (t.action === "camp_radio") {
      const rCount = (this.flags.hasTransmitter ? 1 : 0) + (this.flags.hasBattery ? 1 : 0) + (this.flags.hasAntenna ? 1 : 0);
      if (this.flags.rescueDone) {
        this.audio.playRadioStatic(1.4);
        this.showRadioSubtitle("«…copiamos tu baliza en Canal 16. Mantén humo visible en la playa, el rescate va en camino…»", 6.0);
        return;
      }
      if (rCount >= 3) {
        this.triggerRescueEnding();
        return;
      }
      const missing = [];
      if (!this.flags.hasTransmitter) missing.push("transmisor (Este)");
      if (!this.flags.hasBattery) missing.push("batería (arrecife)");
      if (!this.flags.hasAntenna) missing.push("antena (cima norte)");
      const msgs = [
        "«…¿alguien del Christine copia? No hagáis fuego grande de noche…»",
        "«…si te acercas al campamento verás guardia en los árboles. No nos fiamos aún de nadie…»",
        `«…para emitir señal de rescate aún falta: ${missing.join(", ")}…»`
      ];
      this.audio.playRadioStatic(1.65);
      this.showRadioSubtitle(msgs[this.radioMsgIdx % msgs.length], 6.4);
      this.radioMsgIdx++;
      this.unlockJournal("vhf_signal_1", true);
      this.scheduleSave(true);
    } else if (t.action === "tribe_transmitter") {
      this.flags.hasTransmitter = true;
      const rc = (this.flags.hasTransmitter ? 1 : 0) + (this.flags.hasBattery ? 1 : 0) + (this.flags.hasAntenna ? 1 : 0);
      this.audio.playPickup(true);
      this.unlockJournal("tribe_village", true);
      this.updateConditionsUI();
      this.showToast(`¡Transmisor antiguo recuperado! (${rc}/3 piezas — lleva todo a la radio del Oeste)`);
      this.scheduleSave(true);
    } else if (t.action === "rescue_battery") {
      this.flags.hasBattery = true;
      const rc = (this.flags.hasTransmitter ? 1 : 0) + (this.flags.hasBattery ? 1 : 0) + (this.flags.hasAntenna ? 1 : 0);
      this.audio.playPickup(true);
      this.unlockJournal("rescue_battery", true);
      this.updateConditionsUI();
      this.showToast(`¡Batería marina sellada recuperada! (${rc}/3 piezas — lleva todo a la radio del Oeste)`);
      this.scheduleSave(true);
    } else if (t.action === "rescue_antenna") {
      this.flags.hasAntenna = true;
      const rc = (this.flags.hasTransmitter ? 1 : 0) + (this.flags.hasBattery ? 1 : 0) + (this.flags.hasAntenna ? 1 : 0);
      this.audio.playPickup(true);
      this.unlockJournal("rescue_antenna", true);
      this.updateConditionsUI();
      this.showToast(`¡Antena de cobre recuperada! (${rc}/3 piezas — lleva todo a la radio del Oeste)`);
      this.scheduleSave(true);
    } else if (t.action === "smoker_build") {
      if ((this.inventory.wood || 0) < 2 || (this.inventory.rope || 0) < 1) {
        this.showToast("Necesitas 2 Madera y 1 Cuerda para el Ahumador.");
        return;
      }
      this.inventory.wood -= 2;
      this.inventory.rope -= 1;
      this.smokerBuilt = true;
      this.audio.playPickup(true);
      this.updateHotbarUI();
      this.showToast("¡Ahumador listo! Úsalo para conservar carne y pescado.");
      this.scheduleSave(true);
    } else if (t.action === "windbreak_build") {
      if ((this.inventory.wood || 0) < 3 || (this.inventory.rope || 0) < 1) {
        this.showToast("Necesitas 3 Madera y 1 Cuerda para el Paravientos.");
        return;
      }
      this.inventory.wood -= 3;
      this.inventory.rope -= 1;
      this.windbreakBuilt = true;
      this.audio.playPickup(true);
      this.updateHotbarUI();
      this.showToast("¡Paravientos listo! La fogata resiste mucho mejor viento y lluvia.");
      this.scheduleSave(true);
    } else if (t.action === "smoker_fish") {
      if ((this.inventory.fish || 0) < 1 || this.smokerItem) return;
      this.inventory.fish--;
      this.smokerItem = "fish";
      this.smokerTimer = 120;
      this.audio.playPickup(true);
      this.updateHotbarUI();
      this.showToast("Pusiste pescado en el ahumador. Estará listo en 2 min reales.");
      this.scheduleSave(true);
    } else if (t.action === "smoker_meat") {
      if ((this.inventory.meat || 0) < 1 || this.smokerItem) return;
      this.inventory.meat--;
      this.smokerItem = "meat";
      this.smokerTimer = 120;
      this.audio.playPickup(true);
      this.updateHotbarUI();
      this.showToast("Pusiste carne en el ahumador. Estará lista en 2 min reales.");
      this.scheduleSave(true);
    } else if (t.action === "smoker_collect") {
      if (!this.smokerItem || this.smokerTimer > 0) return;
      if (this.smokerItem === "fish") {
        this.inventory.smokedFish = clamp((this.inventory.smokedFish || 0) + 1, 0, 99);
        this.showToast("Recogiste Pez ahumado (no se echa a perder).");
      } else {
        this.inventory.smokedMeat = clamp((this.inventory.smokedMeat || 0) + 1, 0, 99);
        this.showToast("Recogiste Carne ahumada (no se echa a perder).");
      }
      this.smokerItem = "";
      this.smokerTimer = 0;
      this.audio.playPickup(true);
      this.updateHotbarUI();
      this.scheduleSave(true);
    } else if (t.action === "garden_plant") {
      if ((this.inventory.wood || 0) < 2 || (this.inventory.fiber || 0) < 2) {
        this.showToast("Necesitas 2 Madera y 2 Fibra para plantar el huerto.");
        return;
      }
      this.inventory.wood -= 2;
      this.inventory.fiber -= 2;
      this.gardenStage = 1;
      this.gardenWatered = false;
      this.gardenTimer = 0;
      this.audio.playStep();
      this.updateHotbarUI();
      this.showToast("Huerto plantado. Riégalo con Agua cruda o espera lluvia.");
      this.scheduleSave(true);
    } else if (t.action === "garden_water") {
      if ((this.inventory.rawWater || 0) < 1) {
        this.showToast("Recoge Agua cruda en el arroyo para regar.");
        return;
      }
      this.inventory.rawWater--;
      this.gardenWatered = true;
      this.audio.playPickup(true);
      this.showToast("Huerto regado. Crecerá pronto.");
      this.scheduleSave(true);
    } else if (t.action === "garden_harvest") {
      this.inventory.wildBerry = clamp((this.inventory.wildBerry || 0) + 3, 0, 99);
      this.inventory.aloe = clamp((this.inventory.aloe || 0) + 1, 0, 99);
      this.gardenStage = 1;
      this.gardenWatered = false;
      this.gardenTimer = 0;
      this.morale = clamp((this.morale ?? 100) + 6, 0, 100);
      this.audio.playPickup(true);
      this.showToast("Cosechaste +3 Bayas silvestres y +1 Aloe (+Moral).");
      this.scheduleSave(true);
    } else if (t.action === "need_tool") {
      this.showToast(t.data.msg);
    } else if (t.action === "catch_fish") {
      if (!this.handHidden && !this.torchLit && (this.inventory.fishingRod || 0) > 0) {
        this.useFishingRod();
        return;
      }
      const fi = t.data;
      fi.caught = true;
      const bonus = fi.species === 3 ? 2 : (fi.species === 2 ? 1 : 1);
      this.inventory.fish = clamp((this.inventory.fish || 0) + bonus, 0, 99);
      if (fi.species === 3) this.stats.energy = clamp(this.stats.energy + 10, 0, 100);
      this.audio.playPickup(true);
      this.showToast(`¡Atrapaste ${fi.name || "un pez"}! (+${bonus} Pez)`);
      this.updateHotbarUI();
      this.scheduleSave();
    } else if (t.action === "cabin_step") {
      const st = t.data;
      if ((this.inventory[st.need] || 0) < st.qty) {
        this.showToast(`Necesitas ${st.qty} ${st.need === "wood" ? "Madera" : "Hojas"} para esta etapa.`);
        return;
      }
      this.inventory[st.need] -= st.qty;
      this.cabinStage++;
      this.audio.playPickup(this.cabinStage >= 8);
      if (this.cabinStage >= 8) {
        this.cabinBuilt = true;
        this.unlockJournal("shelter");
        this.showToast("¡Cabaña terminada! Adentro puedes armar Ventanas (pared izq.) y Fogón rústico (esquina der.).");
      } else {
        this.showToast(`Cabaña ${this.cabinStage}/8: ${st.label}`);
      }
      this.updateHotbarUI();
      this.scheduleSave(true);
    } else if (t.action === "cabin_door") {
      this.cabinDoorOpen = !this.cabinDoorOpen;
      this.audio.playStep();
      this.showToast(this.cabinDoorOpen ? "Puerta abierta." : "Puerta cerrada.");
    } else if (t.action === "cabin_win_step") {
      const ws = t.data;
      if ((this.inventory[ws.need] || 0) < ws.qty || (ws.extra && (this.inventory[ws.extra] || 0) < ws.extraQty)) {
        this.showToast("Faltan materiales para esta etapa de las ventanas.");
        return;
      }
      this.inventory[ws.need] -= ws.qty;
      if (ws.extra) this.inventory[ws.extra] -= ws.extraQty;
      this.cabinWinStage++;
      this.audio.playPickup(this.cabinWinStage >= 2);
      this.showToast(this.cabinWinStage >= 2 ? "Ventanas y contraventanas completadas (2/2)." : "Ventanas (1/2): marcos de madera colocados.");
      this.updateHotbarUI();
      this.scheduleSave(true);
    } else if (t.action === "cabin_stove_step") {
      const ss = t.data;
      if ((this.inventory[ss.need] || 0) < ss.qty || (ss.extra && (this.inventory[ss.extra] || 0) < ss.extraQty)) {
        this.showToast("Faltan materiales para esta etapa del fogón de la cabaña.");
        return;
      }
      this.inventory[ss.need] -= ss.qty;
      if (ss.extra) this.inventory[ss.extra] -= ss.extraQty;
      this.cabinStoveStage++;
      if (this.cabinStoveStage >= 3) this.cabinStoveFuel = 100;
      this.audio.playPickup(this.cabinStoveStage >= 3);
      this.showToast(this.cabinStoveStage >= 3
        ? "Fogón rústico listo (3/3). Ya puedes cocinar, hervir y secarte dentro."
        : `Fogón cabaña (${this.cabinStoveStage}/3): ${ss.label}`);
      this.updateHotbarUI();
      this.scheduleSave(true);
    } else if (t.action === "cabin_stove_refuel") {
      if ((this.inventory.wood || 0) < 1) {
        this.showToast("Necesitas 1 Madera para alimentar el fogón de la cabaña.");
        return;
      }
      this.inventory.wood--;
      this.cabinStoveFuel = clamp((this.cabinStoveFuel || 0) + 60, 0, 100);
      this.audio.playPickup(false);
      this.showToast(`Fogón de la cabaña alimentado (${Math.round(this.cabinStoveFuel)}%).`);
      this.updateHotbarUI();
      this.scheduleSave(true);
    } else if (t.action === "cabin_sleep") {
      this.stats.energy = 100;
      this.stats.health = clamp(this.stats.health + 22, 0, 100);
      this.morale = clamp((this.morale ?? 100) + 28, 0, 100);
      this.stats.hunger = clamp(this.stats.hunger - 7, 0, 100);
      this.stats.thirst = clamp(this.stats.thirst - 9, 0, 100);
      this.wetness = 0;
      this.warmth = 100;
      this.coldTimer = 0;
      this.coldExposure = 0;
      this.woundTimer = Math.max(0, this.woundTimer - 20);
      this.stomachSickTimer = Math.max(0, this.stomachSickTimer - 20);
      this.advanceMinutes(360);
      this.audio.playPickup(true);
      this.showToast("Dormiste 6 h en la cama (+100 E, +22 Salud, +28 Moral, seco total).");
      this.scheduleSave(true);
    } else if (t.action === "filter_step") {
      const st = t.data;
      const qtyNeed = st.qty || 1;
      if ((this.inventory[st.need] || 0) < qtyNeed) {
        this.showToast("Necesitas " + st.needLabel + " para esta etapa del filtro.");
        return;
      }
      this.inventory[st.need] -= qtyNeed;
      this.waterFilterStage++;
      this.audio.playPickup(this.waterFilterStage >= 4);
      if (this.waterFilterStage >= 4) {
        this.waterFilterBuilt = true;
        this.unlockJournal("filter");
        this.showToast("¡Filtro de agua completado junto al arroyo!");
      } else {
        this.showToast(`Filtro ${this.waterFilterStage}/4: ${st.label}`);
      }
      this.updateHotbarUI();
      this.scheduleSave(true);
    } else if (t.action === "filter_drink") {
      if ((this.waterFilterTimer || 0) > 0) return;
      this.waterFilterTimer = 120;
      this.stats.thirst = clamp(this.stats.thirst + 68, 0, 100);
      this.stats.health = clamp(this.stats.health + 8, 0, 100);
      this.audio.playPickup(true);
      this.unlockJournal("filter");
      if (this.stomachSickTimer > 0) {
        this.stomachSickTimer = Math.max(0, this.stomachSickTimer - 18);
        this.showToast("Agua filtrada segura (+68 Sed, alivia el malestar). Próxima toma en 2 min.");
      } else if (this.coldTimer > 0) {
        this.coldTimer = Math.max(0, this.coldTimer - 22);
        this.showToast("Agua filtrada segura (+68 Sed, ayuda contra el resfriado). Próxima toma en 2 min.");
      } else {
        this.showToast("Agua limpia filtrada (+68 Sed, +8 Salud). Próxima toma en 2 min.");
      }
      this.scheduleSave();
    } else if (t.action === "chop_tree") {
      const pm = t.data;
      pm.chopLeft = (pm.chopLeft ?? 3) - 1;
      this.chopCooldown = 0.7;
      this.inventory.wood = clamp((this.inventory.wood || 0) + 2, 0, 99);
      this.inventory.leaf = clamp((this.inventory.leaf || 0) + 1, 0, 99);
      const gotFiber = Math.random() < 0.35;
      if (gotFiber) this.inventory.fiber = clamp((this.inventory.fiber || 0) + 1, 0, 99);
      this.stats.energy = clamp(this.stats.energy - 5, 0, 100);
      this.audio.playStep();
      this.axeDur = (this.axeDur ?? 18) - 1;
      let axeNote = "";
      if (this.axeDur <= 0) {
        this.inventory.axe = Math.max(0, (this.inventory.axe || 1) - 1);
        this.axeDur = this.inventory.axe > 0 ? 18 : 0;
        axeNote = " ¡Tu hacha se rompió!";
      }
      const bonus = gotFiber ? ", +1 Fibra" : "";
      if (Math.random() < 0.12 && this.woundTimer <= 0) {
        this.woundTimer = 40;
        this.damageFlash = 0.55;
        this.unlockJournal("medicine", true);
        this.showToast(`+2 Madera, +1 Hoja${bonus}. «Maldición… me corté». Usa una Venda (Inv. I).${axeNote}`);
      } else {
        this.showToast(`Talaste: +2 Madera, +1 Hoja${bonus}.${axeNote}`);
      }
      this.updateHotbarUI();
      this.scheduleSave();
    } else if (t.action === "drink") {
      this.stats.thirst = clamp(this.stats.thirst + CONFIG.streamRestore.thirst, 0, 100);
      this.inventory.rawWater = clamp((this.inventory.rawWater || 0) + 1, 0, 5);
      this.audio.playPickup(true);
      this.handActionMode = 1;
      this.handActionTimer = 0.28;
      this.unlockJournal("water");
      if (Math.random() < 0.35 && this.stomachSickTimer <= 0) {
        this.stomachSickTimer = 26;
        this.damageFlash = 0.45;
        this.showToast("Agua sin filtrar: sientes malestar estomacal. Construye un filtro.");
      } else {
        this.showToast("Bebiste agua del arroyo (+Sed). Mejor filtrarla antes.");
      }
      this.scheduleSave();
    } else if (t.action === "campfire_step") {
      const st = t.data;
      if (st.need && this.inventory[st.need] < 1) {
        this.showToast("Necesitas " + st.needLabel + " para este paso.");
        return;
      }
      if (st.need) this.inventory[st.need]--;
      this.campfireStage++;
      this.audio.playPickup(this.campfireStage === 4);
      if (this.campfireStage >= 4) {
        this.flags.campfireLit = true;
        this.campfireFuel = 100;
        this.unlockJournal("fire");
        this.showToast("¡Fogata encendida por fricción!");
      } else {
        this.showToast(`Fogata ${this.campfireStage}/4: ${st.label}`);
      }
      this.updateHotbarUI();
      this.scheduleSave(true);
    } else if (t.action === "campfire_boil") {
      if ((this.inventory.rawWater || 0) < 1) return;
      this.inventory.rawWater--;
      this.inventory.boiledWater = clamp((this.inventory.boiledWater || 0) + 1, 0, 99);
      this.audio.playCrackle();
      this.showToast("¡Agua hervida segura lista en tu Inventario (I)!");
      this.updateHotbarUI();
      this.scheduleSave(true);
    } else if (t.action === "canopy_step") {
      const st = t.data;
      if ((this.inventory[st.need] || 0) < st.qty) {
        this.showToast(`Necesitas ${st.qty} ${st.need === "wood" ? "Madera" : "Hojas"} para el toldo.`);
        return;
      }
      this.inventory[st.need] -= st.qty;
      this.canopyStage++;
      this.audio.playPickup(this.canopyStage >= 4);
      if (this.canopyStage >= 4) {
        this.canopyBuilt = true;
        this.showToast("¡Toldo abierto completado! Te cubre del sol extremo y lluvia ligera.");
      } else {
        this.showToast(`Toldo ${this.canopyStage}/4: ${st.label}`);
      }
      this.updateHotbarUI();
      this.scheduleSave(true);
    } else if (t.action === "campfire_cook") {
      if ((this.inventory.fish || 0) < 1) return;
      this.inventory.fish--;
      this.inventory.cookedFish = (this.inventory.cookedFish || 0) + 1;
      this.audio.playCrackle();
      this.showToast("¡Pez asado listo en tu Inventario (I)!");
      this.updateHotbarUI();
      this.scheduleSave(true);
    } else if (t.action === "campfire_cook_crab") {
      if ((this.inventory.crab || 0) < 1) return;
      this.inventory.crab--;
      this.inventory.cookedCrab = (this.inventory.cookedCrab || 0) + 1;
      this.audio.playCrackle();
      this.showToast("¡Cangrejo asado listo en tu Inventario (I)!");
      this.updateHotbarUI();
      this.scheduleSave(true);
    } else if (t.action === "campfire_salt") {
      if ((this.inventory.seaWater || 0) < 1) return;
      this.inventory.seaWater--;
      this.inventory.seaSalt = clamp((this.inventory.seaSalt || 0) + 1, 0, 99);
      this.audio.playCrackle();
      this.unlockJournal("manual_sal");
      this.showToast("Evaporaste agua de mar: +1 Sal marina (útil para salar pescado).");
      this.updateHotbarUI();
      this.scheduleSave(true);
    } else if (t.action === "collect_seawater") {
      if ((this.inventory.seaWater || 0) >= 5) return;
      this.inventory.seaWater = clamp((this.inventory.seaWater || 0) + 1, 0, 5);
      this.audio.playShoreWave();
      this.unlockJournal("manual_sal");
      this.showToast("+1 Agua de mar. Evapórala al fuego para obtener Sal marina.");
      this.scheduleSave();
    } else if (t.action === "still_step") {
      const st = t.data;
      if ((this.inventory[st.need] || 0) < st.qty || (this.inventory[st.extra] || 0) < st.extraQty) {
        this.showToast("Faltan materiales para esta etapa del destilador solar.");
        return;
      }
      this.inventory[st.need] -= st.qty;
      this.inventory[st.extra] -= st.extraQty;
      this.solarStillStage++;
      this.audio.playPickup(this.solarStillStage >= 3);
      if (this.solarStillStage >= 3) {
        this.solarStillTimer = 120;
        this.unlockJournal("manual_destilador");
        this.showToast("Destilador solar listo (3/3). Condensará agua pura en 2 min de sol.");
      } else {
        this.showToast(`Destilador (${this.solarStillStage}/3): ${st.label}`);
      }
      this.updateHotbarUI();
      this.scheduleSave(true);
    } else if (t.action === "still_drink") {
      if (this.solarStillTimer > 0) return;
      this.solarStillTimer = 120;
      this.stats.thirst = clamp(this.stats.thirst + 50, 0, 100);
      this.stats.health = clamp(this.stats.health + 6, 0, 100);
      this.audio.playPickup(true);
      this.showToast("Bebiste agua destilada pura (+50 Sed, +6 Salud). Siguiente carga en 2 min de sol.");
      this.scheduleSave();
    } else if (t.action === "campfire_cook_meat") {
      if ((this.inventory.meat || 0) < 1) return;
      this.inventory.meat--;
      this.inventory.cookedMeat = (this.inventory.cookedMeat || 0) + 1;
      this.audio.playCrackle();
      this.showToast("¡Carne asada lista en tu Inventario (I)!");
      this.updateHotbarUI();
      this.scheduleSave(true);
    } else if (t.action === "campfire_refuel") {
      if (this.inventory.wood < 1) {
        this.showToast("Necesitas 1 Madera seca para alimentar la fogata.");
        return;
      }
      this.inventory.wood--;
      this.campfireFuel = clamp(this.campfireFuel + CONFIG.fireWoodRefill, 0, 100);
      this.audio.playPickup(false);
      this.showToast(`Fogata alimentada (${Math.round(this.campfireFuel)}%).`);
      this.updateHotbarUI();
      this.scheduleSave(true);
    } else if (t.action === "shelter_step") {
      const st = t.data;
      if (this.inventory[st.need] < 1) {
        this.showToast("Necesitas " + st.needLabel + " para este paso.");
        return;
      }
      this.inventory[st.need]--;
      this.shelterStage++;
      this.audio.playPickup(this.shelterStage === 6);
      if (this.shelterStage >= 6) {
        this.flags.shelterBuilt = true;
        this.unlockJournal("shelter");
        this.showToast("Refugio completado. Ya puedes descansar y guardar.");
      } else {
        this.showToast(`Refugio ${this.shelterStage}/6: ${st.label}`);
      }
      this.updateHotbarUI();
      this.scheduleSave(true);
    } else if (t.action === "rest") {
      this.stats.energy = clamp(this.stats.energy + 45, 0, 100);
      this.morale = clamp((this.morale ?? 100) + 5, 0, 100);
      this.stats.hunger = clamp(this.stats.hunger - 6, 0, 100);
      this.stats.thirst = clamp(this.stats.thirst - 8, 0, 100);
      this.wetness = Math.max(0, this.wetness - 30);
      this.warmth = clamp(this.warmth + 25, 0, 100);
      this.coldTimer = Math.max(0, this.coldTimer - 20);
      this.advanceMinutes(240);
      this.audio.playPickup(true);
      this.showToast("Descansaste 4 h en el refugio básico (+45 E, +5 Moral). Partida guardada.");
      this.scheduleSave(true);
    }
  }

  advanceMinutes(delta) {
    this.minutes += delta;
    while (this.minutes >= 1440) {
      this.minutes -= 1440;
      this.day++;
      this.respawnDailyResources();
      if (this.state === STATES.PLAYING) {
        this.showToast(`Amanece el Día ${this.day} en la isla.`);
      }
    }
  }

  placeCairnHere() {
    if (this.state !== STATES.PLAYING) return;
    if (this.underwater || this.inWater) {
      this.showToast("Coloca la baliza en tierra firme.");
      return;
    }
    if ((this.inventory.stone || 0) < 2) {
      this.showToast("Necesitas 2 Piedras para colocar una baliza de ruta (N).");
      return;
    }
    if ((this.cairns || []).length >= 12) {
      this.showToast("Ya tienes el máximo de 12 balizas colocadas.");
      return;
    }
    this.inventory.stone -= 2;
    this.cairns.push({ x: this.player.x, z: this.player.z });
    this.audio.playStep();
    this.showToast(`Baliza colocada (${this.cairns.length}/12). Visible en el Mapa.`);
    this.scheduleSave(true);
  }

  respawnDailyResources() {
    // Deterioro diario de carne/pescado/cangrejo crudos (el ahumador los conserva)
    const spoiledItems = [];
    for (const [k, label] of [["meat", "Carne cruda"], ["fish", "Pez"], ["crab", "Cangrejo"]]) {
      if ((this.inventory[k] || 0) > 0) {
        this.inventory[k]--;
        spoiledItems.push(`-1 ${label}`);
      }
    }
    if (spoiledItems.length > 0 && this.state === STATES.PLAYING) {
      this.showToast(`Se echó a perder: ${spoiledItems.join(", ")}. Ásalo o usa el Ahumador.`);
    }
    let leaves = 0, fibers = 0, aloes = 0, cocos = 0, wildB = 0, toxicB = 0;
    for (const p of this.pickups) {
      if (!p.collected) continue;
      if (Math.hypot(p.x - this.player.x, p.z - this.player.z) < 14) continue;
      if (p.type === "leaf" && leaves < 3) { p.collected = false; leaves++; }
      else if (p.type === "fiber" && fibers < 2) { p.collected = false; fibers++; }
      else if (p.type === "aloe" && aloes < 2) { p.collected = false; aloes++; }
      else if (p.type === "coco" && cocos < 2) { p.collected = false; cocos++; }
      else if (p.type === "wildBerry" && wildB < 2) { p.collected = false; wildB++; }
      else if (p.type === "toxicBerry" && toxicB < 2) { p.collected = false; toxicB++; }
    }
    let palmsRegrown = 0;
    for (const pm of this.palmTrees) {
      if (pm.cocosLeft < (pm.initCocos || 2) && palmsRegrown < 3) {
        pm.cocosLeft++;
        palmsRegrown++;
      }
    }
    let crabsRegrown = 0;
    for (const cr of this.crabs) {
      if (cr.alive === false && crabsRegrown < 2) { cr.alive = true; cr.hp = 2; crabsRegrown++; }
    }
    let boarsRegrown = 0;
    for (const bo of (this.boars || [])) {
      if (!bo.alive && boarsRegrown < 1 && Math.hypot(bo.baseX - this.player.x, bo.baseZ - this.player.z) > 28) {
        bo.alive = true; bo.hp = 3; bo.x = bo.baseX; bo.z = bo.baseZ; boarsRegrown++;
      }
    }
    let turtlesRegrown = 0;
    for (const tu of (this.turtles || [])) {
      if (!tu.alive && turtlesRegrown < 1 && Math.hypot(tu.baseX - this.player.x, 3.2 - this.player.z) > 28) {
        tu.alive = true; tu.hp = 2; tu.x = tu.baseX; turtlesRegrown++;
      }
    }
    let iguanasRegrown = 0;
    for (const ig of (this.iguanas || [])) {
      if (!ig.alive && iguanasRegrown < 2 && Math.hypot(ig.baseX - this.player.x, ig.baseZ - this.player.z) > 28) {
        ig.alive = true; ig.hp = 2; ig.x = ig.baseX; ig.z = ig.baseZ; iguanasRegrown++;
      }
    }
  }

  // ============================================================================
  // 11. SIMULACIÓN (FIXED TIMESTEP)
  // ============================================================================
  step(dt) {
    // Congelar completamente la simulación cuando el juego está en Pausa
    if (this.state === STATES.PAUSED) {
      this.audio.setFireProximity(0);
      this.audio.setTribeTension(0);
      return;
    }
    this.simTime += dt;

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.dom.toast.classList.add("hidden");
      }
    }
    if (this.radioSubTimer > 0) {
      this.radioSubTimer -= dt;
      if (this.radioSubTimer <= 0 && this.dom.radioSubtitle) {
        this.dom.radioSubtitle.classList.add("hidden");
      }
    }
    if (this.rescueFlare) {
      this.rescueFlare.life -= dt;
      this.rescueFlare.y += this.rescueFlare.vy * dt;
      this.rescueFlare.vy = Math.max(0.8, this.rescueFlare.vy - 1.3 * dt);
      if (this.rescueFlare.life <= 0) this.rescueFlare = null;
    }
    if (this.victoryDelayTimer > 0 && this.state === STATES.PLAYING) {
      this.victoryDelayTimer -= dt;
      if (this.victoryDelayTimer <= 0) {
        this.victoryDelayTimer = 0;
        if (document.pointerLockElement === this.canvas) document.exitPointerLock();
        this.keys.clear();
        if (this.dom.victorySummary) {
          this.dom.victorySummary.textContent = `${this.playerName || "Náufrago"} sobrevivió ${this.day} día(s) y reactivó la radio VHF con las 3 piezas del rescate. El guardacostas respondió en el Canal 16 y se lanzó la bengala de posición.`;
        }
        if (this.dom.victoryOverlay) this.dom.victoryOverlay.classList.remove("hidden");
        this.state = STATES.PAUSED;
        this.updateClickHint();
      }
    }
    if (this.state === STATES.PLAYING) {
      if (this.waterFilterTimer > 0) this.waterFilterTimer = Math.max(0, this.waterFilterTimer - dt);
      if (this.solarStillStage >= 3 && this.solarStillTimer > 0 && this.nightFactor < 0.55 && this.weather !== "Tormenta") {
        this.solarStillTimer = Math.max(0, this.solarStillTimer - dt);
        if (this.solarStillTimer <= 0) {
          this.audio.playPickup(true);
          this.showToast("Tu destilador solar en la playa ya condensó agua pura.");
        }
      }
      if (this.smokerItem && this.smokerTimer > 0) {
        this.smokerTimer = Math.max(0, this.smokerTimer - dt);
        if (this.smokerTimer <= 0) {
          this.audio.playPickup(true);
          this.showToast(`¡Tu ${this.smokerItem === "fish" ? "Pez ahumado" : "Carne ahumada"} está lista en el ahumador!`);
        }
      }
    }
    if (this.handActionTimer > 0) {
      this.handActionTimer = Math.max(0, this.handActionTimer - dt);
      if (this.handActionTimer === 0) this.handActionMode = 0;
    }
    if (this.spearCooldown > 0) this.spearCooldown = Math.max(0, this.spearCooldown - dt);
    if (this.chopCooldown > 0) this.chopCooldown = Math.max(0, this.chopCooldown - dt);
    if (this.fishingAnim > 0) this.fishingAnim = Math.max(0, this.fishingAnim - dt);
    if (this.state === STATES.PLAYING && this.fishingState !== "idle") {
      if (this.handHidden || this.torchLit || (this.inventory.fishingRod || 0) <= 0 || (!this.inWater && this.player.z < -2.0)) {
        this.fishingState = "idle";
        this.fishingTimer = 0;
        this.fishingBiteTimer = 0;
      } else if (this.fishingState === "waiting") {
        this.fishingTimer -= dt;
        if (this.fishingTimer <= 0) {
          this.fishingState = "bite";
          this.fishingBiteTimer = 4.2;
          this.fishingAnim = 0.35;
          this.audio.playShoreWave();
          this.showToast("¡PICA! Haz clic izquierdo para tirar.");
        }
      } else if (this.fishingState === "bite") {
        this.fishingBiteTimer -= dt;
        if (this.fishingBiteTimer <= 0) {
          this.fishingState = "idle";
          this.showToast("El pez se soltó… vuelve a lanzar.");
        }
      }
    }

    // Temperatura corporal, humedad y afecciones (solo corren jugando, nunca en Pausa/menús)
    if (this.state === STATES.PLAYING) {
      const [cabX2, cabZ2] = this.cabinPos;
      const inCabin = this.cabinBuilt && Math.abs(this.player.x - cabX2) < 2.85 && Math.abs(this.player.z - cabZ2) < 2.55;
      const inShelter = this.flags.shelterBuilt && Math.hypot(this.player.x - this.shelterPos[0], this.player.z - this.shelterPos[1]) < 1.9;
      const inCanopy = this.canopyBuilt && Math.abs(this.player.x - this.canopyPos[0]) < 1.95 && Math.abs(this.player.z - this.canopyPos[1]) < 1.85;
      const shelteredNow = inCabin || inShelter || inCanopy;
      this.shelteredNow = shelteredNow;
      const stoveLit = this.cabinBuilt && this.cabinStoveStage >= 3 && (this.cabinStoveFuel || 0) > 0;
      if (stoveLit) {
        this.cabinStoveFuel = Math.max(0, this.cabinStoveFuel - 0.22 * dt);
        if (this.cabinStoveFuel <= 0) {
          this.showToast("El fogón de la cabaña se apagó. Aliméntalo con 1 Madera.");
        }
      }
      const nearFire = (inCabin && stoveLit) || (this.flags.campfireLit && Math.hypot(this.player.x - this.campfirePos[0], this.player.z - this.campfirePos[1]) < 6.5);

      if (this.torchLit) {
        if (this.underwater || ((this.weather === "Tormenta" || this.weather === "Lluvia") && !shelteredNow)) {
          this.torchLit = false;
          this.showToast(this.underwater ? "El agua apagó la antorcha." : (this.weather === "Tormenta" ? "La tormenta apagó la antorcha." : "La lluvia apagó la antorcha."));
        } else {
          this.torchFuel = Math.max(0, (this.torchFuel ?? 100) - (CONFIG.torchBurnRate || 0.42) * dt);
          if (this.torchFuel <= 20 && this.torchFuel > 0 && !this.torchLowWarned) {
            this.torchLowWarned = true;
            this.showToast("La llama de la antorcha flaquea…");
          }
          if (this.torchFuel <= 0) {
            this.torchLit = false;
            this.torchLowWarned = false;
            this.inventory.torch = Math.max(0, (this.inventory.torch || 1) - 1);
            this.torchFuel = this.inventory.torch > 0 ? 100 : 0;
            this.updateHotbarUI();
            this.scheduleSave(true);
            this.showToast("La antorcha se consumió. Haz otra en la fogata o el fogón.");
          }
        }
      }

      if (this.inWater) {
        this.wetness = clamp(this.wetness + 26 * dt, 0, 100);
      } else if ((this.weather === "Tormenta" || this.weather === "Lluvia") && !shelteredNow) {
        this.wetness = clamp(this.wetness + (this.weather === "Tormenta" ? 9.5 : 5.2) * dt, 0, 100);
      } else {
        const dryRate = nearFire ? 14.0 : (shelteredNow ? 8.0 : (this.torchLit ? 6.0 : (this.weather === "Soleado" ? 3.5 : 1.5)));
        this.wetness = clamp(this.wetness - dryRate * dt, 0, 100);
      }
      if (this.dom.wetnessRow) {
        if (this.wetness > 15) {
          this.dom.wetnessRow.classList.remove("hidden");
          this.dom.barWetness.style.transform = `scaleX(${(this.wetness / 100).toFixed(3)})`;
          this.dom.valWetness.textContent = String(Math.round(this.wetness));
        } else {
          this.dom.wetnessRow.classList.add("hidden");
        }
      }

      if (this.stomachSickTimer > 0) {
        this.stomachSickTimer = Math.max(0, this.stomachSickTimer - dt);
        this.stats.thirst = clamp(this.stats.thirst - 0.9 * dt, 0, 100);
        this.stats.health = clamp(this.stats.health - 0.55 * dt, 0, 100);
      }
      if (this.woundTimer > 0) {
        this.woundTimer = Math.max(0, this.woundTimer - dt);
        this.stats.health = clamp(this.stats.health - 0.45 * dt, 0, 100);
      }
      if (this.wetness > 58 && this.warmth < 38) {
        this.coldExposure += dt;
        if (this.coldExposure >= 10 && this.coldTimer <= 0) {
          this.coldTimer = 45;
          this.coldExposure = 0;
          this.showToast("«Estoy helado…». Resfriado: sécate junto al fuego o bajo techo.");
        }
      } else {
        this.coldExposure = Math.max(0, this.coldExposure - dt * 1.5);
      }
      if (this.coldTimer > 0) {
        const recoveryMult = (this.warmth > 75 && this.wetness < 20) ? 4.0 : 1.0;
        this.coldTimer = Math.max(0, this.coldTimer - dt * recoveryMult);
        this.stats.health = clamp(this.stats.health - 0.35 * dt, 0, 100);
        this.stats.energy = clamp(this.stats.energy - 0.35 * dt, 0, 100);
      }
      this.updateConditionsUI();

      const isColdCond = this.nightFactor > 0.45 || this.weather === "Lluvia" || this.weather === "Tormenta" || this.inWater || this.wetness > 50;
      if (nearFire || this.torchLit) {
        this.warmth = clamp(this.warmth + 11.0 * dt, 0, 100);
      } else if (inCabin) {
        this.warmth = clamp(this.warmth + 2.5 * dt, 0, 100);
      } else if (isColdCond) {
        const wetMult = 1 + (this.wetness / 100) * 0.9;
        const rate = (this.weather === "Tormenta" ? 2.4 : (this.inWater ? 1.8 : 1.15)) * wetMult;
        this.warmth = clamp(this.warmth - rate * dt, 0, 100);
      } else {
        this.warmth = clamp(this.warmth + 4.5 * dt, 0, 100);
      }
      if (this.warmth < 55 && this.dom.warmthRow) {
        this.dom.warmthRow.classList.remove("hidden");
        this.dom.barWarmth.style.transform = `scaleX(${(this.warmth / 100).toFixed(3)})`;
        this.dom.valWarmth.textContent = String(Math.round(this.warmth));
        if (this.warmth <= 0) {
          this.stats.health = clamp(this.stats.health - 1.6 * dt, 0, 100);
        }
      } else if (this.dom.warmthRow) {
        this.dom.warmthRow.classList.add("hidden");
      }
      if (this.dom.coldVignette) {
        const coldAlpha = this.coldTimer > 0
          ? 0.32 + Math.abs(Math.sin(this.simTime * 2.4)) * 0.14
          : (this.warmth < 35 ? (1 - this.warmth / 35) * 0.45 : 0);
        this.dom.coldVignette.style.opacity = clamp(coldAlpha, 0, 0.55).toFixed(2);
      }
    }

    // Sonido ambiental vivo: gaviotas de día y grillos de noche
    if (this.state === STATES.PLAYING && !this.underwater) {
      if (this.nightFactor < 0.6 && this.weather !== "Tormenta") {
        this.gullTimer -= dt;
        if (this.gullTimer <= 0) {
          this.gullTimer = 6.5 + Math.random() * 5.5;
          this.audio.playSeagull();
        }
      } else if (this.nightFactor >= 0.55) {
        this.cricketTimer -= dt;
        if (this.cricketTimer <= 0) {
          this.cricketTimer = 1.6 + Math.random() * 2.0;
          this.audio.playCricket();
        }
        this.drumTimer -= dt;
        if (this.drumTimer <= 0) {
          const tdx = CONFIG.tribeTotemPos[0] - this.player.x;
          const tdz = CONFIG.tribeTotemPos[1] - this.player.z;
          const tDist = Math.hypot(tdx, tdz);
          const hasTx = this.flags.hasTransmitter && !this.flags.rescueDone;
          const nearEast = (tDist < 120 ? 1.25 : 0.6) * (hasTx ? 1.25 : 1.0);
          const tPan = (tdx * Math.cos(this.player.yaw) - tdz * Math.sin(this.player.yaw)) / (tDist || 1);
          const baseCd = tDist < 95 ? (9 + Math.random() * 7) : (18 + Math.random() * 14);
          this.drumTimer = hasTx ? baseCd * 0.68 : baseCd;
          this.audio.playDistantDrum(nearEast, tPan);
        }
      }

      // Tensión nocturna sutil: pisadas/ramas raras y silueta que desaparece al acercarse o apartar la mirada
      const distFire = Math.hypot(this.player.x - this.campfirePos[0], this.player.z - this.campfirePos[1]);
      const spookyOk = (this.nightFactor >= 0.62 || this.weather === "Niebla densa");
      const inland = this.player.z < -16 || Math.abs(this.player.x) > 45;
      const inDark = !this.flags.campfireLit || distFire > 8.5;

      if (spookyOk && inDark) {
        this.stalkAudioTimer -= dt;
        if (this.stalkAudioTimer <= 0) {
          // Más tensión nocturna si ya recogiste el transmisor del Este
          this.stalkAudioTimer = this.flags.hasTransmitter ? (55 + Math.random() * 55) : (85 + Math.random() * 80);
          const pan = (Math.random() > 0.5 ? 1 : -1) * (0.42 + Math.random() * 0.45);
          if (Math.random() < 0.62) this.audio.playStalkingFootsteps(pan);
          else this.audio.playTwigSnap(pan);
        }
      }

      if (spookyOk && inland && this.stalkers.length === 0) {
        this.stalkerTimer -= dt * ((this.morale ?? 100) < 30 ? 1.45 : 1.0);
        if (this.stalkerTimer <= 0) {
          this.stalkerTimer = 95 + Math.random() * 75;
          const angleOff = (Math.random() - 0.5) * 0.85;
          const syaw = this.player.yaw + angleOff;
          const dist = 24 + Math.random() * 12;
          const sx = clamp(this.player.x - Math.sin(syaw) * dist, CONFIG.bounds.minX + 10, CONFIG.bounds.maxX - 10);
          const sz = clamp(this.player.z - Math.cos(syaw) * dist, CONFIG.bounds.minZ + 10, 0);
          if (getTerrainHeight(sx, sz) > 0.45) {
            this.stalkers.push({ active: true, x: sx, z: sz, alpha: 0.8, seen: false, seenTime: 0, life: 24, scale: 1.02 + Math.random() * 0.14, dayOk: false });
          }
        }
      }

      for (let i = this.stalkers.length - 1; i >= 0; i--) {
        const st = this.stalkers[i];
        st.life -= dt;
        const sdx = st.x - this.player.x;
        const sdz = st.z - this.player.z;
        const sDist = Math.hypot(sdx, sdz) || 1;
        const dot = (sdx * (-Math.sin(this.player.yaw)) + sdz * (-Math.cos(this.player.yaw))) / sDist;
        if (dot > 0.72) {
          st.seen = true;
          st.seenTime += dt;
        }
        // Desaparece al instante si la viste y apartas la mirada
        if (st.seenTime > 0.22 && dot < 0.34) {
          this.stalkers.splice(i, 1);
          this.unlockJournal("night_presence", true);
        } else if (sDist < 9.5 || st.life <= 0 || (this.nightFactor < 0.4 && this.weather !== "Niebla densa" && !st.dayOk)) {
          if (st.seen) this.unlockJournal("night_presence", true);
          this.stalkers.splice(i, 1);
        } else {
          // Desvanecimiento progresivo cuando intentas acercarte
          const approachFade = clamp((sDist - 9.5) / 11.5, 0, 1);
          const lifeFade = clamp(st.life / 3.0, 0, 1);
          st.alpha = 0.8 * approachFade * lifeFade;
        }
      }

      // Aviso sutil al cruzar el perímetro de estacas del asentamiento del Este
      if (!this.tribeWarned) {
        const dtTribe = Math.hypot(this.player.x - CONFIG.tribeTotemPos[0], this.player.z - CONFIG.tribeTotemPos[1]);
        if (dtTribe < 28) {
          this.tribeWarned = true;
          this.audio.playDistantDrum(1.35, 0);
          this.audio.playTwigSnap(0.6);
          this.unlockJournal("tribe_village", true);
          this.showToast("Entras en territorio ajeno… hay estacas viejas y humo entre los árboles.");
        }
      }

      // Los 6 sobrevivientes del M/V Christine permanecen como siluetas en el campamento oeste (render permanente)

      // Antorcha lejana moviéndose entre los árboles de noche cerca del sector este (más activa tras robar el transmisor)
      if (this.nightFactor >= 0.65 && !this.distantTorch.active) {
        this.distantTorchTimer -= dt;
        if (this.distantTorchTimer <= 0) {
          this.distantTorchTimer = this.flags.hasTransmitter ? (32 + Math.random() * 38) : (60 + Math.random() * 65);
          const nearEast = this.player.x > 25 && this.player.z < -25;
          if (nearEast || this.flags.hasTransmitter || Math.random() < 0.4) {
            const ang = Math.random() * Math.PI * 2;
            const d = 38 + Math.random() * 18;
            const tx = clamp(this.player.x + Math.cos(ang) * d, CONFIG.bounds.minX + 16, CONFIG.bounds.maxX - 16);
            const tz = clamp(this.player.z + Math.sin(ang) * d, CONFIG.bounds.minZ + 16, -24);
            if (getTerrainHeight(tx, tz) > 0.6) {
              this.distantTorch = { active: true, x: tx, z: tz, vx: (Math.random() - 0.5) * 1.4, vz: (Math.random() - 0.5) * 1.4, life: 16, maxLife: 16 };
            }
          }
        }
      }
      if (this.distantTorch.active) {
        this.distantTorch.life -= dt;
        this.distantTorch.x = clamp(this.distantTorch.x + this.distantTorch.vx * dt, CONFIG.bounds.minX + 12, CONFIG.bounds.maxX - 12);
        this.distantTorch.z = clamp(this.distantTorch.z + this.distantTorch.vz * dt, CONFIG.bounds.minZ + 12, -16);
        const dtDist = Math.hypot(this.distantTorch.x - this.player.x, this.distantTorch.z - this.player.z);
        if (this.distantTorch.life <= 0 || dtDist < 16 || this.nightFactor < 0.5) {
          this.distantTorch.active = false;
        }
      }
    }

    // Nubes lentas siempre vivas
    for (const c of this.clouds) {
      c.x += c.speed * dt;
      if (c.x > 64) c.x = -64;
    }

    // Fauna e IA extraídas a js/fauna.js (tiburón, cangrejos, jabalíes, tortugas, iguanas, monos, serpientes, peces)
    updateFaunaAI(this, dt);

    // Animación suave de la puerta abatible de la cabaña
    const targetDoor = this.cabinDoorOpen ? -1.42 : 0;
    this.cabinDoorAngle = lerp(this.cabinDoorAngle, targetDoor, clamp(dt * 7, 0, 1));

    // Humo real saliendo de la chimenea de la cabaña
    if (this.cabinBuilt && this.cabinStoveStage >= 3 && (this.cabinStoveFuel || 0) > 0) {
      this.chimneySmokeTimer += dt;
      if (this.chimneySmokeTimer >= 0.24) {
        this.chimneySmokeTimer = 0;
        for (const p of this.particles) {
          if (p.active) continue;
          const [cabX, cabZ] = this.cabinPos;
          const cabY = getTerrainHeight(cabX, cabZ);
          p.active = true;
          p.kind = 0;
          p.x = cabX + 1.85 + (Math.random() - 0.5) * 0.25;
          p.y = cabY + 4.0;
          p.z = cabZ - 1.65 + (Math.random() - 0.5) * 0.25;
          p.vx = 0.25 + (Math.random() - 0.5) * 0.15;
          p.vy = 0.95 + Math.random() * 0.35;
          p.vz = (Math.random() - 0.5) * 0.15;
          p.life = 0;
          p.maxLife = 2.6 + Math.random() * 0.8;
          p.scale = 0.32 + Math.random() * 0.18;
          break;
        }
      }
    }

    // Partículas de fogata (pool fijo)
    if (this.flags.campfireLit) {
      this.smokeSpawnTimer += dt;
      if (this.smokeSpawnTimer >= 0.085) {
        this.smokeSpawnTimer = 0;
        this.spawnParticle(Math.random() < 0.55 ? 1 : 0);
      }
      this.crackleTimer += dt;
      if (this.crackleTimer >= 0.55 + Math.random() * 0.7) {
        this.crackleTimer = 0;
        const distFire = Math.hypot(this.player.x - this.campfirePos[0], this.player.z - this.campfirePos[1]);
        if (distFire < 10) this.audio.playCrackle();
      }
    }

    for (const p of this.particles) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
    }

    if (this.state !== STATES.PLAYING) {
      this.audio.setFireProximity(0);
      this.audio.setTribeTension(0);
      return;
    }

    // Animación cinemática de despertar en la arena (levantarse y frotarse los ojos)
    if (this.wakeAnimTimer > 0) {
      this.wakeAnimTimer = Math.max(0, this.wakeAnimTimer - dt);
      const p = 1 - this.wakeAnimTimer / this.wakeAnimDuration; // 0 -> 1
      // Permitir saltarla rápido con Espacio o E si ya se frotó los ojos
      if (p > 0.2 && (this.keys.has("Space") || this.keys.has("KeyE"))) {
        this.wakeAnimTimer = 0;
        this.currentEyeHeight = CONFIG.eyeHeight;
        this.player.pitch = -0.05;
        this.player.yaw = 0;
      } else {
        // 0.0..0.55 tumbado mirando cielo y frotando ojos; 0.55..1.0 levantándose
        const riseT = clamp((p - 0.52) / 0.48, 0, 1);
        const easeRise = riseT * riseT * (3 - 2 * riseT);
        this.currentEyeHeight = lerp(0.28, CONFIG.eyeHeight, easeRise);
        this.player.pitch = lerp(0.26, -0.05, easeRise) + Math.sin(p * Math.PI * 3.0) * 0.06 * (1 - easeRise);
        this.player.yaw = Math.sin(p * Math.PI * 2.0) * -0.34 * (1 - easeRise);
        return;
      }
    }

    // Movimiento jugador (correr con Shift, agacharse con C/Ctrl)
    let moveX = this.joyVec.x;
    let moveZ = this.joyVec.y;
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) moveZ -= 1;
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) moveZ += 1;
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) moveX -= 1;
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) moveX += 1;

    const joyMag = Math.hypot(this.joyVec.x, this.joyVec.y);
    const wantsSprint = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") || joyMag >= 0.88;
    const isMoving = Math.hypot(moveX, moveZ) > 0.01;
    this.isSprinting = wantsSprint && isMoving && !this.isCrouching && this.stats.energy > 8;
    const speedMult = this.isSprinting ? CONFIG.sprintMult : (this.isCrouching ? CONFIG.crouchMult : 1);

    const targetEye = this.isCrouching ? CONFIG.crouchEyeHeight : CONFIG.eyeHeight;
    this.currentEyeHeight = lerp(this.currentEyeHeight, targetEye, clamp(dt * 10, 0, 1));

    const targetFov = this.isZoomed ? CONFIG.zoomFovRad : CONFIG.fovRad;
    if (Math.abs(this.currentFov - targetFov) > 0.001) {
      this.currentFov = lerp(this.currentFov, targetFov, clamp(dt * 11, 0, 1));
      const aspect = this.canvas.width / Math.max(1, this.canvas.height);
      mat4Perspective(this.projMat, this.currentFov, aspect, CONFIG.near, CONFIG.far);
    }

    const mag = Math.hypot(moveX, moveZ);
    if (mag > 0.01) {
      if (mag > 1) { moveX /= mag; moveZ /= mag; }
      const sin = Math.sin(this.player.yaw);
      const cos = Math.cos(this.player.yaw);
      const wx = moveX * cos + moveZ * sin;
      const wz = -moveX * sin + moveZ * cos;

      const curSpeed = CONFIG.moveSpeed * (this.adminFly ? 6.0 : speedMult);
      const nx = clamp(this.player.x + wx * curSpeed * dt, CONFIG.bounds.minX, CONFIG.bounds.maxX);
      const nz = clamp(this.player.z + wz * curSpeed * dt, CONFIG.bounds.minZ, CONFIG.bounds.maxZ);

      let blocked = false;
      if (!this.adminFly) {
      for (const c of this.colliders) {
        const d = Math.hypot(nx - c.x, nz - c.z);
        if (d < c.r + CONFIG.playerRadius) {
          blocked = true;
          break;
        }
      }
      // Colisión real con los postes/cuerpo del refugio para no traspasarlo
      if (!blocked && this.shelterStage >= 1) {
        const [sx, sz] = this.shelterPos;
        if (Math.hypot(nx - (sx - 1.35), nz - (sz + 0.95)) < 0.58) blocked = true;
        if (this.shelterStage >= 2 && Math.hypot(nx - (sx + 1.35), nz - (sz + 0.95)) < 0.58) blocked = true;
        if (this.flags.shelterBuilt && Math.abs(nx - sx) < 1.5 && nz < sz + 0.2 && nz > sz - 1.35) blocked = true;
      }
      // Colisiones reales AABB con las 4 paredes de la cabaña (permite entrar por puerta abierta)
      if (!blocked && this.cabinBuilt) {
        const [cabX, cabZ] = this.cabinPos;
        const r = CONFIG.playerRadius;
        const hitBack = nx > cabX - 2.95 - r && nx < cabX + 2.95 + r && nz > cabZ - 2.65 - r && nz < cabZ - 2.45 + r;
        const hitLeft = nx > cabX - 2.92 - r && nx < cabX - 2.72 + r && nz > cabZ - 2.65 - r && nz < cabZ + 2.65 + r;
        const hitRight = nx > cabX + 2.72 - r && nx < cabX + 2.92 + r && nz > cabZ - 2.65 - r && nz < cabZ + 2.65 + r;
        const hitFrontWall = nz > cabZ + 2.45 - r && nz < cabZ + 2.65 + r && nx > cabX - 2.95 - r && nx < cabX + 2.95 + r;
        const inDoorGap = Math.abs(nx - cabX) < 0.62 && this.cabinDoorOpen;
        if (hitBack || hitLeft || hitRight || (hitFrontWall && !inDoorGap)) blocked = true;
      }
      if (!blocked) {
        this.player.x = nx;
        this.player.z = nz;
      }
      }
      if (this.adminFly) {
        if (this.keys.has("Space")) this.flyY = clamp(this.flyY + 14 * dt, 1, 55);
        if (this.keys.has("KeyC")) this.flyY = clamp(this.flyY - 14 * dt, 1, 55);
        this.player.x = nx;
        this.player.z = nz;
      }

      if (this.isSprinting) {
        this.stats.energy = clamp(this.stats.energy - 1.35 * dt, 0, 100);
        this.stats.thirst = clamp(this.stats.thirst - 0.55 * dt, 0, 100);
      }

      this.stepTimer += dt;
      this.walkBobPhase += dt * (this.isSprinting ? 12.5 : (this.isCrouching ? 5.5 : 8.5));
      const stepInterval = this.isSprinting ? 0.27 : (this.isCrouching ? 0.62 : 0.42);
      if (this.stepTimer >= stepInterval) {
        this.stepTimer = 0;
        this.audio.playStep();
      }
    }

    // Clima dinámico aleatorio (+ restos nuevos en la playa al despejar una Tormenta)
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      const prevWeather = this.weather;
      this.weatherTimer = 75 + Math.random() * 65;
      const hr = Math.floor(this.minutes / 60);
      const roll = Math.random();
      if (hr >= 11 && hr <= 15 && roll < 0.34) this.weather = "Calor extremo";
      else if (hr >= 5 && hr <= 8 && roll < 0.32) this.weather = "Niebla densa";
      else if (roll < 0.34) this.weather = "Soleado";
      else if (roll < 0.52) this.weather = "Nublado";
      else if (roll < 0.66) this.weather = "Viento fuerte";
      else if (roll < 0.78) this.weather = "Niebla densa";
      else if (roll < 0.91) this.weather = "Lluvia";
      else this.weather = "Tormenta";
      if (prevWeather === "Tormenta" && this.weather !== "Tormenta") {
        const debrisCount = this.pickups.filter((p) => !p.collected && p.id.startsWith("storm_")).length;
        if (debrisCount < 10) {
          const types = ["wood", "rope", "leaf", "fiber", "coco"];
          for (let i = 0; i < 2; i++) {
            const sx = clamp((Math.random() - 0.5) * 240, -260, 260);
            const sz = 1.6 + Math.random() * 2.8;
            this.pickups.push({
              id: `storm_${this.day}_${Math.floor(Math.random() * 9999)}`,
              type: types[Math.floor(Math.random() * types.length)],
              x: sx,
              z: sz,
              rot: Math.random() * Math.PI * 2,
              collected: false
            });
          }
          this.showToast("La marea dejó restos nuevos en la playa tras la tormenta.");
        } else {
          this.showToast("El clima cambió: " + this.weather);
        }
      } else {
        this.showToast("El clima cambió: " + this.weather);
      }
    }
    const isRaining = this.weather === "Lluvia" || this.weather === "Tormenta";
    const inCabinRoof = this.cabinBuilt && Math.abs(this.player.x - this.cabinPos[0]) < 2.9 && Math.abs(this.player.z - this.cabinPos[1]) < 2.6;
    const inShelterRoof = this.flags.shelterBuilt && Math.hypot(this.player.x - this.shelterPos[0], this.player.z - this.shelterPos[1]) < 1.9;
    const inCanopyRoof = this.canopyBuilt && Math.abs(this.player.x - this.canopyPos[0]) < 1.95 && Math.abs(this.player.z - this.canopyPos[1]) < 1.85;
    const underRoof = inCabinRoof || inShelterRoof || inCanopyRoof;
    const baseStorm = this.weather === "Tormenta" ? 0.26 : (this.weather === "Lluvia" ? 0.12 : 0);
    this.audio.setStormLevel(underRoof ? baseStorm * 0.38 : baseStorm);
    this.audio.setRoofRainLevel(isRaining && underRoof ? (this.weather === "Tormenta" ? 0.28 : 0.16) : 0);

    // Viento dinámico según altitud de montaña, noche y clima
    const groundAlt = this.inWater ? 0 : getTerrainHeight(this.player.x, this.player.z);
    const altWind = clamp((groundAlt - 1.2) / 9.0, 0, 1) * 0.16;
    const weatherWind = this.weather === "Tormenta" ? 0.14 : (this.weather === "Viento fuerte" ? 0.16 : (this.weather === "Lluvia" ? 0.07 : (this.weather === "Nublado" ? 0.04 : 0.02)));
    this.audio.setWindLevel((underRoof ? 0.35 : 1.0) * (altWind + weatherWind + this.nightFactor * 0.03));

    // Olas rompiendo en la orilla (más fuerte cerca del borde del agua)
    const shoreDist = Math.abs(this.player.z - 5.0);
    const surfLevel = clamp(1 - shoreDist / 24, 0, 1) * (this.weather === "Tormenta" ? 0.26 : 0.14);
    this.audio.setSurfLevel(this.inWater ? 0.06 : surfLevel);
    if (!this.inWater && shoreDist < 16) {
      this.audio.shoreSurfTimer -= dt;
      if (this.audio.shoreSurfTimer <= 0) {
        this.audio.playShoreWave();
        this.audio.shoreSurfTimer = (this.weather === "Tormenta" ? 2.4 : 4.2) + Math.random() * 2.2;
      }
    }

    // Combustible limitado de la fogata (la lluvia la debilita primero y la tormenta la apaga)
    if (this.flags.campfireLit) {
      if (this.fireRainWarnTimer > 0) this.fireRainWarnTimer -= dt;
      if (this.weather === "Tormenta") {
        this.flags.campfireLit = false;
        this.campfireStage = 3;
        this.campfireFuel = 0;
        this.showToast("La tormenta apagó la fogata.");
      } else {
        const rainMult = this.windbreakBuilt ? 2.5 : 4.0;
        const windMult = this.windbreakBuilt ? 1.35 : 2.3;
        const decay = CONFIG.fireFuelDecayPerSec * (this.weather === "Lluvia" ? rainMult : (this.weather === "Viento fuerte" ? windMult : 1.0));
        if (this.weather === "Lluvia" && this.fireRainWarnTimer <= 0) {
          this.fireRainWarnTimer = 14;
          this.showToast("La lluvia está debilitando la fogata…");
        } else if (this.weather === "Viento fuerte" && this.fireRainWarnTimer <= 0) {
          this.fireRainWarnTimer = 16;
          this.showToast(this.windbreakBuilt ? "El viento fuerte roe el fuego (el paravientos lo protege)." : "El viento fuerte está debilitando la fogata…");
        }
        this.campfireFuel = clamp(this.campfireFuel - decay * dt, 0, 100);
        if (this.campfireFuel <= 0) {
          this.flags.campfireLit = false;
          this.campfireStage = 3;
          this.inventory.charcoal = (this.inventory.charcoal || 0) + 1;
          this.showToast(this.weather === "Lluvia" ? "La lluvia apagó la fogata (+1 Carbón)." : "La fogata se consumió (+1 Carbón). Vuelve a encenderla con E.");
        }
      }
    }

    // Proximidad a fogata para audio y daño real si pisas el fuego
    const fireDist = Math.hypot(this.player.x - this.campfirePos[0], this.player.z - this.campfirePos[1]);
    this.audio.setFireProximity(this.flags.campfireLit ? clamp(1 - fireDist / 12, 0, 1) * 0.28 : 0);
    // Tensión progresiva creciente al acercarse al asentamiento del Este (día y noche)
    const tribeDist = Math.hypot(this.player.x - CONFIG.tribeTotemPos[0], this.player.z - CONFIG.tribeTotemPos[1]);
    const tension = this.underwater ? 0 : clamp((115 - tribeDist) / 92, 0, 1);
    this.audio.setTribeTension(tension * 0.36);

    // Compostura / Moral (baja en oscuridad, lluvia sin techo, enfermedad o tensión; sube con fuego y refugio)
    let moraleDelta = 0;
    const nearCabinStoveLit = this.cabinBuilt && this.cabinStoveStage >= 3 && (this.cabinStoveFuel || 0) > 0 && Math.abs(this.player.x - this.cabinPos[0]) < 3.5 && Math.abs(this.player.z - this.cabinPos[1]) < 3.2;
    const nearSafeFire = (this.flags.campfireLit && fireDist < 7.5) || nearCabinStoveLit;
    const nearDryRoof = (this.cabinBuilt && Math.abs(this.player.x - this.cabinPos[0]) < 3.0 && Math.abs(this.player.z - this.cabinPos[1]) < 2.7)
      || (this.flags.shelterBuilt && Math.hypot(this.player.x - this.shelterPos[0], this.player.z - this.shelterPos[1]) < 2.2)
      || (this.canopyBuilt && Math.abs(this.player.x - this.canopyPos[0]) < 1.95 && Math.abs(this.player.z - this.canopyPos[1]) < 1.85);
    if (nearSafeFire || nearDryRoof) moraleDelta += 1.4;
    if (this.nightFactor > 0.65 && !this.torchLit && !nearSafeFire) moraleDelta -= 0.7;
    if ((this.weather === "Lluvia" || this.weather === "Tormenta") && !nearDryRoof) moraleDelta -= 0.55;
    if (this.woundTimer > 0 || this.coldTimer > 0 || this.stomachSickTimer > 0) moraleDelta -= 0.45;
    if (tension > 0.25) moraleDelta -= tension * 1.1;
    if (this.stalkers && this.stalkers.length > 0) moraleDelta -= 0.9;
    this.morale = clamp((this.morale ?? 100) + moraleDelta * dt, 0, 100);
    if (this.dom.moraleRow) {
      const showMorale = this.morale < 85;
      this.dom.moraleRow.classList.toggle("hidden", !showMorale);
      if (showMorale) {
        this.dom.barMorale.style.transform = `scaleX(${(this.morale / 100).toFixed(3)})`;
        this.dom.valMorale.textContent = String(Math.round(this.morale));
      }
    }

    // Crecimiento del huerto básico (lluvia también riega)
    if (this.gardenStage === 1 || this.gardenStage === 2) {
      if (this.weather === "Lluvia" || this.weather === "Tormenta") this.gardenWatered = true;
      if (this.gardenWatered) {
        this.gardenTimer += dt;
        if (this.gardenStage === 1 && this.gardenTimer >= 55) {
          this.gardenStage = 2;
        } else if (this.gardenStage === 2 && this.gardenTimer >= 120) {
          this.gardenStage = 3;
          this.showToast("¡Tu huerto está listo para cosechar!");
        }
      }
    }
    if (this.burnHitCooldown > 0) this.burnHitCooldown -= dt;
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 1.8);
    if (this.flags.campfireLit && fireDist < 0.85 && this.burnHitCooldown <= 0) {
      this.burnHitCooldown = 0.8;
      this.burnTimer = 14;
      this.woundTimer = Math.max(this.woundTimer, 24);
      this.damageFlash = 1.0;
      this.stats.health = clamp(this.stats.health - 4.5, 0, 100);
      this.audio.playCrackle();
      this.unlockJournal("medicine");
      this.showToast("¡Te quemaste con la fogata! Usa Aloe o una Venda (Inv. I).");
    }
    if (this.burnTimer > 0) {
      this.burnTimer = Math.max(0, this.burnTimer - dt);
      this.stats.health = clamp(this.stats.health - 0.85 * dt, 0, 100);
    }
    if (this.dom.damageVignette) {
      const burnPulse = this.burnTimer > 0 ? (0.28 + Math.abs(Math.sin(this.simTime * 5.2)) * 0.24) : 0;
      const lowHp = this.stats.health < 30 ? (1 - this.stats.health / 30) * 0.45 : 0;
      const vAlpha = clamp(Math.max(this.damageFlash * 0.85, burnPulse, lowHp), 0, 0.88);
      this.dom.damageVignette.style.opacity = vAlpha.toFixed(2);
    }

    // Hora del día y degradación vital (día completo fijo en ~30 min reales)
    this.advanceMinutes(CONFIG.minutesPerRealSec * dt);
    const hatFactor = (this.inventory.palmHat || 0) > 0 ? 0.5 : 1.0;
    const moraleEnergyMult = (this.morale ?? 100) < 30 ? 1.2 : 1.0;
    const heatMult = (this.weather === "Calor extremo" && !this.shelteredNow && !this.inWater) ? (1 + 0.6 * hatFactor) : 1.0;
    const heatEnergyMult = ((this.weather === "Calor extremo" && !this.shelteredNow && !this.inWater) ? (1 + 0.35 * hatFactor) : 1.0) * moraleEnergyMult;
    this.stats.thirst = clamp(this.stats.thirst - CONFIG.vitalsDecay.thirst * heatMult * dt, 0, 100);
    this.stats.hunger = clamp(this.stats.hunger - CONFIG.vitalsDecay.hunger * dt, 0, 100);
    this.stats.energy = clamp(this.stats.energy - CONFIG.vitalsDecay.energy * heatEnergyMult * dt, 0, 100);

    if (this.stats.thirst <= 0 || this.stats.hunger <= 0 || this.stats.energy <= 0) {
      this.stats.health = clamp(this.stats.health - CONFIG.vitalsDecay.healthFromZero * dt, 0, 100);
      this.starveWarnTimer = (this.starveWarnTimer || 0) - dt;
      if (this.starveWarnTimer <= 0) {
        this.starveWarnTimer = 28;
        const cause = this.stats.thirst <= 0 ? "sed" : (this.stats.hunger <= 0 ? "hambre" : "agotamiento");
        this.showToast(`Te estás debilitando por ${cause} (-5 Salud / 30 s).`);
      }
    } else {
      this.starveWarnTimer = 0;
    }

    if (this.adminGod) {
      this.stats = { health: 100, energy: 100, hunger: 100, thirst: 100 };
      this.warmth = 100;
      this.wetness = 0;
      this.oxygen = 100;
      this.morale = 100;
      this.burnTimer = 0;
      this.woundTimer = 0;
      this.coldTimer = 0;
      this.stomachSickTimer = 0;
      this.damageFlash = 0;
      if (this.dom.moraleRow) this.dom.moraleRow.classList.add("hidden");
    }
    if (this.stats.health <= 0) {
      this.state = STATES.GAMEOVER;
      this.fishingState = "idle";
      this.fishingTimer = 0;
      this.fishingBiteTimer = 0;
      this.fishingAnim = 0;
      this.victoryDelayTimer = 0;
      if (document.pointerLockElement === this.canvas) document.exitPointerLock();
      this.adminOpen = false;
      if (this.dom.adminPanel) this.dom.adminPanel.classList.add("hidden");
      if (this.dom.damageVignette) this.dom.damageVignette.style.opacity = "0";
      if (this.dom.coldVignette) this.dom.coldVignette.style.opacity = "0";
      this.dom.gameoverSummary.textContent = `Sobreviviste hasta el Día ${this.day}.`;
      this.dom.gameover.classList.remove("hidden");
      this.clearSave();
      return;
    }

    // Interacción bajo la mira (soportando mantener E para fogata y mover palma)
    this.activeTarget = this.findInteractTarget();
    if (this.activeTarget) {
      const isHold = this.isHoldTarget();
      const prefix = isHold ? "" : (this.touchMode ? "" : "[E] ");
      this.dom.prompt.textContent = prefix + this.activeTarget.label;
      this.dom.prompt.classList.remove("hidden");
      this.dom.btnTouchAction.textContent = this.fishingState === "bite" ? "Tirar" : (this.fishingState === "waiting" ? "Recoger" : "E");
      this.dom.btnTouchAction.classList.remove("hidden");

      if (isHold && this.holdingAction) {
        const dur = this.activeTarget.action === "knock_coco"
          ? CONFIG.palmHoldDuration
          : (this.activeTarget.action === "catch_fish" ? (this.activeTarget.data.pullDur || 1.2) : CONFIG.fireHoldDuration);
        this.holdProgress = clamp(this.holdProgress + dt / dur, 0, 1);
        this.holdCrackleTimer += dt;
        if (this.holdCrackleTimer >= 0.16) {
          this.holdCrackleTimer = 0;
          if (this.activeTarget.action === "knock_coco") this.audio.playPalmShake();
          else this.audio.playCrackle();
        }
        this.dom.holdProgress.classList.remove("hidden");
        this.dom.holdProgressFill.style.transform = `scaleX(${this.holdProgress.toFixed(3)})`;
        if (this.holdProgress >= 1) {
          this.holdingAction = false;
          this.holdProgress = 0;
          this.dom.holdProgress.classList.add("hidden");
          this.interact();
        }
      } else {
        this.holdProgress = 0;
        this.dom.holdProgress.classList.add("hidden");
      }
    } else {
      this.holdProgress = 0;
      this.dom.holdProgress.classList.add("hidden");
      if (this.fishingState === "waiting" || this.fishingState === "bite") {
        this.dom.prompt.textContent = this.fishingState === "bite"
          ? "¡PICA! Haz clic izq. o toca Tirar"
          : "Esperando picada… (clic izq. o toca para recoger)";
        this.dom.prompt.classList.remove("hidden");
        this.dom.btnTouchAction.textContent = this.fishingState === "bite" ? "Tirar" : "Recoger";
        this.dom.btnTouchAction.classList.remove("hidden");
      } else {
        this.dom.prompt.classList.add("hidden");
        this.dom.btnTouchAction.textContent = "E";
        this.dom.btnTouchAction.classList.add("hidden");
      }
    }

    // Estado de natación / buceo y oxígeno (sincronizado con marea ±0.32 m) + fog of war del mapa
    const tideY = Math.sin((this.minutes / 1440) * Math.PI * 4) * 0.32;
    const groundY = getTerrainHeight(this.player.x, this.player.z);
    this.revealMapAround(this.player.x, this.player.z, groundY > 6.5 ? 62 : 20);
    if (groundY < tideY - 0.55 && this.player.z > 9.5) {
      if (!this.inWater) {
        this.inWater = true;
        this.swimY = Math.max(groundY + 0.9, tideY - 0.35);
      }
      const diveDown = this.keys.has("KeyC");
      const swimUp = this.keys.has("Space");
      if (diveDown) this.swimY -= 2.4 * dt;
      else if (swimUp) this.swimY += 2.6 * dt;
      else if (this.player.pitch < -0.32 && (this.keys.has("KeyW") || this.keys.has("ArrowUp"))) this.swimY -= 1.6 * dt;
      this.swimY = clamp(this.swimY, groundY + 0.55, tideY + 0.25);
      this.underwater = this.swimY < tideY - 0.05;
    } else {
      this.inWater = false;
      this.underwater = false;
      this.swimY = groundY;
    }

    if (this.underwater) {
      this.oxygen = clamp(this.oxygen - 7.5 * dt, 0, 100);
      if (this.oxygen <= 0) {
        this.stats.health = clamp(this.stats.health - 6.0 * dt, 0, 100);
        this.damageFlash = Math.max(this.damageFlash, 0.65);
      }
      this.dom.oxygenRow.classList.remove("hidden");
      this.dom.barOxygen.style.transform = `scaleX(${(this.oxygen / 100).toFixed(3)})`;
      this.dom.valOxygen.textContent = String(Math.round(this.oxygen));
    } else {
      this.oxygen = clamp(this.oxygen + 28 * dt, 0, 100);
      this.dom.oxygenRow.classList.add("hidden");
    }

    this.hudTimer += dt;
    if (this.hudTimer >= 0.16) {
      this.hudTimer = 0;
      this.updateHudUI();
    }
  }

  spawnParticle(kind) {
    for (const p of this.particles) {
      if (p.active) continue;
      const [fx, fz] = this.campfirePos;
      const fy = getTerrainHeight(fx, fz);
      p.active = true;
      p.kind = kind;
      p.x = fx + (Math.random() - 0.5) * 0.34;
      p.y = fy + 0.25;
      p.z = fz + (Math.random() - 0.5) * 0.34;
      p.life = 0;
      if (kind === 1) {
        p.vx = (Math.random() - 0.5) * 0.2;
        p.vy = 1.1 + Math.random() * 0.6;
        p.vz = (Math.random() - 0.5) * 0.2;
        p.maxLife = 0.45 + Math.random() * 0.25;
        p.scale = 0.18 + Math.random() * 0.1;
      } else {
        p.vx = 0.15 + (Math.random() - 0.5) * 0.3;
        p.vy = 0.85 + Math.random() * 0.4;
        p.vz = (Math.random() - 0.5) * 0.25;
        p.maxLife = 2.0 + Math.random() * 1.1;
        p.scale = 0.26 + Math.random() * 0.2;
      }
      return;
    }
  }

  updateHudUI() {
    const h = Math.floor(this.minutes / 60);
    const m = Math.floor(this.minutes % 60);
    const hh = String(h).padStart(2, "0");
    const mm = String(m).padStart(2, "0");
    let phase = this.weather;
    if (h >= 20 || h < 5) phase = this.weather === "Soleado" ? "Noche despejada" : "Noche · " + this.weather;
    else if (h >= 17 && this.weather === "Soleado") phase = "Atardecer";
    else if (h < 7 && this.weather === "Soleado") phase = "Amanecer";
    this.dom.clock.textContent = `DÍA ${this.day} · ${hh}:${mm} · ${phase}`;

    const setBar = (bar, valEl, v) => {
      const n = Math.round(v);
      bar.style.transform = `scaleX(${(n / 100).toFixed(3)})`;
      valEl.textContent = String(n);
    };
    setBar(this.dom.barHealth, this.dom.valHealth, this.stats.health);
    setBar(this.dom.barEnergy, this.dom.valEnergy, this.stats.energy);
    setBar(this.dom.barHunger, this.dom.valHunger, this.stats.hunger);
    setBar(this.dom.barThirst, this.dom.valThirst, this.stats.thirst);
  }

  // ============================================================================
  // 12. ILUMINACIÓN DINÁMICA DÍA/NOCHE Y RENDER
  // ============================================================================
  updateDayNightLighting() {
    const hour = this.minutes / 60;
    // Ángulo solar: 06:00 sale (0), 12:00 cenit (PI/2), 18:00 se pone (PI)
    const sunAngle = ((hour - 6) / 12) * Math.PI;
    const sunElev = Math.sin(sunAngle);
    const sunHoriz = Math.cos(sunAngle);
    this.nightFactor = clamp((0.12 - sunElev) / 0.35, 0, 1);

    if (sunElev > 0.05) {
      normalize3(this.sunDir, sunHoriz * 0.85, Math.max(0.18, sunElev), 0.35);
    } else {
      // Luna sutil durante la noche
      normalize3(this.sunDir, -0.4, 0.65, 0.3);
    }

    const daySky = [0.42, 0.74, 0.94];
    const sunsetSky = [0.91, 0.56, 0.36];
    const nightSky = [0.07, 0.12, 0.22];

    const dayFog = [0.66, 0.86, 0.95];
    const sunsetFog = [0.92, 0.66, 0.48];
    const nightFog = [0.09, 0.14, 0.24];

    const daySun = [0.95, 0.9, 0.78];
    const sunsetSun = [1.0, 0.58, 0.28];
    const nightSun = [0.22, 0.28, 0.42];

    const dayHemiSky = [0.58, 0.7, 0.82];
    const nightHemiSky = [0.16, 0.22, 0.35];

    if (sunElev >= 0.28) {
      const t = clamp((sunElev - 0.28) / 0.5, 0, 1);
      lerpColor(this.skyColor, sunsetSky, daySky, t);
      lerpColor(this.fogColor, sunsetFog, dayFog, t);
      lerpColor(this.sunColor, sunsetSun, daySun, t);
      lerpColor(this.hemiSky, sunsetFog, dayHemiSky, t);
      this.hemiGround[0] = 0.35; this.hemiGround[1] = 0.3; this.hemiGround[2] = 0.22;
    } else if (sunElev >= -0.15) {
      const t = clamp((sunElev + 0.15) / 0.43, 0, 1);
      lerpColor(this.skyColor, nightSky, sunsetSky, t);
      lerpColor(this.fogColor, nightFog, sunsetFog, t);
      lerpColor(this.sunColor, nightSun, sunsetSun, t);
      lerpColor(this.hemiSky, nightHemiSky, sunsetFog, t);
      lerpColor(this.hemiGround, [0.08, 0.08, 0.11], [0.25, 0.19, 0.15], t);
    } else {
      lerpColor(this.skyColor, nightSky, nightSky, 0);
      lerpColor(this.fogColor, nightFog, nightFog, 0);
      lerpColor(this.sunColor, nightSun, nightSun, 0);
      lerpColor(this.hemiSky, nightHemiSky, nightHemiSky, 0);
      this.hemiGround[0] = 0.08; this.hemiGround[1] = 0.09; this.hemiGround[2] = 0.12;
    }

    // Oscurecimiento por clima dinámico
    const wDim = this.weather === "Tormenta" ? 0.42 : (this.weather === "Lluvia" ? 0.62 : (this.weather === "Nublado" ? 0.8 : 1.0));
    if (wDim < 1.0) {
      this.skyColor[0] *= wDim; this.skyColor[1] *= wDim; this.skyColor[2] *= (wDim + 0.06);
      this.fogColor[0] *= wDim; this.fogColor[1] *= wDim; this.fogColor[2] *= (wDim + 0.05);
      this.sunColor[0] *= wDim * 0.6; this.sunColor[1] *= wDim * 0.6; this.sunColor[2] *= wDim * 0.65;
    }

    // Colores del cielo atmosférico (cenit, horizonte y resplandor solar)
    this.skyHorizon[0] = this.fogColor[0];
    this.skyHorizon[1] = this.fogColor[1];
    this.skyHorizon[2] = this.fogColor[2];
    this.skyZenith[0] = this.skyColor[0] * 0.56;
    this.skyZenith[1] = this.skyColor[1] * 0.68;
    this.skyZenith[2] = this.skyColor[2] * 0.94;
    const isDay = sunElev > -0.05;
    if (isDay) {
      this.sunGlowColor[0] = lerp(1.0, 1.0, 0.5);
      this.sunGlowColor[1] = lerp(0.55, 0.93, clamp(sunElev * 1.4, 0, 1));
      this.sunGlowColor[2] = lerp(0.28, 0.72, clamp(sunElev * 1.4, 0, 1));
      this.sunVis = this.weather === "Tormenta" ? 0.15 : (this.weather === "Lluvia" ? 0.3 : (this.weather === "Nublado" ? 0.55 : 1.0));
    } else {
      this.sunGlowColor[0] = 0.62;
      this.sunGlowColor[1] = 0.72;
      this.sunGlowColor[2] = 0.95;
      this.sunVis = this.weather === "Soleado" ? 0.5 : 0.08;
    }
  }

  bindLitMesh(mesh) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
    gl.enableVertexAttribArray(this.locLit.aPos);
    gl.vertexAttribPointer(this.locLit.aPos, 3, gl.FLOAT, false, 36, 0);
    gl.enableVertexAttribArray(this.locLit.aNormal);
    gl.vertexAttribPointer(this.locLit.aNormal, 3, gl.FLOAT, false, 36, 12);
    gl.enableVertexAttribArray(this.locLit.aColor);
    gl.vertexAttribPointer(this.locLit.aColor, 3, gl.FLOAT, false, 36, 24);
  }

  bindFlatMesh(mesh) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
    gl.enableVertexAttribArray(this.locFlat.aPos);
    gl.vertexAttribPointer(this.locFlat.aPos, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(this.locFlat.aColor);
    gl.vertexAttribPointer(this.locFlat.aColor, 3, gl.FLOAT, false, 24, 12);
  }

  render() {
    const gl = this.gl;
    this.trisDrawn = 0;
    this.updateDayNightLighting();

    gl.clearColor(this.skyColor[0], this.skyColor[1], this.skyColor[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Cámara
    let camX, camY, camZ, lookX, lookY, lookZ;
    if (this.state === STATES.PROLOGUE) {
      const sway = Math.sin(this.simTime * 0.15) * 0.12;
      camX = -1.5;
      camZ = 6.2;
      camY = getTerrainHeight(camX, camZ) + CONFIG.eyeHeight;
      lookX = camX + Math.sin(sway) * 5;
      lookY = camY - 0.1;
      lookZ = camZ - 10;
    } else {
      camX = this.player.x;
      camZ = this.player.z;
      const baseH = this.adminFly ? this.flyY : (this.inWater ? this.swimY : getTerrainHeight(camX, camZ));
      camY = baseH + (this.adminFly ? 0 : (this.inWater ? 0.2 : this.currentEyeHeight));
      const cp = Math.cos(this.player.pitch);
      lookX = camX - Math.sin(this.player.yaw) * cp * 8;
      lookY = camY + Math.sin(this.player.pitch) * 8;
      lookZ = camZ - Math.cos(this.player.yaw) * cp * 8;
    }

    const isSubmerged = this.state !== STATES.PROLOGUE && camY < 0.0;
    const activeFogNear = isSubmerged ? 2.0 : (this.weather === "Niebla densa" ? 8.0 : CONFIG.fogNear);
    const qPre = CONFIG.quality[this.quality] || CONFIG.quality.normal;
    const activeFogFar = isSubmerged ? 28.0 : (this.weather === "Niebla densa" ? 44.0 : qPre.fogFar);
    if (isSubmerged) {
      this.fogColor[0] = 0.06; this.fogColor[1] = 0.34; this.fogColor[2] = 0.42;
      this.skyHorizon[0] = 0.06; this.skyHorizon[1] = 0.34; this.skyHorizon[2] = 0.42;
      this.skyZenith[0] = 0.03; this.skyZenith[1] = 0.19; this.skyZenith[2] = 0.28;
    }

    mat4LookAt(this.viewMat, camX, camY, camZ, lookX, lookY, lookZ);
    mat4Multiply(this.viewProjMat, this.projMat, this.viewMat);

    // Base ortonormal de la cámara (para cielo atmosférico)
    this.camPosVec[0] = camX; this.camPosVec[1] = camY; this.camPosVec[2] = camZ;
    normalize3(this.camFwdVec, lookX - camX, lookY - camY, lookZ - camZ);
    normalize3(this.camRightVec, -this.camFwdVec[2], 0, this.camFwdVec[0]);
    normalize3(
      this.camUpVec,
      this.camRightVec[1] * this.camFwdVec[2] - this.camRightVec[2] * this.camFwdVec[1],
      this.camRightVec[2] * this.camFwdVec[0] - this.camRightVec[0] * this.camFwdVec[2],
      this.camRightVec[0] * this.camFwdVec[1] - this.camRightVec[1] * this.camFwdVec[0]
    );

    const q = CONFIG.quality[this.quality] || CONFIG.quality.normal;

    // 0. Cielo atmosférico con gradiente + disco solar/lunar
    gl.depthMask(false);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(this.progSky);
    gl.uniform3fv(this.locSky.uCamFwd, this.camFwdVec);
    gl.uniform3fv(this.locSky.uCamRight, this.camRightVec);
    gl.uniform3fv(this.locSky.uCamUp, this.camUpVec);
    gl.uniform1f(this.locSky.uTanHalfFov, Math.tan((this.currentFov || CONFIG.fovRad) * 0.5));
    gl.uniform1f(this.locSky.uAspect, this.canvas.width / Math.max(1, this.canvas.height));
    gl.uniform3fv(this.locSky.uSunDir, this.sunDir);
    gl.uniform3fv(this.locSky.uSkyZenith, this.skyZenith);
    gl.uniform3fv(this.locSky.uSkyHorizon, this.skyHorizon);
    gl.uniform3fv(this.locSky.uSunGlowColor, this.sunGlowColor);
    gl.uniform1f(this.locSky.uSunVis, this.sunVis);
    gl.uniform1f(this.locSky.uSkyFX, q.skyFX);
    gl.uniform1f(this.locSky.uTime, this.simTime);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.meshes.skyQuad.buffer);
    if (this.locLit.aNormal >= 0) gl.disableVertexAttribArray(this.locLit.aNormal);
    if (this.locLit.aColor >= 0) gl.disableVertexAttribArray(this.locLit.aColor);
    gl.enableVertexAttribArray(this.locSky.aPos);
    gl.vertexAttribPointer(this.locSky.aPos, 2, gl.FLOAT, false, 8, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, this.meshes.skyQuad.vertexCount);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);

    const fireIntensity = this.flags.campfireLit
      ? 0.9 + Math.sin(this.simTime * 11.3) * 0.15 + Math.cos(this.simTime * 7.1) * 0.1
      : 0;

    // Antorcha móvil del jugador
    const torchIntensity = this.torchLit
      ? 0.95 + Math.sin(this.simTime * 14.0) * 0.12
      : 0;
    this.torchWorldPos[0] = camX - Math.sin(this.player.yaw) * 0.65;
    this.torchWorldPos[1] = camY - 0.15;
    this.torchWorldPos[2] = camZ - Math.cos(this.player.yaw) * 0.65;

    const windStrength = this.weather === "Tormenta" ? 2.1 : (this.weather === "Lluvia" ? 1.45 : (this.weather === "Nublado" ? 1.0 : 0.72));

    // Textura procedural en unidad 0
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.detailTex);

    // 1. Escena estática + estructuras + recolectables
    gl.useProgram(this.progLit);
    gl.uniformMatrix4fv(this.locLit.uViewProj, false, this.viewProjMat);
    gl.uniformMatrix4fv(this.locLit.uModel, false, this.identityMat);
    gl.uniform1f(this.locLit.uTime, this.simTime);
    gl.uniform1f(this.locLit.uWindStrength, windStrength);
    gl.uniform3fv(this.locLit.uSunDir, this.sunDir);
    gl.uniform3fv(this.locLit.uSunColor, this.sunColor);
    gl.uniform3fv(this.locLit.uHemiSky, this.hemiSky);
    gl.uniform3fv(this.locLit.uHemiGround, this.hemiGround);
    gl.uniform3fv(this.locLit.uFirePos, this.fireWorldPos);
    gl.uniform1f(this.locLit.uFireIntensity, fireIntensity);
    gl.uniform3fv(this.locLit.uTorchPos, this.torchWorldPos);
    gl.uniform1f(this.locLit.uTorchIntensity, torchIntensity);
    gl.uniform3fv(this.locLit.uCamPos, this.camPosVec);
    gl.uniform1i(this.locLit.uDetailTex, 0);
    gl.uniform1f(this.locLit.uDetailStrength, q.detail);
    gl.uniform1f(this.locLit.uUltraFX, q.ultraFX);
    gl.uniform3fv(this.locLit.uFogColor, this.fogColor);
    gl.uniform1f(this.locLit.uFogNear, activeFogNear);
    gl.uniform1f(this.locLit.uFogFar, activeFogFar);

    this.bindLitMesh(this.meshes.world);
    gl.drawArrays(gl.TRIANGLES, 0, this.meshes.world.vertexCount);
    this.trisDrawn += this.meshes.world.triCount;

    // Vegetación extra densa sectorizada (4×2) con culling espacial por distancia/vista
    if (q.shadows > 0.01 && this.meshes.foliageExtraSectors) {
      for (const sec of this.meshes.foliageExtraSectors) {
        const sdx = sec.cx - camX;
        const sdz = sec.cz - camZ;
        const sdist = Math.hypot(sdx, sdz);
        if (sdist > 250) continue;
        if (sdist > 115 && (sdx * this.camFwdVec[0] + sdz * this.camFwdVec[2]) < -75) continue;
        this.bindLitMesh(sec.mesh);
        gl.drawArrays(gl.TRIANGLES, 0, sec.mesh.vertexCount);
        this.trisDrawn += sec.mesh.triCount;
      }
    }

    // Arroyo de agua dulce (estático, sin parpadeo ni z-fighting)
    this.bindLitMesh(this.meshes.stream);
    gl.drawArrays(gl.TRIANGLES, 0, this.meshes.stream.vertexCount);
    this.trisDrawn += this.meshes.stream.triCount;

    // Etapas construidas de la fogata (trasladadas si el jugador la colocó en otro sitio)
    if (this.campfireStage > 0) {
      const fdx = this.campfirePos[0] - CONFIG.campfirePos[0];
      const fdz = this.campfirePos[1] - CONFIG.campfirePos[1];
      const fdy = getTerrainHeight(this.campfirePos[0], this.campfirePos[1]) - getTerrainHeight(CONFIG.campfirePos[0], CONFIG.campfirePos[1]);
      mat4SetTRS(this.modelMat, fdx, fdy, fdz, 1, 1, 1, 0);
      gl.uniformMatrix4fv(this.locLit.uModel, false, this.modelMat);
      for (let i = 0; i < this.campfireStage; i++) {
        const m = this.meshes.fireStages[i];
        if (!m) continue;
        this.bindLitMesh(m);
        gl.drawArrays(gl.TRIANGLES, 0, m.vertexCount);
        this.trisDrawn += m.triCount;
      }
      gl.uniformMatrix4fv(this.locLit.uModel, false, this.identityMat);
    }

    // Filtro de agua junto al arroyo (oculto hasta tener todos los materiales; crece en 4 etapas)
    const canBuildFilter = (this.inventory.wood || 0) >= 2 && (this.inventory.stone || 0) >= 2 && (this.inventory.charcoal || 0) >= 1;
    if (!this.waterFilterBuilt && (this.waterFilterStage > 0 || canBuildFilter)) {
      this.bindLitMesh(this.meshes.waterFilterGhost);
      gl.drawArrays(gl.TRIANGLES, 0, this.meshes.waterFilterGhost.vertexCount);
      this.trisDrawn += this.meshes.waterFilterGhost.triCount;
    }
    for (let i = 0; i < Math.min(this.waterFilterStage, this.meshes.waterFilterStages.length); i++) {
      const m = this.meshes.waterFilterStages[i];
      this.bindLitMesh(m);
      gl.drawArrays(gl.TRIANGLES, 0, m.vertexCount);
      this.trisDrawn += m.triCount;
    }
    if (this.meshes.solarStillStages) {
      for (let i = 0; i < Math.min(this.solarStillStage || 0, this.meshes.solarStillStages.length); i++) {
        const sm = this.meshes.solarStillStages[i];
        this.bindLitMesh(sm);
        gl.drawArrays(gl.TRIANGLES, 0, sm.vertexCount);
        this.trisDrawn += sm.triCount;
      }
    }

    // Guía + 8 etapas visuales de la cabaña grande (trasladada si se colocó en otro sitio)
    const cdx = this.cabinPos[0] - CONFIG.cabinPos[0];
    const cdz = this.cabinPos[1] - CONFIG.cabinPos[1];
    const cdy = getTerrainHeight(this.cabinPos[0], this.cabinPos[1]) - getTerrainHeight(CONFIG.cabinPos[0], CONFIG.cabinPos[1]);
    mat4SetTRS(this.modelMat, cdx, cdy, cdz, 1, 1, 1, 0);
    gl.uniformMatrix4fv(this.locLit.uModel, false, this.modelMat);
    const cabinUnlockedRender = this.cabinBuilt || this.cabinStage > 0 || (this.flags.shelterBuilt && (this.inventory.wood || 0) >= 4);
    if (!this.cabinBuilt && cabinUnlockedRender) {
      this.bindLitMesh(this.meshes.cabinGhost);
      gl.drawArrays(gl.TRIANGLES, 0, this.meshes.cabinGhost.vertexCount);
      this.trisDrawn += this.meshes.cabinGhost.triCount;
    }
    const showCabStages = this.cabinBuilt ? 8 : Math.min(this.cabinStage, this.meshes.cabinStages.length);
    for (let i = 0; i < showCabStages; i++) {
      const m = this.meshes.cabinStages[i];
      this.bindLitMesh(m);
      gl.drawArrays(gl.TRIANGLES, 0, m.vertexCount);
      this.trisDrawn += m.triCount;
    }
    gl.uniformMatrix4fv(this.locLit.uModel, false, this.identityMat);
    if (this.cabinBuilt) {
      const [cabX, cabZ] = this.cabinPos;
      const cabY = getTerrainHeight(cabX, cabZ);
      mat4SetTRS(this.modelMat, cabX - 0.74, cabY + 0.22, cabZ + 2.55, 1, 1, 1, this.cabinDoorAngle);
      gl.uniformMatrix4fv(this.locLit.uModel, false, this.modelMat);
      this.bindLitMesh(this.meshes.cabinDoor);
      gl.drawArrays(gl.TRIANGLES, 0, this.meshes.cabinDoor.vertexCount);
      this.trisDrawn += this.meshes.cabinDoor.triCount;
      const [ox, oz] = CONFIG.cabinPos;
      if (this.cabinWinStage > 0 || this.cabinStoveStage > 0) {
        mat4SetTRS(this.modelMat, cabX - ox, cabY - getTerrainHeight(ox, oz), cabZ - oz, 1, 1, 1, 0);
        gl.uniformMatrix4fv(this.locLit.uModel, false, this.modelMat);
        for (let i = 0; i < Math.min(this.cabinWinStage || 0, this.meshes.cabinWinStages.length); i++) {
          const wm = this.meshes.cabinWinStages[i];
          this.bindLitMesh(wm);
          gl.drawArrays(gl.TRIANGLES, 0, wm.vertexCount);
          this.trisDrawn += wm.triCount;
        }
        for (let i = 0; i < Math.min(this.cabinStoveStage || 0, this.meshes.cabinStoveStages.length); i++) {
          const sm = this.meshes.cabinStoveStages[i];
          this.bindLitMesh(sm);
          gl.drawArrays(gl.TRIANGLES, 0, sm.vertexCount);
          this.trisDrawn += sm.triCount;
        }
        if (this.cabinStoveStage >= 3 && (this.cabinStoveFuel || 0) > 0 && this.meshes.cabinStoveEmbers) {
          this.bindLitMesh(this.meshes.cabinStoveEmbers);
          gl.drawArrays(gl.TRIANGLES, 0, this.meshes.cabinStoveEmbers.vertexCount);
          this.trisDrawn += this.meshes.cabinStoveEmbers.triCount;
        }
      }
      gl.uniformMatrix4fv(this.locLit.uModel, false, this.identityMat);
    }

    // Barco destrozado en el horizonte (escalado 1.95x alrededor de su centro)
    const [wkx, wkz] = CONFIG.wreckPos;
    const wkS = 1.95;
    mat4SetTRS(this.modelMat, wkx * (1 - wkS), 0, wkz * (1 - wkS), wkS, wkS, wkS, 0);
    gl.uniformMatrix4fv(this.locLit.uModel, false, this.modelMat);
    this.bindLitMesh(this.meshes.wreck);
    gl.drawArrays(gl.TRIANGLES, 0, this.meshes.wreck.vertexCount);
    this.trisDrawn += this.meshes.wreck.triCount;
    gl.uniformMatrix4fv(this.locLit.uModel, false, this.identityMat);

    // Peces nadando en el arrecife y mar abierto (4 especies)
    for (const fi of this.fishes) {
      if (fi.caught) continue;
      const fm = fi.species === 3 ? this.meshes.fishTuna : (fi.species === 2 ? this.meshes.fishCoral : (fi.species === 1 ? this.meshes.fishBlue : this.meshes.fish));
      this.bindLitMesh(fm);
      mat4SetTRS(this.modelMat, fi.x, fi.y, fi.z, 1, 1, 1, -fi.angle);
      gl.uniformMatrix4fv(this.locLit.uModel, false, this.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, fm.vertexCount);
      this.trisDrawn += fm.triCount;
    }
    gl.uniformMatrix4fv(this.locLit.uModel, false, this.identityMat);

    // Guía + etapas construidas del refugio (trasladable libremente con B)
    const shDx = this.shelterPos[0] - CONFIG.shelterPos[0];
    const shDz = this.shelterPos[1] - CONFIG.shelterPos[1];
    const shDy = getTerrainHeight(this.shelterPos[0], this.shelterPos[1]) - getTerrainHeight(CONFIG.shelterPos[0], CONFIG.shelterPos[1]);
    mat4SetTRS(this.modelMat, shDx, shDy, shDz, 1, 1, 1, 0);
    gl.uniformMatrix4fv(this.locLit.uModel, false, this.modelMat);
    if (!this.flags.shelterBuilt) {
      this.bindLitMesh(this.meshes.shelterGhost);
      gl.drawArrays(gl.TRIANGLES, 0, this.meshes.shelterGhost.vertexCount);
      this.trisDrawn += this.meshes.shelterGhost.triCount;
    }
    for (let i = 0; i < this.shelterStage; i++) {
      const m = this.meshes.shelterStages[i];
      if (!m) continue;
      this.bindLitMesh(m);
      gl.drawArrays(gl.TRIANGLES, 0, m.vertexCount);
      this.trisDrawn += m.triCount;
    }
    gl.uniformMatrix4fv(this.locLit.uModel, false, this.identityMat);

    for (const p of this.pickups) {
      if (p.collected) continue;
      const mesh = this.meshes[p.type];
      if (!mesh) continue;
      const py = getTerrainHeight(p.x, p.z);
      mat4SetTRS(this.modelMat, p.x, py, p.z, 1, 1, 1, p.rot);
      gl.uniformMatrix4fv(this.locLit.uModel, false, this.modelMat);
      this.bindLitMesh(mesh);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.vertexCount);
      this.trisDrawn += mesh.triCount;
    }

    // Ahumador (sigue dinámicamente a la fogata), huerto básico y balizas de ruta
    gl.uniformMatrix4fv(this.locLit.uModel, false, this.identityMat);
    if (this.smokerBuilt) {
      const smDx = this.campfirePos[0] - CONFIG.campfirePos[0];
      const smDz = this.campfirePos[1] - CONFIG.campfirePos[1];
      const smDy = getTerrainHeight(this.campfirePos[0] + 2.2, this.campfirePos[1]) - getTerrainHeight(CONFIG.smokerPos[0], CONFIG.smokerPos[1]);
      mat4SetTRS(this.modelMat, smDx, smDy, smDz, 1, 1, 1, 0);
      gl.uniformMatrix4fv(this.locLit.uModel, false, this.modelMat);
      this.bindLitMesh(this.meshes.smoker);
      gl.drawArrays(gl.TRIANGLES, 0, this.meshes.smoker.vertexCount);
      this.trisDrawn += this.meshes.smoker.triCount;
      gl.uniformMatrix4fv(this.locLit.uModel, false, this.identityMat);
    }
    if (this.windbreakBuilt) {
      const wbDx = this.campfirePos[0] - CONFIG.campfirePos[0];
      const wbDz = this.campfirePos[1] - CONFIG.campfirePos[1];
      const wbDy = getTerrainHeight(this.campfirePos[0], this.campfirePos[1]) - getTerrainHeight(CONFIG.campfirePos[0], CONFIG.campfirePos[1]);
      mat4SetTRS(this.modelMat, wbDx, wbDy, wbDz, 1, 1, 1, 0);
      gl.uniformMatrix4fv(this.locLit.uModel, false, this.modelMat);
      this.bindLitMesh(this.meshes.windbreak);
      gl.drawArrays(gl.TRIANGLES, 0, this.meshes.windbreak.vertexCount);
      this.trisDrawn += this.meshes.windbreak.triCount;
      gl.uniformMatrix4fv(this.locLit.uModel, false, this.identityMat);
    }
    if (this.gardenStage >= 1) {
      this.bindLitMesh(this.meshes.garden1);
      gl.drawArrays(gl.TRIANGLES, 0, this.meshes.garden1.vertexCount);
      this.trisDrawn += this.meshes.garden1.triCount;
    }
    if (this.gardenStage >= 2) {
      this.bindLitMesh(this.meshes.garden2);
      gl.drawArrays(gl.TRIANGLES, 0, this.meshes.garden2.vertexCount);
      this.trisDrawn += this.meshes.garden2.triCount;
    }
    if (this.gardenStage >= 3) {
      this.bindLitMesh(this.meshes.garden3);
      gl.drawArrays(gl.TRIANGLES, 0, this.meshes.garden3.vertexCount);
      this.trisDrawn += this.meshes.garden3.triCount;
    }
    if (this.cairns && this.cairns.length > 0) {
      this.bindLitMesh(this.meshes.cairn);
      for (const cn of this.cairns) {
        const cy = getTerrainHeight(cn.x, cn.z);
        mat4SetTRS(this.modelMat, cn.x, cy, cn.z, 1, 1, 1, 0);
        gl.uniformMatrix4fv(this.locLit.uModel, false, this.modelMat);
        gl.drawArrays(gl.TRIANGLES, 0, this.meshes.cairn.vertexCount);
        this.trisDrawn += this.meshes.cairn.triCount;
      }
      gl.uniformMatrix4fv(this.locLit.uModel, false, this.identityMat);
    }

    // Cocos visibles en lo alto de las palmeras
    this.bindLitMesh(this.meshes.coco);
    for (const pm of this.palmTrees) {
      for (let i = 0; i < pm.cocosLeft; i++) {
        const ox = i === 0 ? 0.25 : -0.25;
        const oz = i === 0 ? 0.18 : -0.18;
        mat4SetTRS(this.modelMat, pm.topX + ox, pm.topY, pm.topZ + oz, 1, 1, 1, i * 1.4);
        gl.uniformMatrix4fv(this.locLit.uModel, false, this.modelMat);
        gl.drawArrays(gl.TRIANGLES, 0, this.meshes.coco.vertexCount);
        this.trisDrawn += this.meshes.coco.triCount;
      }
    }

    // Cangrejos en la orilla
    this.bindLitMesh(this.meshes.crab);
    for (const cr of this.crabs) {
      if (cr.alive === false) continue;
      const cy = getTerrainHeight(cr.x, cr.z);
      const bob = Math.sin(this.simTime * 10 + cr.phase) * 0.02;
      mat4SetTRS(this.modelMat, cr.x, cy + bob, cr.z, 1, 1, 1, cr.dir > 0 ? 0 : Math.PI);
      gl.uniformMatrix4fv(this.locLit.uModel, false, this.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, this.meshes.crab.vertexCount);
      this.trisDrawn += this.meshes.crab.triCount;
    }

    // Jabalíes de la selva
    this.bindLitMesh(this.meshes.boar);
    for (const bo of (this.boars || [])) {
      if (!bo.alive || Math.hypot(bo.x - camX, bo.z - camZ) > 120) continue;
      const by = getTerrainHeight(bo.x, bo.z);
      mat4SetTRS(this.modelMat, bo.x, by, bo.z, 1, 1, 1, bo.angle);
      gl.uniformMatrix4fv(this.locLit.uModel, false, this.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, this.meshes.boar.vertexCount);
      this.trisDrawn += this.meshes.boar.triCount;
    }

    // Reset obligatorio de uModel tras jabalíes antes de dibujar el toldo solar
    gl.uniformMatrix4fv(this.locLit.uModel, false, this.identityMat);

    // Toldo abierto solar (4 etapas visuales, trasladado si se colocó en otro sitio)
    const cnxD = this.canopyPos[0] - CONFIG.canopyPos[0];
    const cnzD = this.canopyPos[1] - CONFIG.canopyPos[1];
    const cnyD = getTerrainHeight(this.canopyPos[0], this.canopyPos[1]) - getTerrainHeight(CONFIG.canopyPos[0], CONFIG.canopyPos[1]);
    mat4SetTRS(this.modelMat, cnxD, cnyD, cnzD, 1, 1, 1, 0);
    gl.uniformMatrix4fv(this.locLit.uModel, false, this.modelMat);
    if (!this.canopyBuilt) {
      this.bindLitMesh(this.meshes.canopyGhost);
      gl.drawArrays(gl.TRIANGLES, 0, this.meshes.canopyGhost.vertexCount);
      this.trisDrawn += this.meshes.canopyGhost.triCount;
    }
    for (let i = 0; i < Math.min(this.canopyStage, this.meshes.canopyStages.length); i++) {
      const m = this.meshes.canopyStages[i];
      this.bindLitMesh(m);
      gl.drawArrays(gl.TRIANGLES, 0, m.vertexCount);
      this.trisDrawn += m.triCount;
    }
    gl.uniformMatrix4fv(this.locLit.uModel, false, this.identityMat);

    // Serpientes tropicales nocturnas
    if (this.nightFactor > 0.4) {
      this.bindLitMesh(this.meshes.snake);
      for (const sn of (this.snakes || [])) {
        if (Math.hypot(sn.x - camX, sn.z - camZ) > 65) continue;
        const sy = getTerrainHeight(sn.x, sn.z);
        mat4SetTRS(this.modelMat, sn.x, sy, sn.z, 1, 1, 1, sn.angle);
        gl.uniformMatrix4fv(this.locLit.uModel, false, this.modelMat);
        gl.drawArrays(gl.TRIANGLES, 0, this.meshes.snake.vertexCount);
        this.trisDrawn += this.meshes.snake.triCount;
      }
      gl.uniformMatrix4fv(this.locLit.uModel, false, this.identityMat);
    }

    // Tortugas de la playa
    this.bindLitMesh(this.meshes.turtle);
    for (const tu of (this.turtles || [])) {
      if (!tu.alive || Math.hypot(tu.x - camX, tu.z - camZ) > 100) continue;
      const ty = getTerrainHeight(tu.x, tu.z);
      mat4SetTRS(this.modelMat, tu.x, ty, tu.z, 1, 1, 1, tu.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
      gl.uniformMatrix4fv(this.locLit.uModel, false, this.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, this.meshes.turtle.vertexCount);
      this.trisDrawn += this.meshes.turtle.triCount;
    }

    // Tiburón de arrecife patrullando junto a la batería hundida
    if (this.shark && this.shark.respawnTimer <= 0 && this.meshes.shark && Math.hypot(this.shark.x - camX, this.shark.z - camZ) < 110) {
      const shY = -0.35 + Math.sin(this.simTime * 2.2) * 0.08;
      this.bindLitMesh(this.meshes.shark);
      mat4SetTRS(this.modelMat, this.shark.x, shY, this.shark.z, 1, 1, 1, -this.shark.angle);
      gl.uniformMatrix4fv(this.locLit.uModel, false, this.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, this.meshes.shark.vertexCount);
      this.trisDrawn += this.meshes.shark.triCount;
    }

    // Iguanas tropicales
    this.bindLitMesh(this.meshes.iguana);
    for (const ig of (this.iguanas || [])) {
      if (!ig.alive || Math.hypot(ig.x - camX, ig.z - camZ) > 95) continue;
      const iy = getTerrainHeight(ig.x, ig.z);
      mat4SetTRS(this.modelMat, ig.x, iy, ig.z, 1, 1, 1, ig.angle);
      gl.uniformMatrix4fv(this.locLit.uModel, false, this.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, this.meshes.iguana.vertexCount);
      this.trisDrawn += this.meshes.iguana.triCount;
    }

    // Monos tropicales (saltito animado)
    this.bindLitMesh(this.meshes.monkey);
    for (const mk of (this.monkeys || [])) {
      if (Math.hypot(mk.x - camX, mk.z - camZ) > 105) continue;
      const my = getTerrainHeight(mk.x, mk.z) + Math.abs(Math.sin(mk.hopPhase)) * 0.14;
      mat4SetTRS(this.modelMat, mk.x, my, mk.z, 1, 1, 1, mk.angle);
      gl.uniformMatrix4fv(this.locLit.uModel, false, this.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, this.meshes.monkey.vertexCount);
      this.trisDrawn += this.meshes.monkey.triCount;
    }
    gl.uniformMatrix4fv(this.locLit.uModel, false, this.identityMat);

    // Hallazgos ocultos
    this.bindLitMesh(this.meshes.secret);
    for (const sec of this.secrets) {
      if (sec.found) continue;
      const sy = getTerrainHeight(sec.x, sec.z);
      mat4SetTRS(this.modelMat, sec.x, sy, sec.z, 1, 1, 1, 0.3);
      gl.uniformMatrix4fv(this.locLit.uModel, false, this.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, this.meshes.secret.vertexCount);
      this.trisDrawn += this.meshes.secret.triCount;
    }

    // 2. Sombras de contacto suaves (Normal / Alto / Ultra alto)
    if (q.shadows > 0.01) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.useProgram(this.progShadow);
      gl.uniformMatrix4fv(this.locShadow.uViewProj, false, this.viewProjMat);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
      gl.uniform1i(this.locShadow.uShadowTex, 0);
      gl.uniform3f(this.locShadow.uColor, 0.06, 0.08, 0.06);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.meshes.shadowQuad.buffer);
      if (this.locLit.aColor >= 0) gl.disableVertexAttribArray(this.locLit.aColor);
      gl.enableVertexAttribArray(this.locShadow.aPos);
      gl.vertexAttribPointer(this.locShadow.aPos, 3, gl.FLOAT, false, 20, 0);
      gl.enableVertexAttribArray(this.locShadow.aUv);
      gl.vertexAttribPointer(this.locShadow.aUv, 2, gl.FLOAT, false, 20, 12);
      const dayShadow = clamp(1.0 - this.nightFactor * 0.72, 0.25, 1.0) * q.shadows;
      const sunAngleRot = Math.atan2(-this.sunDir[0], -this.sunDir[2]);
      const shadowStretch = q.ultraFX > 0.4 ? clamp(1.1 + (1.0 - this.sunDir[1]) * 1.4, 1.0, 2.3) : 1.0;
      const offX = q.ultraFX > 0.4 ? -this.sunDir[0] * 0.85 : 0;
      const offZ = q.ultraFX > 0.4 ? -this.sunDir[2] * 0.85 : 0;
      for (const sh of this.shadowSpots) {
        const sy = getTerrainHeight(sh.x, sh.z) + 0.04;
        if (sy < 0.02) continue;
        gl.uniform1f(this.locShadow.uAlpha, sh.a * dayShadow);
        mat4SetTRS(this.modelMat, sh.x + offX, sy, sh.z + offZ, sh.r, 1, sh.r * shadowStretch, sunAngleRot);
        gl.uniformMatrix4fv(this.locShadow.uModel, false, this.modelMat);
        gl.drawArrays(gl.TRIANGLES, 0, this.meshes.shadowQuad.vertexCount);
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      if (this.locShadow.aUv >= 0) gl.disableVertexAttribArray(this.locShadow.aUv);
    }

    // 2b. Siluetas humanas borrosas: acechador nocturno + 6 sobrevivientes (Oeste) + 5 figuras en asentamiento del Este
    const [scxSil, sczSil] = CONFIG.survivorCampPos;
    const [txSil, tzSil] = CONFIG.tribeTotemPos;
    const drawCampSurvivors = Math.hypot(scxSil - camX, sczSil - camZ) < 95;
    const drawTribeSilhouettes = Math.hypot(txSil - camX, tzSil - camZ) < 105;
    if ((this.stalkers && this.stalkers.length > 0) || drawCampSurvivors || drawTribeSilhouettes) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.useProgram(this.progShadow);
      gl.uniformMatrix4fv(this.locShadow.uViewProj, false, this.viewProjMat);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.silhouetteTex);
      gl.uniform1i(this.locShadow.uShadowTex, 0);
      gl.uniform3f(this.locShadow.uColor, 0.06, 0.08, 0.06);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.meshes.stalkerQuad.buffer);
      if (this.locLit.aColor >= 0) gl.disableVertexAttribArray(this.locLit.aColor);
      gl.enableVertexAttribArray(this.locShadow.aPos);
      gl.vertexAttribPointer(this.locShadow.aPos, 3, gl.FLOAT, false, 20, 0);
      gl.enableVertexAttribArray(this.locShadow.aUv);
      gl.vertexAttribPointer(this.locShadow.aUv, 2, gl.FLOAT, false, 20, 12);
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
          const sway = Math.sin(this.simTime * 0.9 + i * 1.7) * 0.03;
          const stY = getTerrainHeight(sx, sz);
          gl.uniform1f(this.locShadow.uAlpha, 0.72 * closeFade);
          const faceYaw = Math.atan2(camX - sx, camZ - sz);
          mat4SetTRS(this.modelMat, sx + sway, stY, sz, sc, sc, 1, faceYaw);
          gl.uniformMatrix4fv(this.locShadow.uModel, false, this.modelMat);
          gl.drawArrays(gl.TRIANGLES, 0, this.meshes.stalkerQuad.vertexCount);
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
          const sway = Math.sin(this.simTime * 1.1 + i * 2.1) * 0.04;
          const stY = getTerrainHeight(sx, sz);
          gl.uniform1f(this.locShadow.uAlpha, 0.86 * fade);
          const faceYaw = Math.atan2(camX - sx, camZ - sz);
          mat4SetTRS(this.modelMat, sx + sway, stY, sz, sc, sc, 1, faceYaw);
          gl.uniformMatrix4fv(this.locShadow.uModel, false, this.modelMat);
          gl.drawArrays(gl.TRIANGLES, 0, this.meshes.stalkerQuad.vertexCount);
        }
      }
      // Acechador(es) en la niebla nocturna
      for (const st of (this.stalkers || [])) {
        if (!st.active || st.alpha <= 0.02) continue;
        const stY = getTerrainHeight(st.x, st.z);
        const sc = st.scale || 1;
        gl.uniform1f(this.locShadow.uAlpha, clamp(st.alpha, 0, 0.85));
        const faceYaw = Math.atan2(camX - st.x, camZ - st.z);
        mat4SetTRS(this.modelMat, st.x, stY, st.z, sc, sc, 1, faceYaw);
        gl.uniformMatrix4fv(this.locShadow.uModel, false, this.modelMat);
        gl.drawArrays(gl.TRIANGLES, 0, this.meshes.stalkerQuad.vertexCount);
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      if (this.locShadow.aUv >= 0) gl.disableVertexAttribArray(this.locShadow.aUv);
    }

    // 3. Agua translúcida sin tablero de ajedrez (Fresnel, espuma en orilla y reflejo solar)
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.useProgram(this.progWater);
    gl.uniformMatrix4fv(this.locWater.uViewProj, false, this.viewProjMat);
    // Marea sutil (±0.32 m, 2 pleamares y 2 bajamares por día)
    const tideY = Math.sin((this.minutes / 1440) * Math.PI * 4) * 0.32;
    mat4SetTRS(this.modelMat, 0, tideY, 0, 1, 1, 1, 0);
    gl.uniformMatrix4fv(this.locWater.uModel, false, this.modelMat);
    gl.uniform1f(this.locWater.uTime, this.simTime);
    gl.uniform3fv(this.locWater.uCamPos, this.camPosVec);
    gl.uniform3fv(this.locWater.uSunDir, this.sunDir);
    gl.uniform3fv(this.locWater.uSunColor, this.sunColor);
    gl.uniform3fv(this.locWater.uHemiSky, this.hemiSky);
    gl.uniform3fv(this.locWater.uHemiGround, this.hemiGround);
    gl.uniform3fv(this.locWater.uFogColor, this.fogColor);
    gl.uniform1f(this.locWater.uFogNear, CONFIG.fogNear);
    gl.uniform1f(this.locWater.uFogFar, q.fogFar);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.detailTex);
    gl.uniform1i(this.locWater.uDetailTex, 0);
    gl.uniform1f(this.locWater.uDetailStrength, q.detail);
    gl.uniform1f(this.locWater.uUltraFX, q.ultraFX);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.meshes.water.buffer);
    if (this.locLit.aNormal >= 0) gl.disableVertexAttribArray(this.locLit.aNormal);
    gl.enableVertexAttribArray(this.locWater.aPos);
    gl.vertexAttribPointer(this.locWater.aPos, 3, gl.FLOAT, false, 36, 0);
    gl.enableVertexAttribArray(this.locWater.aColor);
    gl.vertexAttribPointer(this.locWater.aColor, 3, gl.FLOAT, false, 36, 24);
    gl.drawArrays(gl.TRIANGLES, 0, this.meshes.water.vertexCount);
    this.trisDrawn += this.meshes.water.triCount;
    gl.depthMask(true);
    gl.disable(gl.BLEND);

    // 3. Nubes (solo bloques si skyFX es bajo; en Normal+ las nubes volumétricas están en el cielo), aves y partículas
    gl.useProgram(this.progFlat);
    gl.uniformMatrix4fv(this.locFlat.uViewProj, false, this.viewProjMat);
    gl.uniform3fv(this.locFlat.uFogColor, this.fogColor);
    gl.uniform1f(this.locFlat.uFogNear, CONFIG.fogNear);
    gl.uniform1f(this.locFlat.uFogFar, 130);

    if (q.skyFX < 0.35) {
      const cloudTint = clamp(0.28 + this.hemiSky[0] * 1.05, 0.25, 1.0);
      gl.uniform1f(this.locFlat.uTint, cloudTint);
      this.bindFlatMesh(this.meshes.cloud);
      for (const c of this.clouds) {
        mat4SetTRS(this.modelMat, c.x, c.y, c.z, c.sx, c.sy, c.sz, 0);
        gl.uniformMatrix4fv(this.locFlat.uModel, false, this.modelMat);
        gl.drawArrays(gl.TRIANGLES, 0, this.meshes.cloud.vertexCount);
        this.trisDrawn += this.meshes.cloud.triCount;
      }
    }

    // 24 aves en 4 bandadas repartidas por toda la gran isla (solo de día)
    if (this.nightFactor < 0.68) {
      gl.uniform1f(this.locFlat.uTint, 0.9);
      this.bindFlatMesh(this.meshes.bird);
      const flocks = [
        [0, -14, 24, 18],
        [-175, -155, 34, 24],
        [185, -165, 36, 26],
        [0, -125, 42, 22]
      ];
      for (let i = 0; i < 24; i++) {
        const fl = flocks[i % 4];
        const a = this.simTime * (0.22 + (i % 3) * 0.04) + i * 0.85;
        const bx = fl[0] + Math.cos(a) * (fl[2] + (i % 4) * 3);
        const bz = fl[1] + Math.sin(a) * (fl[3] + (i % 3) * 3);
        const by = 14.0 + (i % 5) * 1.5 + Math.sin(this.simTime * 2.1 + i) * 0.35;
        const flapY = 0.55 + Math.abs(Math.sin(this.simTime * 6.5 + i * 1.3)) * 1.35;
        mat4SetTRS(this.modelMat, bx, by, bz, 1.15, flapY, 1.08, -a);
        gl.uniformMatrix4fv(this.locFlat.uModel, false, this.modelMat);
        gl.drawArrays(gl.TRIANGLES, 0, this.meshes.bird.vertexCount);
        this.trisDrawn += this.meshes.bird.triCount;
      }
    }

    // Destello nocturno sutil sobre hallazgos ocultos
    if (this.nightFactor > 0.25) {
      gl.uniform1f(this.locFlat.uTint, 0.7 + Math.sin(this.simTime * 4.5) * 0.3);
      this.bindFlatMesh(this.meshes.flame);
      for (const sec of this.secrets) {
        if (sec.found) continue;
        const sy = getTerrainHeight(sec.x, sec.z) + 0.65 + Math.sin(this.simTime * 3.0) * 0.08;
        mat4SetTRS(this.modelMat, sec.x, sy, sec.z, 0.16, 0.16, 0.16, this.simTime * 1.8);
        gl.uniformMatrix4fv(this.locFlat.uModel, false, this.modelMat);
        gl.drawArrays(gl.TRIANGLES, 0, this.meshes.flame.vertexCount);
        this.trisDrawn += this.meshes.flame.triCount;
      }
      // Antorcha lejana moviéndose entre los árboles de noche
      if (this.distantTorch && this.distantTorch.active) {
        const dtY = getTerrainHeight(this.distantTorch.x, this.distantTorch.z) + 1.55 + Math.sin(this.simTime * 5.2) * 0.08;
        gl.uniform1f(this.locFlat.uTint, 0.72 + Math.sin(this.simTime * 11.0) * 0.25);
        mat4SetTRS(this.modelMat, this.distantTorch.x, dtY, this.distantTorch.z, 0.24, 0.34, 0.24, this.simTime * 2.5);
        gl.uniformMatrix4fv(this.locFlat.uModel, false, this.modelMat);
        gl.drawArrays(gl.TRIANGLES, 0, this.meshes.flame.vertexCount);
        this.trisDrawn += this.meshes.flame.triCount;
      }
    }

    // Destello guía de día y de noche sobre piezas de rescate aún no recogidas
    {
      const pulse = 0.78 + Math.sin(this.simTime * 5.0) * 0.22;
      if (!this.flags.hasBattery && Math.hypot(CONFIG.batteryPos[0] - camX, CONFIG.batteryPos[1] - camZ) < 65) {
        gl.uniform1f(this.locFlat.uTint, pulse);
        this.bindFlatMesh(this.meshes.flame);
        const by = getTerrainHeight(CONFIG.batteryPos[0], CONFIG.batteryPos[1]) + 0.92 + Math.sin(this.simTime * 3.4) * 0.1;
        mat4SetTRS(this.modelMat, CONFIG.batteryPos[0], by, CONFIG.batteryPos[1], 0.22, 0.22, 0.22, this.simTime * 2.2);
        gl.uniformMatrix4fv(this.locFlat.uModel, false, this.modelMat);
        gl.drawArrays(gl.TRIANGLES, 0, this.meshes.flame.vertexCount);
        this.trisDrawn += this.meshes.flame.triCount;
      }
      if (!this.flags.hasAntenna && Math.hypot(CONFIG.antennaPos[0] - camX, CONFIG.antennaPos[1] - camZ) < 95) {
        gl.uniform1f(this.locFlat.uTint, pulse);
        this.bindFlatMesh(this.meshes.flame);
        const ay = getTerrainHeight(CONFIG.antennaPos[0], CONFIG.antennaPos[1]) + 3.55 + Math.sin(this.simTime * 3.4) * 0.08;
        mat4SetTRS(this.modelMat, CONFIG.antennaPos[0], ay, CONFIG.antennaPos[1], 0.24, 0.24, 0.24, this.simTime * 2.0);
        gl.uniformMatrix4fv(this.locFlat.uModel, false, this.modelMat);
        gl.drawArrays(gl.TRIANGLES, 0, this.meshes.flame.vertexCount);
        this.trisDrawn += this.meshes.flame.triCount;
      }
    }

    // Humo sutil sobre el ahumador activo (junto a this.campfirePos) + destello sobre huerto listo
    if (this.smokerBuilt && Math.hypot(this.campfirePos[0] + 2.2 - camX, this.campfirePos[1] - camZ) < 65) {
      const smxR = this.campfirePos[0] + 2.2;
      const smzR = this.campfirePos[1];
      const smyR = getTerrainHeight(smxR, smzR);
      this.bindFlatMesh(this.meshes.smoke);
      for (let i = 0; i < 3; i++) {
        const ph = (this.simTime * 0.25 + i / 3) % 1;
        gl.uniform1f(this.locFlat.uTint, clamp(0.75 - ph * 0.35, 0.3, 0.78));
        mat4SetTRS(this.modelMat, smxR + Math.sin(this.simTime + i) * 0.14, smyR + 1.55 + ph * 2.2, smzR, 0.2 + ph * 0.25, 0.2 + ph * 0.2, 0.2 + ph * 0.25, ph * 2.0);
        gl.uniformMatrix4fv(this.locFlat.uModel, false, this.modelMat);
        gl.drawArrays(gl.TRIANGLES, 0, this.meshes.smoke.vertexCount);
        this.trisDrawn += this.meshes.smoke.triCount;
      }
    }
    if (this.gardenStage === 3 && Math.hypot(CONFIG.gardenPos[0] - camX, CONFIG.gardenPos[1] - camZ) < 55) {
      const [gdxR, gdzR] = CONFIG.gardenPos;
      gl.uniform1f(this.locFlat.uTint, 0.8 + Math.sin(this.simTime * 5.0) * 0.2);
      this.bindFlatMesh(this.meshes.flame);
      mat4SetTRS(this.modelMat, gdxR, getTerrainHeight(gdxR, gdzR) + 0.95 + Math.sin(this.simTime * 3.0) * 0.08, gdzR, 0.18, 0.18, 0.18, this.simTime * 2.0);
      gl.uniformMatrix4fv(this.locFlat.uModel, false, this.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, this.meshes.flame.vertexCount);
      this.trisDrawn += this.meshes.flame.triCount;
    }

    // Bengala luminosa ascendente al activar el rescate (3/3)
    if (this.rescueFlare) {
      const rf = this.rescueFlare;
      const t = 1 - rf.life / rf.maxLife;
      gl.uniform1f(this.locFlat.uTint, 1.0);
      this.bindFlatMesh(this.meshes.flame);
      const fs = 0.65 + (1 - t) * 0.45;
      mat4SetTRS(this.modelMat, rf.x, rf.y, rf.z, fs, fs * 1.4, fs, this.simTime * 4.5);
      gl.uniformMatrix4fv(this.locFlat.uModel, false, this.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, this.meshes.flame.vertexCount);
      this.trisDrawn += this.meshes.flame.triCount;
      this.bindFlatMesh(this.meshes.smoke);
      gl.uniform1f(this.locFlat.uTint, clamp(0.8 - t * 0.4, 0.25, 0.8));
      mat4SetTRS(this.modelMat, rf.x, Math.max(0.5, rf.y - 2.2), rf.z, 0.55 + t * 0.9, 0.9, 0.55 + t * 0.9, t * 2.0);
      gl.uniformMatrix4fv(this.locFlat.uModel, false, this.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, this.meshes.smoke.vertexCount);
      this.trisDrawn += this.meshes.smoke.triCount;
    }

    // Columna de humo guía del campamento oeste (visible a gran distancia sin gastar pool de partículas)
    {
      const [scx, scz] = CONFIG.survivorCampPos;
      if (Math.hypot(scx - camX, scz - camZ) < 260) {
        const scy = getTerrainHeight(scx, scz);
        this.bindFlatMesh(this.meshes.smoke);
        for (let i = 0; i < 9; i++) {
          const phase = ((this.simTime * 0.14 + i / 9) % 1);
          const sy = scy + 0.35 + phase * 26.0;
          const sx = scx + Math.sin(this.simTime * 0.65 + i * 1.4) * (0.25 + phase * 1.8) + phase * 2.2;
          const sz = scz + Math.cos(this.simTime * 0.55 + i * 1.1) * (0.2 + phase * 1.2);
          const sc = 0.35 + phase * 1.9;
          gl.uniform1f(this.locFlat.uTint, clamp(0.76 - phase * 0.36, 0.32, 0.78));
          mat4SetTRS(this.modelMat, sx, sy, sz, sc, sc * 0.85, sc, phase * 2.6 + i);
          gl.uniformMatrix4fv(this.locFlat.uModel, false, this.modelMat);
          gl.drawArrays(gl.TRIANGLES, 0, this.meshes.smoke.vertexCount);
          this.trisDrawn += this.meshes.smoke.triCount;
        }
      }
      // Llama cálida viva en la fogata del campamento oeste + LED parpadeante en radio VHF
      if (Math.hypot(scx - camX, scz - camZ) < 85) {
        const scy = getTerrainHeight(scx, scz);
        gl.uniform1f(this.locFlat.uTint, 0.92 + Math.sin(this.simTime * 9.0) * 0.14);
        this.bindFlatMesh(this.meshes.flame);
        const flScale = 0.34 + Math.sin(this.simTime * 12.0) * 0.08;
        mat4SetTRS(this.modelMat, scx, scy + 0.28, scz, flScale, flScale * 1.4, flScale, this.simTime * 3.1);
        gl.uniformMatrix4fv(this.locFlat.uModel, false, this.modelMat);
        gl.drawArrays(gl.TRIANGLES, 0, this.meshes.flame.vertexCount);
        this.trisDrawn += this.meshes.flame.triCount;
        if (Math.hypot(scx - camX, scz - camZ) < 85 && (this.flags.rescueDone || (Math.hypot(scx - camX, scz - camZ) < 42 && Math.sin(this.simTime * 4.2) > 0.25))) {
          gl.uniform1f(this.locFlat.uTint, this.flags.rescueDone ? (0.95 + Math.sin(this.simTime * 6.5) * 0.05) : 0.95);
          const bs = this.flags.rescueDone ? 0.22 : 0.08;
          const byOff = this.flags.rescueDone ? 2.08 : 0.72;
          mat4SetTRS(this.modelMat, scx + (this.flags.rescueDone ? 1.66 : 1.42), scy + byOff, scz - (this.flags.rescueDone ? 1.24 : 1.05), bs, bs, bs, 0);
          gl.uniformMatrix4fv(this.locFlat.uModel, false, this.modelMat);
          gl.drawArrays(gl.TRIANGLES, 0, this.meshes.flame.vertexCount);
          this.trisDrawn += this.meshes.flame.triCount;
        }
      }
      // Humo oscuro y hoguera central del asentamiento del Este (visible entre árboles)
      const [trx, trz] = CONFIG.tribeTotemPos;
      if (Math.hypot(trx - camX, trz - camZ) < 230) {
        const tryY = getTerrainHeight(trx, trz + 3.2);
        this.bindFlatMesh(this.meshes.smoke);
        for (let i = 0; i < 8; i++) {
          const phase = ((this.simTime * 0.12 + i / 8) % 1);
          const sy = tryY + 0.45 + phase * 22.0;
          const sx = trx + Math.sin(this.simTime * 0.6 + i * 1.3) * (0.3 + phase * 1.6);
          const sz = trz + 3.2 + Math.cos(this.simTime * 0.5 + i * 1.1) * (0.25 + phase * 1.3);
          const sc = 0.42 + phase * 2.1;
          gl.uniform1f(this.locFlat.uTint, clamp(0.46 - phase * 0.24, 0.16, 0.48));
          mat4SetTRS(this.modelMat, sx, sy, sz, sc, sc * 0.85, sc, phase * 2.2 + i);
          gl.uniformMatrix4fv(this.locFlat.uModel, false, this.modelMat);
          gl.drawArrays(gl.TRIANGLES, 0, this.meshes.smoke.vertexCount);
          this.trisDrawn += this.meshes.smoke.triCount;
        }
        if (Math.hypot(trx - camX, trz - camZ) < 110) {
          gl.uniform1f(this.locFlat.uTint, 0.94 + Math.sin(this.simTime * 8.5) * 0.16);
          this.bindFlatMesh(this.meshes.flame);
          const tfSc = 0.55 + Math.sin(this.simTime * 10.5) * 0.12;
          mat4SetTRS(this.modelMat, trx, tryY + 0.42, trz + 3.2, tfSc, tfSc * 1.55, tfSc, this.simTime * 2.8);
          gl.uniformMatrix4fv(this.locFlat.uModel, false, this.modelMat);
          gl.drawArrays(gl.TRIANGLES, 0, this.meshes.flame.vertexCount);
          this.trisDrawn += this.meshes.flame.triCount;
          // Segundo brasero encendido en el lado oeste de la aldea
          const brY2 = getTerrainHeight(trx - 5.2, trz + 3.8);
          mat4SetTRS(this.modelMat, trx - 5.2, brY2 + 0.3, trz + 3.8, tfSc * 0.65, tfSc * 1.05, tfSc * 0.65, -this.simTime * 2.4);
          gl.uniformMatrix4fv(this.locFlat.uModel, false, this.modelMat);
          gl.drawArrays(gl.TRIANGLES, 0, this.meshes.flame.vertexCount);
          this.trisDrawn += this.meshes.flame.triCount;
        }
      }
    }

    // Partículas (fuego y humo)
    for (const p of this.particles) {
      if (!p.active) continue;
      const mesh = p.kind === 1 ? this.meshes.flame : this.meshes.smoke;
      const t = p.life / p.maxLife;
      const sc = p.scale * (p.kind === 1 ? (1 - t * 0.7) : (0.7 + t * 1.6));
      gl.uniform1f(this.locFlat.uTint, p.kind === 1 ? 1.0 : clamp(0.85 - t * 0.4, 0.3, 0.85));
      mat4SetTRS(this.modelMat, p.x, p.y, p.z, sc, sc, sc, t * 2.2);
      gl.uniformMatrix4fv(this.locFlat.uModel, false, this.modelMat);
      this.bindFlatMesh(mesh);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.vertexCount);
      this.trisDrawn += mesh.triCount;
    }

    // Estrellas en el cielo nocturno centradas en la cámara (cubren todo el domo 360°)
    if (this.nightFactor > 0.08 && this.weather === "Soleado") {
      gl.useProgram(this.progStars);
      mat4SetTRS(this.modelMat, camX, camY, camZ, 1, 1, 1, 0);
      mat4Multiply(this.viewMat, this.viewProjMat, this.modelMat);
      gl.uniformMatrix4fv(this.locStars.uViewProj, false, this.viewMat);
      gl.uniform1f(this.locStars.uPointSize, q.starSize);
      gl.uniform1f(this.locStars.uAlpha, this.nightFactor);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.meshes.stars.buffer);
      if (this.locFlat.aColor >= 0) gl.disableVertexAttribArray(this.locFlat.aColor);
      gl.enableVertexAttribArray(this.locStars.aPos);
      gl.vertexAttribPointer(this.locStars.aPos, 3, gl.FLOAT, false, 12, 0);
      gl.drawArrays(gl.POINTS, 0, this.meshes.stars.vertexCount);
    }

    // Luciérnagas nocturnas en la selva (gl.POINTS)
    if (this.nightFactor > 0.3 && !isSubmerged) {
      gl.useProgram(this.progStars);
      gl.uniformMatrix4fv(this.locStars.uViewProj, false, this.viewProjMat);
      gl.uniform1f(this.locStars.uPointSize, q.starSize * 1.4);
      gl.uniform1f(this.locStars.uAlpha, (0.45 + Math.sin(this.simTime * 3.8) * 0.35) * this.nightFactor);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.meshes.fireflies.buffer);
      gl.enableVertexAttribArray(this.locStars.aPos);
      gl.vertexAttribPointer(this.locStars.aPos, 3, gl.FLOAT, false, 12, 0);
      gl.drawArrays(gl.POINTS, 0, this.meshes.fireflies.vertexCount);
    }

    // Lluvia dinámica ligera (gl.LINES — se oculta bajo techo seco: cabaña, toldo o refugio)
    if ((this.weather === "Lluvia" || this.weather === "Tormenta") && !this.shelteredNow) {
      gl.useProgram(this.progStars);
      const dropY = -((this.simTime * 16) % 10);
      mat4SetTRS(this.modelMat, camX, camY - 2 + dropY, camZ, 1, 1, 1, 0);
      mat4Multiply(this.viewMat, this.viewProjMat, this.modelMat);
      gl.uniformMatrix4fv(this.locStars.uViewProj, false, this.viewMat);
      gl.uniform1f(this.locStars.uPointSize, 1.0);
      gl.uniform1f(this.locStars.uAlpha, this.weather === "Tormenta" ? 0.72 : 0.48);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.meshes.rain.buffer);
      gl.enableVertexAttribArray(this.locStars.aPos);
      gl.vertexAttribPointer(this.locStars.aPos, 3, gl.FLOAT, false, 12, 0);
      gl.drawArrays(gl.LINES, 0, this.meshes.rain.vertexCount);
    }

    // Viewmodel en 1ª persona (OCULTO en reposo; aparece al despertar frotándose los ojos o con objeto/acción)
    const wakeT = this.wakeAnimTimer > 0 ? (1 - this.wakeAnimTimer / this.wakeAnimDuration) : -1;
    const isRubbingEyes = wakeT >= 0.14 && wakeT <= 0.62;
    const showHand = isRubbingEyes || this.handActionMode === 2 || (!this.handHidden && (this.torchLit || (this.inventory.fishingRod || 0) > 0 || (this.inventory.spear || 0) > 0 || this.handActionTimer > 0 || (this.holdingAction && this.isHoldTarget())));
    if (this.state === STATES.PLAYING && showHand) {
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(this.progFlat);
      gl.uniformMatrix4fv(this.locFlat.uViewProj, false, this.projMat);
      gl.uniform3fv(this.locFlat.uFogColor, this.fogColor);
      gl.uniform1f(this.locFlat.uFogNear, 50);
      gl.uniform1f(this.locFlat.uFogFar, 100);

      if (isRubbingEyes) {
        // Dos manos subiendo y frotándose suavemente los ojos al despertar en la arena
        const rp = (wakeT - 0.14) / 0.48;
        const lift = Math.sin(rp * Math.PI);
        const wipe = Math.sin(rp * Math.PI * 5.0) * 0.075 * lift;
        gl.uniform1f(this.locFlat.uTint, 0.90);
        // Mano derecha
        mat4SetTRS(this.modelMat, 0.24 - 0.12 * lift + wipe, -0.38 + 0.34 * lift, -0.44, 1, 1, 1, 0.35 * lift);
        gl.uniformMatrix4fv(this.locFlat.uModel, false, this.modelMat);
        this.bindFlatMesh(this.meshes.hand);
        gl.drawArrays(gl.TRIANGLES, 0, this.meshes.hand.vertexCount);
        // Mano izquierda
        mat4SetTRS(this.modelMat, -0.24 + 0.12 * lift - wipe, -0.38 + 0.34 * lift, -0.44, 1, 1, 1, -0.35 * lift);
        gl.uniformMatrix4fv(this.locFlat.uModel, false, this.modelMat);
        this.bindFlatMesh(this.meshes.hand);
        gl.drawArrays(gl.TRIANGLES, 0, this.meshes.hand.vertexCount);
      } else {

      const bobX = Math.cos(this.walkBobPhase) * 0.015;
      const bobY = Math.sin(this.walkBobPhase * 2) * 0.018;
      // Animación de agarre/recolección/fricción de la mano derecha
      let actX = 0, actY = 0, actZ = 0, actRot = 0;
      if (this.holdingAction && this.isHoldTarget()) {
        actX = Math.sin(this.simTime * 26) * 0.06;
        actY = -0.05 + Math.cos(this.simTime * 26) * 0.03;
        actZ = -0.14;
        actRot = Math.sin(this.simTime * 26) * 0.18;
      } else if (this.handActionTimer > 0 && this.handActionMode === 2) {
        const chew = Math.sin(this.simTime * 28);
        actX = -0.22;
        actY = 0.22 + chew * 0.045;
        actZ = 0.08;
        actRot = 0.22 + chew * 0.06;
      } else if (this.handActionTimer > 0) {
        const p = Math.sin((this.handActionTimer / 0.28) * Math.PI);
        actX = -0.08 * p;
        actY = 0.06 * p;
        actZ = -0.2 * p;
        actRot = 0.32 * p;
      }
      gl.uniform1f(this.locFlat.uTint, 0.92);
      mat4SetTRS(this.modelMat, 0.36 + bobX + actX, -0.34 + bobY + actY, -0.58 + actZ, 1, 1, 1, 0.14 + actRot);
      gl.uniformMatrix4fv(this.locFlat.uModel, false, this.modelMat);
      this.bindFlatMesh(this.meshes.hand);
      gl.drawArrays(gl.TRIANGLES, 0, this.meshes.hand.vertexCount);

      if (this.handActionMode === 2 && this.handActionTimer > 0) {
        // Solo la mano llevándose comida a la boca (sin superponer lanza/caña/antorcha)
      } else if (this.torchLit) {
        gl.uniform1f(this.locFlat.uTint, 0.9);
        mat4SetTRS(this.modelMat, 0.33 + bobX + actX, -0.14 + bobY + actY, -0.74 + actZ, 1, 1, 1, 0.06 + actRot * 0.6);
        gl.uniformMatrix4fv(this.locFlat.uModel, false, this.modelMat);
        this.bindFlatMesh(this.meshes.torchStick);
        gl.drawArrays(gl.TRIANGLES, 0, this.meshes.torchStick.vertexCount);

        const flScale = 0.85 + Math.sin(this.simTime * 18) * 0.2;
        gl.uniform1f(this.locFlat.uTint, 1.0);
        mat4SetTRS(this.modelMat, 0.33 + bobX + actX, 0.12 + bobY + actY, -0.74 + actZ, flScale, flScale, flScale, this.simTime * 3);
        gl.uniformMatrix4fv(this.locFlat.uModel, false, this.modelMat);
        this.bindFlatMesh(this.meshes.torchTip);
        gl.drawArrays(gl.TRIANGLES, 0, this.meshes.torchTip.vertexCount);
      } else if ((this.inventory.fishingRod || 0) > 0 && (this.inWater || this.player.z > 0.5 || (this.inventory.spear || 0) <= 0)) {
        const castSwing = this.fishingAnim > 0 ? Math.sin(this.fishingAnim * Math.PI * 2.2) * 0.24 : 0;
        const waitDip = this.fishingState === "waiting" ? -0.06 + Math.sin(this.simTime * 2.1) * 0.015 : 0;
        const biteShake = this.fishingState === "bite" ? Math.sin(this.simTime * 28) * 0.06 : 0;
        const rodTilt = 0.08 + actRot * 0.8 + castSwing + (this.fishingState === "waiting" ? 0.14 : 0) + biteShake;
        gl.uniform1f(this.locFlat.uTint, 0.94);
        mat4SetTRS(this.modelMat, 0.34 + bobX + actX, -0.24 + bobY + actY + waitDip + biteShake * 0.4, -1.02 + actZ - (this.fishingState === "waiting" ? 0.06 : 0), 1, 1, 1, rodTilt);
        gl.uniformMatrix4fv(this.locFlat.uModel, false, this.modelMat);
        this.bindFlatMesh(this.meshes.rodStick);
        gl.drawArrays(gl.TRIANGLES, 0, this.meshes.rodStick.vertexCount);
        mat4SetTRS(this.modelMat, 0.31 + bobX + actX, -0.29 + bobY + actY + waitDip, -0.74 + actZ, 1, 1, 1, rodTilt);
        gl.uniformMatrix4fv(this.locFlat.uModel, false, this.modelMat);
        this.bindFlatMesh(this.meshes.rodReel);
        gl.drawArrays(gl.TRIANGLES, 0, this.meshes.rodReel.vertexCount);
        const lineLenScale = this.fishingState === "waiting" ? 1.55 : (this.fishingState === "bite" ? 1.75 : 1.0);
        mat4SetTRS(this.modelMat, 0.4 + bobX + actX, -0.45 + bobY + actY + waitDip + biteShake * 0.5, -1.68 + actZ - (this.fishingState === "waiting" ? 0.18 : 0), 1, lineLenScale, 1, biteShake * 0.5);
        gl.uniformMatrix4fv(this.locFlat.uModel, false, this.modelMat);
        this.bindFlatMesh(this.meshes.rodLine);
        gl.drawArrays(gl.TRIANGLES, 0, this.meshes.rodLine.vertexCount);
      } else if ((this.inventory.spear || 0) > 0) {
        gl.uniform1f(this.locFlat.uTint, 0.95);
        mat4SetTRS(this.modelMat, 0.32 + bobX + actX, -0.22 + bobY + actY, -0.96 + actZ, 1, 1, 1, 0.05 + actRot);
        gl.uniformMatrix4fv(this.locFlat.uModel, false, this.modelMat);
        this.bindFlatMesh(this.meshes.spearShaft);
        gl.drawArrays(gl.TRIANGLES, 0, this.meshes.spearShaft.vertexCount);
        mat4SetTRS(this.modelMat, 0.32 + bobX + actX, -0.22 + bobY + actY, -1.56 + actZ, 1, 1, 1, 0.05 + actRot);
        gl.uniformMatrix4fv(this.locFlat.uModel, false, this.modelMat);
        this.bindFlatMesh(this.meshes.spearLash);
        gl.drawArrays(gl.TRIANGLES, 0, this.meshes.spearLash.vertexCount);
        mat4SetTRS(this.modelMat, 0.32 + bobX + actX, -0.22 + bobY + actY, -1.62 + actZ, 1, 1, 1, 0.05 + actRot);
        gl.uniformMatrix4fv(this.locFlat.uModel, false, this.modelMat);
        this.bindFlatMesh(this.meshes.spearTip);
        gl.drawArrays(gl.TRIANGLES, 0, this.meshes.spearTip.vertexCount);
      }
      }
    }
  }

  loop(ts) {
    try {
      if (!this.lastTs) this.lastTs = ts;
      const rawDt = (ts - this.lastTs) / 1000;
      this.lastTs = ts;
      const frameDt = clamp(rawDt, 0, CONFIG.maxFrameDt);

      this.accumulator += frameDt;
      while (this.accumulator >= CONFIG.fixedDt) {
        if (this.state === STATES.SHIP_PROLOGUE) this.stepShipPrologue(CONFIG.fixedDt);
        else this.step(CONFIG.fixedDt);
        this.accumulator -= CONFIG.fixedDt;
      }

      if (this.state === STATES.SHIP_PROLOGUE) this.renderShipPrologue();
      else this.render();

      if (this.showDebug) {
        this.fpsAccum += rawDt;
        this.fpsFrames++;
        if (this.fpsAccum >= 0.5) {
          this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
          this.fpsAccum = 0;
          this.fpsFrames = 0;
          this.dom.debugPanel.textContent = `${this.currentFps} FPS · ${this.trisDrawn} tris${this.hasDepthTex ? " · DT" : ""}`;
        }
      }
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      const now = performance.now();
      if (msg !== this.lastLoopErrMsg || now - this.lastLoopErrTime > 2000) {
        this.lastLoopErrMsg = msg;
        this.lastLoopErrTime = now;
        console.error("Error en loop:", err);
      }
      if (this.dom.debugPanel) {
        this.dom.debugPanel.classList.remove("hidden");
        this.dom.debugPanel.textContent = `ERR: ${msg}`;
      }
    }

    requestAnimationFrame((nextTs) => this.loop(nextTs));
  }
}

// ============================================================================
// 13. ARRANQUE Y REGISTRO DE SERVICE WORKER
// ============================================================================
window.addEventListener("DOMContentLoaded", () => {
  const game = new NaufragoGame();

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).then((reg) => {
      reg.update().catch(() => {});
    }).catch(() => {
      // Silencioso en file:// o contextos sin SW
    });
    let refreshing = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (refreshing) return;
      refreshing = true;
      if (game && game.state === STATES.PLAYING) game.scheduleSave(true);
      window.location.reload();
    });
  }
});
