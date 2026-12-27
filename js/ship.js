import { CONFIG, STATES } from "./config.js";
import { clamp, lerp, normalize3, mat4Perspective, mat4LookAt, mat4Multiply, mat4SetTRS } from "./math.js";
import { MeshBuilder } from "./mesh.js";

// ============================================================================
// PRÓLOGO JUGABLE M/V CHRISTINE (MÓDULO EXTRAÍDO)
// ============================================================================

export function buildShipMeshesView(game, gl) {
    const s = new MeshBuilder();
    const floorSteel = [0.19, 0.22, 0.25];
    const deckWood = [0.29, 0.21, 0.14];
    const wallSteel = [0.33, 0.37, 0.41];
    const wallCream = [0.64, 0.61, 0.54];
    const wallDark = [0.16, 0.19, 0.22];
    const railYellow = [0.84, 0.66, 0.14];
    const pipeRed = [0.68, 0.2, 0.18];
    const lifeboatCol = [0.88, 0.34, 0.12];

    // 1. Ala de camarotes de popa (z: 8..20, x: -7..7)
    s.box(0, 0, 14, 14.4, 0.2, 12.2, floorSteel, 0);
    s.box(0, 3.2, 14, 14.4, 0.2, 12.2, wallDark, 0);
    s.box(0, 1.6, 20.0, 14.4, 3.2, 0.28, wallSteel, 0);
    s.box(-7.0, 1.6, 14, 0.28, 3.2, 12.2, wallSteel, 0);
    s.box(7.0, 1.6, 14, 0.28, 3.2, 12.2, wallSteel, 0);
    // Pared divisoria hacia el salón (abierta en x: -1.8..1.8)
    s.box(-4.4, 1.6, 8.0, 5.2, 3.2, 0.26, wallSteel, 0);
    s.box(4.4, 1.6, 8.0, 5.2, 3.2, 0.26, wallSteel, 0);
    // Tu litera, casillero y escritorio con foto de Christine
    s.box(-5.2, 0.45, 17.5, 2.2, 0.42, 3.0, [0.34, 0.24, 0.15], 0);
    s.box(-5.2, 0.72, 17.5, 2.05, 0.2, 2.85, [0.7, 0.74, 0.78], 0);
    s.box(-5.4, 1.45, 12.2, 1.2, 2.7, 0.9, [0.26, 0.31, 0.34], 0); // casillero
    s.box(4.8, 0.85, 17.2, 2.0, 0.12, 1.2, [0.46, 0.31, 0.18], 0); // escritorio
    s.box(4.8, 1.04, 17.2, 0.4, 0.28, 0.08, [0.92, 0.86, 0.72], -0.25); // foto Christine
    // Puertas de camarotes + ojos de buey en las paredes + mamparos de privacidad
    for (const dx of [-6.82, 6.82]) {
      s.box(dx, 1.15, 10.6, 0.12, 2.15, 1.3, [0.24, 0.3, 0.34], 0);
      s.box(dx, 1.15, 14.2, 0.12, 2.15, 1.3, [0.24, 0.3, 0.34], 0);
      // Ojos de buey circulares/marcos de ventana con vidrio oscuro
      s.box(dx, 2.1, 12.4, 0.12, 0.56, 0.56, railYellow, 0);
      s.box(dx + (dx < 0 ? 0.04 : -0.04), 2.1, 12.4, 0.06, 0.38, 0.38, [0.06, 0.1, 0.14], 0);
      s.box(dx, 2.1, 16.5, 0.12, 0.56, 0.56, railYellow, 0);
      s.box(dx + (dx < 0 ? 0.04 : -0.04), 2.1, 16.5, 0.06, 0.38, 0.38, [0.06, 0.1, 0.14], 0);
    }
    // Mamparo interno que da privacidad real a tu camarote (abertura lateral en x: 1.5..4.5)
    s.box(-2.4, 1.6, 13.5, 9.0, 3.2, 0.24, wallCream, 0);
    s.box(5.6, 1.6, 13.5, 2.8, 3.2, 0.24, wallCream, 0);
    // Paneles/vigas verticales en paredes para romper lo plano
    for (let pz = -6; pz <= 18; pz += 4) {
      s.box(-6.86, 1.6, pz, 0.16, 3.2, 0.24, wallDark, 0);
      if (pz < -3 || pz > 5) s.box(6.86, 1.6, pz, 0.16, 3.2, 0.24, wallDark, 0);
    }
    // Franjas de zócalo en paredes
    s.box(-6.85, 0.22, 14, 0.16, 0.44, 12.0, wallDark, 0);
    s.box(6.85, 0.22, 14, 0.16, 0.44, 12.0, wallDark, 0);
    s.box(0, 3.02, 15.0, 1.2, 0.08, 0.3, [1.0, 0.86, 0.56], 0);
    s.box(0, 3.02, 10.5, 1.2, 0.08, 0.3, [1.0, 0.42, 0.28], 0);

    // Escaleras reales con pasamanos bajando hacia la sala de máquinas / bodega (x: 6.2..8.6)
    for (let st = 0; st < 6; st++) {
      s.box(6.3 + st * 0.42, 0.12 - st * 0.11, 0.5, 0.44, 0.12, 2.8, [0.3, 0.33, 0.36], 0);
    }
    s.box(7.4, 0.9, -0.95, 2.8, 0.1, 0.1, railYellow, 0);
    s.box(7.4, 0.9, 1.95, 2.8, 0.1, 0.1, railYellow, 0);

    // 2. Salón / Comedor y Enfermería (z: -8..8, x: -7..7)
    s.box(0, 0, 0, 14.4, 0.2, 16.2, floorSteel, 0);
    s.box(0, 3.2, 0, 14.4, 0.2, 16.2, wallDark, 0);
    s.box(-7.0, 1.6, 0, 0.28, 3.2, 16.2, wallCream, 0);
    // Pared derecha con vano amplio hacia la sala de máquinas / bodega (z: -3..4)
    s.box(7.0, 1.6, -5.5, 0.28, 3.2, 5.2, wallCream, 0);
    s.box(7.0, 1.6, 6.0, 0.28, 3.2, 4.2, wallCream, 0);
    // Mesas de comedor ancladas + zona médica (cruz roja)
    for (const tz of [4.2, -1.5]) {
      s.box(-3.6, 0.78, tz, 2.8, 0.12, 1.4, [0.46, 0.34, 0.22], 0);
      s.box(-3.6, 0.4, tz, 0.28, 0.78, 0.28, [0.22, 0.24, 0.26], 0);
    }
    s.box(-5.6, 0.55, -5.4, 1.2, 0.9, 2.4, [0.84, 0.86, 0.88], 0); // camilla médica
    s.box(-6.8, 1.75, -5.4, 0.12, 0.72, 0.72, [0.92, 0.92, 0.94], 0); // botiquín
    s.box(-6.72, 1.75, -5.4, 0.06, 0.48, 0.16, pipeRed, 0);
    s.box(-6.72, 1.75, -5.4, 0.06, 0.16, 0.48, pipeRed, 0);
    // Tuberías en el techo
    s.box(-1.6, 2.95, 0, 0.18, 0.18, 15.8, pipeRed, 0);
    s.box(1.6, 2.95, 0, 0.18, 0.18, 15.8, railYellow, 0);
    // Luz de emergencia cálida/roja
    s.box(0, 3.04, 3.0, 1.0, 0.08, 0.25, [1.0, 0.82, 0.5], 0);
    s.box(0, 3.04, -4.5, 1.0, 0.08, 0.25, [1.0, 0.36, 0.24], 0);

    // 3. Sala de Máquinas y Bodega (x: 7..17, z: -6..7)
    s.box(12.0, 0, 0.5, 10.2, 0.2, 13.2, floorSteel, 0);
    s.box(12.0, 3.4, 0.5, 10.2, 0.2, 13.2, wallDark, 0);
    s.box(17.0, 1.7, 0.5, 0.28, 3.4, 13.2, wallSteel, 0);
    s.box(12.0, 1.7, -6.0, 10.2, 3.4, 0.28, wallSteel, 0);
    s.box(12.0, 1.7, 7.0, 10.2, 3.4, 0.28, wallSteel, 0);
    // Motor diésel principal + cajas de carga + barriles
    s.box(13.6, 1.15, 2.6, 3.8, 2.2, 2.6, [0.24, 0.32, 0.34], 0);
    s.box(13.6, 2.45, 2.6, 3.4, 0.5, 1.8, railYellow, 0);
    s.box(10.8, 0.72, -3.5, 1.8, 1.35, 1.6, [0.46, 0.33, 0.2], 0.12);
    s.box(14.2, 0.65, -3.8, 1.5, 1.2, 1.5, [0.42, 0.3, 0.18], -0.18);
    s.cylinder(9.2, 0.1, 4.6, 0.42, 0.42, 1.2, 6, pipeRed);
    s.cylinder(10.3, 0.1, 4.9, 0.42, 0.42, 1.2, 6, [0.2, 0.46, 0.68]);

    // 4. Gran cubierta exterior de proa y Puente de mando (z: -31..-8, x: -9.5..9.5)
    s.box(0, 0, -19.5, 19.2, 0.24, 23.2, deckWood, 0);
    // Pared frontal del bloque interior con vano al exterior (x: -1.8..1.8)
    s.box(-4.4, 1.6, -8.0, 5.2, 3.2, 0.28, wallSteel, 0);
    s.box(4.4, 1.6, -8.0, 5.2, 3.2, 0.28, wallSteel, 0);
    // Barandillas perimetrales
    s.box(-9.5, 0.75, -19.5, 0.26, 1.3, 23.2, railYellow, 0);
    s.box(9.5, 0.75, -19.5, 0.26, 1.3, 23.2, railYellow, 0);
    s.box(0, 0.75, -31.0, 19.2, 1.3, 0.26, railYellow, 0);
    // Botes salvavidas naranjas colgados a ambos lados
    s.box(-10.4, 2.1, -13.5, 1.8, 1.4, 5.2, lifeboatCol, 0);
    s.box(10.4, 2.1, -13.5, 1.8, 1.4, 5.2, lifeboatCol, 0);
    // Dos mástiles / grúas altos
    s.cylinder(-6.2, 0.1, -24.5, 0.34, 0.22, 13.5, 6, railYellow);
    s.cylinder(6.2, 0.1, -24.5, 0.34, 0.22, 13.5, 6, railYellow);
    s.box(0, 10.6, -24.5, 12.8, 0.32, 0.32, wallSteel, 0);
    // Consola de mando, radar verde y Radio VHF
    s.box(0, 0.7, -23.5, 5.6, 1.2, 1.2, [0.22, 0.26, 0.3], 0);
    s.box(0, 1.48, -23.5, 0.9, 0.42, 0.48, [0.14, 0.17, 0.2], 0); // Radio VHF
    s.box(0, 1.5, -23.24, 0.24, 0.14, 0.06, [0.22, 0.96, 0.68], 0); // pantalla VHF
    s.box(-1.6, 1.48, -23.5, 0.7, 0.42, 0.42, [0.12, 0.16, 0.18], 0); // radar
    s.box(-1.6, 1.5, -23.28, 0.36, 0.26, 0.06, [0.26, 0.88, 0.42], 0);

    // Mar negro tormentoso rodeando el barco
    const ocean = new MeshBuilder();
    for (let ix = -3; ix < 3; ix++) {
      for (let iz = -4; iz < 2; iz++) {
        const x0 = ix * 28, z0 = iz * 28;
        ocean.quad([x0, -2.4, z0], [x0 + 28, -2.4, z0], [x0 + 28, -2.4, z0 + 28], [x0, -2.4, z0 + 28], [0.05, 0.14, 0.2]);
      }
    }

    // Baterías de reserva en bodega (destacan con color amarillo/rojo)
    const bat = new MeshBuilder();
    bat.box(10.8, 1.62, -3.5, 0.72, 0.46, 0.44, [0.95, 0.74, 0.12], 0.1);
    bat.box(10.62, 1.9, -3.5, 0.12, 0.1, 0.12, [0.9, 0.2, 0.18], 0);
    bat.box(10.98, 1.9, -3.5, 0.12, 0.1, 0.12, [0.18, 0.2, 0.22], 0);

    // NPC articulado con skin real (piernas separadas, botas, torso, chaleco/uniforme, brazos, ojos y pelo/casco)
    const buildNpc = (shirtCol, pantsCol, skinCol, hairCol, hatCol, vestCol) => {
      const n = new MeshBuilder();
      // Piernas separadas + botas oscuras
      n.box(-0.13, 0.46, 0, 0.17, 0.76, 0.19, pantsCol, 0);
      n.box(0.13, 0.46, 0, 0.17, 0.76, 0.19, pantsCol, 0);
      n.box(-0.13, 0.08, 0.04, 0.18, 0.15, 0.26, [0.1, 0.1, 0.11], 0);
      n.box(0.13, 0.08, 0.04, 0.18, 0.15, 0.26, [0.1, 0.1, 0.11], 0);
      // Torso + chaleco salvavidas opcional
      n.box(0, 1.15, 0, 0.48, 0.64, 0.28, shirtCol, 0);
      if (vestCol) {
        n.box(0, 1.18, 0.01, 0.52, 0.46, 0.34, vestCol, 0);
      }
      // Dos brazos ligeramente separados y flexionados
      n.box(-0.33, 1.14, 0.06, 0.14, 0.56, 0.15, shirtCol, 0.12);
      n.box(0.33, 1.14, 0.06, 0.14, 0.56, 0.15, shirtCol, -0.12);
      n.box(-0.33, 0.84, 0.12, 0.11, 0.12, 0.12, skinCol, 0);
      n.box(0.33, 0.84, 0.12, 0.11, 0.12, 0.12, skinCol, 0);
      // Cuello + cabeza + ojos + pelo / casco / gorra
      n.box(0, 1.52, 0, 0.14, 0.1, 0.14, skinCol, 0);
      n.box(0, 1.72, 0, 0.3, 0.32, 0.28, skinCol, 0);
      n.box(-0.07, 1.74, 0.145, 0.045, 0.045, 0.02, [0.1, 0.1, 0.12], 0);
      n.box(0.07, 1.74, 0.145, 0.045, 0.045, 0.02, [0.1, 0.1, 0.12], 0);
      n.box(0, 1.88, -0.02, 0.32, 0.1, 0.31, hairCol, 0);
      if (hatCol) {
        n.box(0, 1.94, 0.04, 0.36, 0.12, 0.36, hatCol, 0);
      }
      return n.upload(gl);
    };

    const models = {
      captain: buildNpc([0.12, 0.17, 0.27], [0.1, 0.13, 0.2], [0.8, 0.63, 0.48], [0.36, 0.34, 0.32], [0.95, 0.95, 0.97], null),
      officer: buildNpc([0.18, 0.28, 0.42], [0.12, 0.16, 0.22], [0.76, 0.56, 0.4], [0.16, 0.12, 0.1], [0.16, 0.24, 0.38], null),
      engineer: buildNpc([0.28, 0.44, 0.36], [0.18, 0.2, 0.22], [0.72, 0.52, 0.36], [0.22, 0.16, 0.11], [0.94, 0.78, 0.14], null),
      medic: buildNpc([0.86, 0.88, 0.9], [0.2, 0.26, 0.32], [0.84, 0.66, 0.52], [0.28, 0.18, 0.12], null, null),
      crew: buildNpc([0.26, 0.46, 0.62], [0.15, 0.19, 0.25], [0.68, 0.48, 0.34], [0.12, 0.1, 0.09], null, [0.92, 0.38, 0.12]),
      passenger: buildNpc([0.58, 0.34, 0.36], [0.2, 0.22, 0.26], [0.82, 0.62, 0.46], [0.42, 0.28, 0.16], null, [0.94, 0.42, 0.14])
    };

    // Puerta abatible privada de tu camarote (bisagra en x=2.1, z=13.5)
    const cabinRoomDoor = new MeshBuilder();
    cabinRoomDoor.box(0.95, 1.18, 0, 1.88, 2.35, 0.12, [0.38, 0.28, 0.19], 0);
    cabinRoomDoor.box(1.65, 1.12, 0.09, 0.1, 0.1, 0.08, railYellow, 0); // picaporte

    // 18 personas a bordo (Capitán y oficiales mirando la PROA/TIMÓN, tripulación en patrulla viva)
    game.shipNpcs = [
      { id: "lucas", name: "Lucas (Marinero)", m: "crew", x: -2.4, z: 10.6, baseX: -2.4, baseZ: 10.6, patrolZ: 1.8, speed: 1.1, rot: 0.3, line: "¡Al fin despiertas! El capitán está arriba en cubierta, los motores se apagaron." },
      { id: "sofia", name: "Sofía (Pasajera)", m: "passenger", x: 3.1, z: 11.4, rot: -1.8, line: "Nos dijeron que nos pusiéramos los chalecos salvavidas… tengo mucho miedo." },
      { id: "diego", name: "Diego (Ayudante)", m: "engineer", x: -4.2, z: 6.1, baseX: -4.2, baseZ: 6.1, patrolZ: 2.2, speed: 0.9, rot: 0.6, line: "Las puertas de popa ya están aseguradas. ¡Cuidado con los golpes!" },
      { id: "valeria", name: "Valeria (Pasajera)", m: "passenger", x: -2.2, z: 4.5, rot: 1.5, line: "¿De verdad vamos a salir de esta tormenta?" },
      { id: "elena", name: "Elena (Ingeniera jefe)", m: "engineer", x: 4.8, z: 1.8, baseX: 4.8, baseZ: 1.8, patrolZ: 2.6, speed: 1.15, rot: -1.5, line: "La sala de máquinas se inundó parcial. Baja por las escaleras de la derecha por las baterías." },
      { id: "mateo", name: "Mateo (Médico)", m: "medic", x: -4.5, z: -4.2, rot: 1.1, line: "Tengo vendajes listos. Si nos separamos, busca agua dulce y mantente caliente." },
      { id: "carlos", name: "Carlos (Pasajero)", m: "passenger", x: 2.1, z: -4.8, rot: -0.7, line: "Nunca había sentido un barco inclinarse tanto…" },
      { id: "tomas", name: "Tomás (Mecánico)", m: "engineer", x: 11.6, z: 1.2, rot: Math.PI * 0.5, line: "¡El diésel principal está muerto! Coge las baterías amarillas de la caja de la esquina." },
      { id: "andres", name: "Andrés (Estibador)", m: "crew", x: 13.8, z: -2.4, baseX: 13.8, baseZ: -2.4, patrolX: 1.6, speed: 0.85, rot: Math.PI, line: "Estoy amarrando las cajas antes de que nos aplasten con el oleaje." },
      { id: "marcos", name: "Marcos (Vigilante)", m: "officer", x: -5.4, z: -12.5, rot: Math.PI, line: "¡Visibilidad cero! ¡Agárrate a la baranda!" },
      { id: "camila", name: "Camila (Oficial)", m: "officer", x: 5.2, z: -13.2, rot: Math.PI, line: "Los botes salvavidas están listos por si hay orden de abandono." },
      { id: "jorge", name: "Jorge (Marinero)", m: "crew", x: -7.6, z: -18.8, baseX: -7.6, baseZ: -18.8, patrolZ: 2.8, speed: 1.25, rot: Math.PI, line: "¡Llevamos el agua por encima de la borda!" },
      { id: "ines", name: "Inés (Pasajera)", m: "passenger", x: 7.2, z: -17.4, rot: -Math.PI * 0.75, line: "¡Ayuda! ¿Por qué no funciona la radio?" },
      { id: "rafa", name: "Rafael (Contramaestre)", m: "officer", x: 3.4, z: -21.8, rot: Math.PI, line: "¡El capitán te espera en la consola central!" },
      { id: "nora", name: "Nora (Radio operadora)", m: "officer", x: 1.8, z: -22.2, rot: Math.PI, line: "En cuanto conectes las baterías podrás transmitir el Mayday." },
      { id: "pablo", name: "Pablo (Marinero)", m: "crew", x: -4.2, z: -22.0, rot: Math.PI, line: "El radar marca un arrecife enorme a menos de dos millas." },
      { id: "clara", name: "Clara (Enfermera)", m: "medic", x: -5.8, z: 2.2, rot: 0.8, line: "Ya repartimos casi todo el botiquín de emergencia." },
      { id: "capitan", name: "Capitán", m: "captain", x: -1.8, z: -22.2, rot: Math.PI, line: "" }
    ];
    game.shipDoorOpen = false;
    game.shipDoorAngle = 0;

    return {
      env: s.upload(gl),
      ocean: ocean.upload(gl),
      batteries: bat.upload(gl),
      roomDoor: cabinRoomDoor.upload(gl),
      models
    };
  }


export function startShipPrologueView(game) {
    if (game.typewriterTimer) {
      clearInterval(game.typewriterTimer);
      game.typewriterTimer = null;
    }
    game.state = STATES.SHIP_PROLOGUE;
    game.shipStep = 0;
    game.shipHasBatteries = false;
    game.shipCrashTimer = 0;
    game.player.x = -1.6;
    game.player.z = 16.5;
    game.player.yaw = 0;
    game.player.pitch = -0.04;
    game.dom.prologue.classList.add("hidden");
    game.dom.hud.classList.add("hidden");
    game.dom.shipHud.classList.remove("hidden");
    if (game.dom.btnShipQuality) game.dom.btnShipQuality.textContent = CONFIG.quality[game.quality].label;
    game.dom.shipObjective.textContent = "Recorre el barco y habla con el Capitán en cubierta (proa)";
    game.dom.touchControls.classList.toggle("hidden", !game.touchMode);
    game.audio.setStormLevel(0.28);
    game.showShipDialogue("TÚ (" + (game.playerName || "Náufrago") + ")", "Algo golpeó el casco del M/V Christine… Debo subir con el Capitán.", 5.0);
  }

export function showShipDialogueView(game, speaker, text, duration = 5.0) {
    if (!game.dom.shipDialogue) return;
    game.dom.shipSpeaker.textContent = speaker;
    game.dom.shipText.textContent = text;
    game.dom.shipDialogue.classList.remove("hidden");
    game.shipDialogueTimer = duration;
  }

export function getShipPromptView(game) {
    const px = game.player.x, pz = game.player.z;
    if (Math.hypot(px - 3.1, pz - 13.5) < 2.6) return game.shipDoorOpen ? "[E] Cerrar puerta del camarote" : "[E] Abrir puerta del camarote";
    if (Math.hypot(px - 4.8, pz - 17.2) < 2.8) return "[E] Examinar foto de Christine";
    if (!game.shipHasBatteries && Math.hypot(px - 10.8, pz + 3.5) < 3.2) return "[E] Recoger baterías de reserva";
    if (Math.hypot(px - 0, pz + 23.5) < 3.2) {
      if (game.shipStep < 2) return "[E] Revisar Radio VHF (sin energía)";
      if (game.shipStep === 2) return "[E] Conectar baterías y enviar Mayday";
    }
    for (const npc of game.shipNpcs) {
      if (Math.hypot(px - npc.x, pz - npc.z) < 2.9) return `[E] Hablar con ${npc.name}`;
    }
    return "";
  }

export function shipInteractView(game) {
    const px = game.player.x, pz = game.player.z;
    if (Math.hypot(px - 3.1, pz - 13.5) < 2.6) {
      game.shipDoorOpen = !game.shipDoorOpen;
      game.audio.playStep();
      return;
    }
    if (Math.hypot(px - 4.8, pz - 17.2) < 2.8) {
      game.showShipDialogue("Foto en el escritorio", "«Christine — esposa del capitán». El barco lleva su nombre.", 4.5);
      return;
    }
    if (!game.shipHasBatteries && Math.hypot(px - 10.8, pz + 3.5) < 3.2) {
      game.shipHasBatteries = true;
      game.shipStep = 2;
      game.audio.playPickup(true);
      game.dom.shipObjective.textContent = "Regresa al puente de proa y envía el Mayday en la Radio VHF";
      game.showShipDialogue("TÚ", "Tengo las baterías de reserva. ¡De vuelta al puente!", 4.2);
      return;
    }
    if (Math.hypot(px - 0, pz + 23.5) < 3.2) {
      if (game.shipStep < 2) {
        game.showShipDialogue("Radio VHF", "Sin energía. Busca las baterías amarillas en la sala de máquinas / bodega derecha.", 4.5);
      } else if (game.shipStep === 2) {
        game.shipStep = 3;
        game.audio.playThunder();
        game.lightningFlash = 0.85;
        game.dom.shipObjective.textContent = "¡La tormenta arrecia! Regresa hacia popa / tu camarote";
        game.showShipDialogue("Radio VHF", "«Mayday, Mayday… aquí el M/V Christine… motor muerto…»", 5.5);
      }
      return;
    }
    for (const npc of game.shipNpcs) {
      if (Math.hypot(px - npc.x, pz - npc.z) < 2.9) {
        if (npc.id === "capitan") {
          if (game.shipStep === 0) {
            game.shipStep = 1;
            game.dom.shipObjective.textContent = "Ve a la sala de máquinas / bodega derecha por las baterías";
            game.showShipDialogue("Capitán", `¡${game.playerName || "Muchacho"}, el motor murió! Ve a la sala de máquinas por las baterías amarillas y activa la radio.`, 6.0);
          } else if (game.shipStep === 1) {
            game.showShipDialogue("Capitán", "¡Rápido, la bodega está entrando por el salón, a la derecha!", 4.0);
          } else if (game.shipStep === 2) {
            game.showShipDialogue("Capitán", "¡Conéctalas ya en la Radio VHF!", 4.0);
          } else {
            game.showShipDialogue("Capitán", "¡Viene una ola negra gigante! ¡Corre hacia popa por los chalecos!", 4.8);
          }
        } else {
          game.showShipDialogue(npc.name, npc.line, 4.8);
        }
        return;
      }
    }
  }

export function stepShipPrologueView(game, dt) {
    game.simTime += dt;
    if (game.shipDialogueTimer > 0) {
      game.shipDialogueTimer -= dt;
      if (game.shipDialogueTimer <= 0 && game.dom.shipDialogue) {
        game.dom.shipDialogue.classList.add("hidden");
      }
    }
    if (game.lightningFlash > 0) {
      game.lightningFlash = Math.max(0, game.lightningFlash - dt * 2.2);
      if (game.dom.lightningFlash) game.dom.lightningFlash.style.opacity = game.lightningFlash.toFixed(2);
    }
    game.lightningTimer -= dt;
    // Patrulla viva de tripulantes y rotación de puerta del camarote
    game.shipDoorAngle = lerp(game.shipDoorAngle, game.shipDoorOpen ? -1.42 : 0, clamp(dt * 7, 0, 1));
    for (let i = 0; i < game.shipNpcs.length; i++) {
      const npc = game.shipNpcs[i];
      if (npc.patrolZ) {
        const w = Math.sin(game.simTime * npc.speed + i);
        npc.z = npc.baseZ + w * npc.patrolZ;
        npc.rot = Math.cos(game.simTime * npc.speed + i) >= 0 ? 0 : Math.PI;
      } else if (npc.patrolX) {
        const w = Math.sin(game.simTime * npc.speed + i);
        npc.x = npc.baseX + w * npc.patrolX;
        npc.rot = Math.cos(game.simTime * npc.speed + i) >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      }
    }

    if (game.lightningTimer <= 0) {
      game.lightningTimer = game.shipStep >= 3 ? (2.2 + Math.random() * 2.5) : (5.5 + Math.random() * 5.0);
      game.lightningFlash = 0.72;
      game.audio.playThunder();
    }

    let mx = game.joyVec.x, mz = game.joyVec.y;
    if (game.keys.has("KeyW") || game.keys.has("ArrowUp")) mz -= 1;
    if (game.keys.has("KeyS") || game.keys.has("ArrowDown")) mz += 1;
    if (game.keys.has("KeyA") || game.keys.has("ArrowLeft")) mx -= 1;
    if (game.keys.has("KeyD") || game.keys.has("ArrowRight")) mx += 1;
    const mag = Math.hypot(mx, mz);
    if (mag > 0.01) {
      mx /= Math.max(1, mag); mz /= Math.max(1, mag);
      const s = Math.sin(game.player.yaw), c = Math.cos(game.player.yaw);
      const nx = game.player.x + (mx * c + mz * s) * 5.0 * dt;
      const nz = game.player.z + (-mx * s + mz * c) * 5.0 * dt;
      // Límites coherentes del buque M/V Christine (52 x 18 m)
      const inAft = nz >= 7.6 && nz <= 19.3 && nx >= -6.3 && nx <= 6.3;
      const inDoorAft = nz >= 7.2 && nz <= 8.8 && Math.abs(nx) <= 1.6;
      const inHall = nz >= -8.4 && nz <= 8.0 && nx >= -6.3 && nx <= 6.3;
      const inHoldDoor = nx >= 6.0 && nx <= 7.8 && nz >= -2.6 && nz <= 3.6;
      const inHold = nx >= 6.8 && nx <= 16.3 && nz >= -5.3 && nz <= 6.3;
      const inDoorDeck = nz >= -9.0 && nz <= -7.2 && Math.abs(nx) <= 1.6;
      const inDeck = nz >= -30.2 && nz <= -7.9 && nx >= -8.8 && nx <= 8.8;
      if (inAft || inDoorAft || inHall || inHoldDoor || inHold || inDoorDeck || inDeck) {
        game.player.x = nx;
        game.player.z = nz;
      }
      game.stepTimer += dt;
      if (game.stepTimer >= 0.42) { game.stepTimer = 0; game.audio.playStep(); }
    }

    if (game.dom.shipPrompt) {
      const pTxt = game.getShipPrompt();
      if (pTxt) {
        game.dom.shipPrompt.textContent = pTxt;
        game.dom.shipPrompt.classList.remove("hidden");
      } else {
        game.dom.shipPrompt.classList.add("hidden");
      }
    }

    if (game.shipStep === 3 && game.player.z > 8.6) {
      game.shipStep = 4;
      game.shipCrashTimer = 3.4;
      game.lightningFlash = 1.0;
      if (game.keys && game.keys.clear) game.keys.clear();
      game.audio.playThunder();
      game.showShipDialogue("Capitán", "¡OLÓN DE PROA! ¡TODOS SUJÉTENSE—!", 3.2);
    }
    if (game.shipStep === 4) {
      game.shipCrashTimer -= dt;
      if (game.dom.lightningFlash) {
        const prog = clamp(1 - game.shipCrashTimer / 3.4, 0, 1);
        game.dom.lightningFlash.style.opacity = String(prog > 0.72 ? 1.0 : Math.max(game.lightningFlash * 0.75, prog * 0.9));
      }
      if (game.shipCrashTimer <= 0) {
        game.shipStep = 0;
        game.shipCrashTimer = 0;
        game.lightningFlash = 0;
        game.accumulator = 0;
        game.dom.shipHud.classList.add("hidden");
        if (game.dom.lightningFlash) game.dom.lightningFlash.style.opacity = "0";
        game.shouldBlinkOnWake = true;
        try {
          if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
          game.startNewGame();
        } catch (err) {
          console.error("Error al iniciar isla tras prólogo:", err);
          game.state = STATES.PLAYING;
          game.dom.hud.classList.remove("hidden");
          game.showToast("Error al pasar a la isla: revisa la consola (F12).");
        }
      }
    }
  }

export function renderShipPrologueView(game) {
    const gl = game.gl;
    const fl = game.lightningFlash;
    gl.clearColor(0.03 + fl * 0.55, 0.06 + fl * 0.6, 0.11 + fl * 0.68, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const sway = Math.sin(game.simTime * 1.45) * 0.09 + (game.shipStep >= 3 ? Math.sin(game.simTime * 3.1) * 0.09 : 0);
    // Descenso de nivel al bajar las escaleras hacia la sala de máquinas
    const holdDrop = game.player.x > 6.5 ? clamp((game.player.x - 6.5) * 0.25, 0, 0.55) : 0;
    const camX = game.player.x + sway;
    const camY = 1.65 - holdDrop + Math.sin(game.simTime * 1.9) * 0.05;
    const camZ = game.player.z;
    const cp = Math.cos(game.player.pitch);
    const lookX = camX - Math.sin(game.player.yaw) * cp * 8;
    const lookY = camY + Math.sin(game.player.pitch) * 8 + sway * 0.6;
    const lookZ = camZ - Math.cos(game.player.yaw) * cp * 8;

    mat4LookAt(game.viewMat, camX, camY, camZ, lookX, lookY, lookZ);
    mat4Multiply(game.viewProjMat, game.projMat, game.viewMat);

    // Base ortonormal para cielo FBM tormentoso
    normalize3(game.camFwdVec, lookX - camX, lookY - camY, lookZ - camZ);
    normalize3(game.camRightVec, -game.camFwdVec[2], 0, game.camFwdVec[0]);
    normalize3(
      game.camUpVec,
      game.camRightVec[1] * game.camFwdVec[2] - game.camRightVec[2] * game.camFwdVec[1],
      game.camRightVec[2] * game.camFwdVec[0] - game.camRightVec[0] * game.camFwdVec[2],
      game.camRightVec[0] * game.camFwdVec[1] - game.camRightVec[1] * game.camFwdVec[0]
    );

    const q = CONFIG.quality[game.quality] || CONFIG.quality.normal;
    if (game.player.z < -7.5) {
      gl.depthMask(false);
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(game.progSky);
      gl.uniform3fv(game.locSky.uCamFwd, game.camFwdVec);
      gl.uniform3fv(game.locSky.uCamRight, game.camRightVec);
      gl.uniform3fv(game.locSky.uCamUp, game.camUpVec);
      gl.uniform1f(game.locSky.uTanHalfFov, Math.tan((game.currentFov || CONFIG.fovRad) * 0.5));
      gl.uniform1f(game.locSky.uAspect, game.canvas.width / Math.max(1, game.canvas.height));
      gl.uniform3f(game.locSky.uSunDir, 0.2, 0.45, -0.8);
      gl.uniform3f(game.locSky.uSkyZenith, 0.03 + fl * 0.4, 0.05 + fl * 0.45, 0.09 + fl * 0.55);
      gl.uniform3f(game.locSky.uSkyHorizon, 0.08 + fl * 0.5, 0.11 + fl * 0.55, 0.16 + fl * 0.65);
      gl.uniform3f(game.locSky.uSunGlowColor, 0.7, 0.82, 1.0);
      gl.uniform1f(game.locSky.uSunVis, fl * 0.8);
      gl.uniform1f(game.locSky.uSkyFX, Math.max(0.5, q.skyFX));
      gl.uniform1f(game.locSky.uTime, game.simTime * 2.2);
      gl.bindBuffer(gl.ARRAY_BUFFER, game.meshes.skyQuad.buffer);
      if (game.locLit.aNormal >= 0) gl.disableVertexAttribArray(game.locLit.aNormal);
      if (game.locLit.aColor >= 0) gl.disableVertexAttribArray(game.locLit.aColor);
      gl.enableVertexAttribArray(game.locSky.aPos);
      gl.vertexAttribPointer(game.locSky.aPos, 2, gl.FLOAT, false, 8, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, game.meshes.skyQuad.vertexCount);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
    }

    gl.useProgram(game.progLit);
    gl.uniformMatrix4fv(game.locLit.uViewProj, false, game.viewProjMat);
    gl.uniformMatrix4fv(game.locLit.uModel, false, game.identityMat);
    gl.uniform1f(game.locLit.uTime, game.simTime);
    gl.uniform1f(game.locLit.uWindStrength, 0.0);
    gl.uniform3f(game.locLit.uSunDir, 0.25, 0.82, 0.42);
    gl.uniform3f(game.locLit.uSunColor, 0.42 + fl * 1.1, 0.46 + fl * 1.1, 0.54 + fl * 1.15);
    gl.uniform3f(game.locLit.uHemiSky, 0.48 + fl * 0.5, 0.52 + fl * 0.5, 0.6 + fl * 0.55);
    gl.uniform3f(game.locLit.uHemiGround, 0.28, 0.25, 0.22);
    gl.uniform3f(game.locLit.uFirePos, 0, 2.8, 13.0);
    gl.uniform1f(game.locLit.uFireIntensity, 0.95);
    gl.uniform3f(game.locLit.uTorchPos, 10.8, 2.6, -3.5);
    gl.uniform1f(game.locLit.uTorchIntensity, game.shipHasBatteries ? 0.25 : 0.9);
    gl.uniform3f(game.locLit.uCamPos, camX, camY, camZ);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, game.detailTex);
    gl.uniform1i(game.locLit.uDetailTex, 0);
    gl.uniform1f(game.locLit.uDetailStrength, Math.max(0.7, q.detail));
    gl.uniform1f(game.locLit.uUltraFX, 0.0);
    gl.uniform3f(game.locLit.uFogColor, 0.06 + fl * 0.45, 0.09 + fl * 0.5, 0.14 + fl * 0.58);
    gl.uniform1f(game.locLit.uFogNear, 12.0);
    gl.uniform1f(game.locLit.uFogFar, 56.0);

    game.bindLitMesh(game.shipMeshes.env);
    gl.drawArrays(gl.TRIANGLES, 0, game.shipMeshes.env.vertexCount);

    // Puerta abatible privada de tu camarote
    game.bindLitMesh(game.shipMeshes.roomDoor);
    mat4SetTRS(game.modelMat, 2.1, 0, 13.5, 1, 1, 1, game.shipDoorAngle);
    gl.uniformMatrix4fv(game.locLit.uModel, false, game.modelMat);
    gl.drawArrays(gl.TRIANGLES, 0, game.shipMeshes.roomDoor.vertexCount);
    gl.uniformMatrix4fv(game.locLit.uModel, false, game.identityMat);

    game.bindLitMesh(game.shipMeshes.ocean);
    gl.drawArrays(gl.TRIANGLES, 0, game.shipMeshes.ocean.vertexCount);

    if (!game.shipHasBatteries) {
      game.bindLitMesh(game.shipMeshes.batteries);
      gl.drawArrays(gl.TRIANGLES, 0, game.shipMeshes.batteries.vertexCount);
    }

    for (let i = 0; i < game.shipNpcs.length; i++) {
      const npc = game.shipNpcs[i];
      const m = game.shipMeshes.models[npc.m] || game.shipMeshes.models.crew;
      game.bindLitMesh(m);
      const bob = Math.sin(game.simTime * 2.8 + i * 1.1) * 0.03;
      const swayRot = Math.sin(game.simTime * 1.7 + i * 0.8) * 0.08;
      mat4SetTRS(game.modelMat, npc.x, 0.1 + bob, npc.z, 1, 1, 1, npc.rot + swayRot);
      gl.uniformMatrix4fv(game.locLit.uModel, false, game.modelMat);
      gl.drawArrays(gl.TRIANGLES, 0, m.vertexCount);
    }

    if (game.player.z < -7.5) {
      gl.useProgram(game.progStars);
      const dropY = -((game.simTime * 19) % 10);
      mat4SetTRS(game.modelMat, camX, camY - 2 + dropY, camZ, 1, 1, 1, 0);
      mat4Multiply(game.viewMat, game.viewProjMat, game.modelMat);
      gl.uniformMatrix4fv(game.locStars.uViewProj, false, game.viewMat);
      gl.uniform1f(game.locStars.uPointSize, 1.0);
      gl.uniform1f(game.locStars.uAlpha, 0.78);
      gl.bindBuffer(gl.ARRAY_BUFFER, game.meshes.rain.buffer);
      if (game.locLit.aNormal >= 0) gl.disableVertexAttribArray(game.locLit.aNormal);
      if (game.locLit.aColor >= 0) gl.disableVertexAttribArray(game.locLit.aColor);
      gl.enableVertexAttribArray(game.locStars.aPos);
      gl.vertexAttribPointer(game.locStars.aPos, 3, gl.FLOAT, false, 12, 0);
      gl.drawArrays(gl.LINES, 0, game.meshes.rain.vertexCount);
    }
  }