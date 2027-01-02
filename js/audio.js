import { clamp } from "./math.js";

// 6. AUDIO PROCEDURAL (WEB AUDIO API, 0 ARCHIVOS EXTERNOS)
// ============================================================================
export class ProceduralAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.volume = 1.0;
    this.initialized = false;
    this.oceanGain = null;
    this.fireGain = null;
    this.stormGain = null;
    this.windGain = null;
    this.surfGain = null;
    this.roofRainGain = null;
    this.tribeDroneGain = null;
    this.shoreSurfTimer = 2.4;
    this.noiseBuf = null;
    this.whiteNoiseBuf = null;
  }

  unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.95 * this.volume;
      if (typeof this.ctx.createDynamicsCompressor === "function") {
        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.value = -14;
        this.compressor.knee.value = 12;
        this.compressor.ratio.value = 4;
        this.compressor.attack.value = 0.004;
        this.compressor.release.value = 0.12;
        this.master.connect(this.compressor);
        this.compressor.connect(this.ctx.destination);
      } else {
        this.master.connect(this.ctx.destination);
      }

      const noiseBuf = this.createBrownNoiseBuffer(3.0);
      this.noiseBuf = noiseBuf;
      this.whiteNoiseBuf = this.createWhiteNoiseBuffer(1.0);

      // Olas suaves del mar
      const oceanSrc = this.ctx.createBufferSource();
      oceanSrc.buffer = noiseBuf;
      oceanSrc.loop = true;
      const oceanFilter = this.ctx.createBiquadFilter();
      oceanFilter.type = "lowpass";
      oceanFilter.frequency.value = 340;
      this.oceanGain = this.ctx.createGain();
      this.oceanGain.gain.value = 0.22;

      const lfo = this.ctx.createOscillator();
      lfo.frequency.value = 0.14;
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.value = 0.12;
      lfo.connect(lfoGain);
      lfoGain.connect(this.oceanGain.gain);

      oceanSrc.connect(oceanFilter);
      oceanFilter.connect(this.oceanGain);
      this.oceanGain.connect(this.master);
      oceanSrc.start();
      lfo.start();

      // Viento / tormenta breve de prólogo
      const stormSrc = this.ctx.createBufferSource();
      stormSrc.buffer = noiseBuf;
      stormSrc.loop = true;
      const stormFilter = this.ctx.createBiquadFilter();
      stormFilter.type = "bandpass";
      stormFilter.frequency.value = 520;
      stormFilter.Q.value = 1.2;
      this.stormGain = this.ctx.createGain();
      this.stormGain.gain.value = 0.0;
      stormSrc.connect(stormFilter);
      stormFilter.connect(this.stormGain);
      this.stormGain.connect(this.master);
      stormSrc.start();

      // Lecho de fogata (solo audible si está encendida y cerca)
      const fireSrc = this.ctx.createBufferSource();
      fireSrc.buffer = noiseBuf;
      fireSrc.loop = true;
      const fireFilter = this.ctx.createBiquadFilter();
      fireFilter.type = "bandpass";
      fireFilter.frequency.value = 1400;
      fireFilter.Q.value = 0.7;
      this.fireGain = this.ctx.createGain();
      this.fireGain.gain.value = 0.0;
      fireSrc.connect(fireFilter);
      fireFilter.connect(this.fireGain);
      this.fireGain.connect(this.master);
      fireSrc.start();

      // Viento dinámico modulado (más fuerte en montaña alta y tormentas)
      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;
      const windFilter = this.ctx.createBiquadFilter();
      windFilter.type = "bandpass";
      windFilter.frequency.value = 390;
      windFilter.Q.value = 1.6;
      const windLfo = this.ctx.createOscillator();
      windLfo.frequency.value = 0.11;
      const windLfoGain = this.ctx.createGain();
      windLfoGain.gain.value = 120;
      windLfo.connect(windLfoGain);
      windLfoGain.connect(windFilter.frequency);
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0.04;
      windSrc.connect(windFilter);
      windFilter.connect(this.windGain);
      this.windGain.connect(this.master);
      windSrc.start();
      windLfo.start();

      // Olas rompiendo en la orilla (proximidad a la playa)
      const surfSrc = this.ctx.createBufferSource();
      surfSrc.buffer = noiseBuf;
      surfSrc.loop = true;
      const surfFilter = this.ctx.createBiquadFilter();
      surfFilter.type = "bandpass";
      surfFilter.frequency.value = 620;
      surfFilter.Q.value = 0.8;
      this.surfGain = this.ctx.createGain();
      this.surfGain.gain.value = 0.0;
      surfSrc.connect(surfFilter);
      surfFilter.connect(this.surfGain);
      this.surfGain.connect(this.master);
      surfSrc.start();

      // Lluvia golpeando el techo de madera/palma (interior de cabaña o refugio)
      const roofSrc = this.ctx.createBufferSource();
      roofSrc.buffer = noiseBuf;
      roofSrc.loop = true;
      const roofFilter = this.ctx.createBiquadFilter();
      roofFilter.type = "lowpass";
      roofFilter.frequency.value = 720;
      this.roofRainGain = this.ctx.createGain();
      this.roofRainGain.gain.value = 0.0;
      roofSrc.connect(roofFilter);
      roofFilter.connect(this.roofRainGain);
      this.roofRainGain.connect(this.master);
      roofSrc.start();

      // Zumbido grave de tensión al acercarse al territorio del Este (efecto terror progresivo)
      const dOscA = this.ctx.createOscillator();
      const dOscB = this.ctx.createOscillator();
      dOscA.type = "sawtooth";
      dOscA.frequency.value = 50;
      dOscB.type = "triangle";
      dOscB.frequency.value = 53.5; // ligera disonancia inquietante
      const dFilter = this.ctx.createBiquadFilter();
      dFilter.type = "lowpass";
      dFilter.frequency.value = 155;
      const dLfo = this.ctx.createOscillator();
      dLfo.frequency.value = 0.28;
      const dLfoGain = this.ctx.createGain();
      dLfoGain.gain.value = 52;
      dLfo.connect(dLfoGain);
      dLfoGain.connect(dFilter.frequency);
      this.tribeDroneGain = this.ctx.createGain();
      this.tribeDroneGain.gain.value = 0.0;
      dOscA.connect(dFilter);
      dOscB.connect(dFilter);
      dFilter.connect(this.tribeDroneGain);
      this.tribeDroneGain.connect(this.master);
      dOscA.start();
      dOscB.start();
      dLfo.start();

      this.initialized = true;
    } catch (_) {
      this.initialized = false;
    }
  }

  createBrownNoiseBuffer(seconds) {
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buffer = this.ctx.createBuffer(1, len, sr);
    const out = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      out[i] = (last + 0.02 * white) / 1.02;
      last = out[i];
      out[i] *= 2.4;
    }
    return buffer;
  }

  createWhiteNoiseBuffer(seconds) {
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buffer = this.ctx.createBuffer(1, len, sr);
    const out = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      out[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.95 * this.volume, this.ctx.currentTime, 0.06);
    }
  }

  setVolume(norm) {
    this.volume = clamp(Number.isFinite(norm) ? norm : 1.0, 0, 1);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.95 * this.volume, this.ctx.currentTime, 0.06);
    }
  }

  setStormLevel(level) {
    if (!this.stormGain || !this.ctx || !Number.isFinite(level)) return;
    this.stormGain.gain.setTargetAtTime(clamp(level, 0, 0.45), this.ctx.currentTime, 0.25);
  }

  setFireProximity(level) {
    if (!this.fireGain || !this.ctx || !Number.isFinite(level)) return;
    this.fireGain.gain.setTargetAtTime(clamp(level, 0, 0.35), this.ctx.currentTime, 0.2);
  }

  setWindLevel(level) {
    if (!this.windGain || !this.ctx || !Number.isFinite(level)) return;
    this.windGain.gain.setTargetAtTime(clamp(level, 0, 0.32), this.ctx.currentTime, 0.3);
  }

  setSurfLevel(level) {
    if (!this.surfGain || !this.ctx || !Number.isFinite(level)) return;
    this.surfGain.gain.setTargetAtTime(clamp(level, 0, 0.34), this.ctx.currentTime, 0.28);
  }

  setRoofRainLevel(level) {
    if (!this.roofRainGain || !this.ctx || !Number.isFinite(level)) return;
    this.roofRainGain.gain.setTargetAtTime(clamp(level, 0, 0.30), this.ctx.currentTime, 0.22);
  }

  setTribeTension(level) {
    if (!this.tribeDroneGain || !this.ctx || !Number.isFinite(level)) return;
    this.tribeDroneGain.gain.setTargetAtTime(clamp(level, 0, 0.42), this.ctx.currentTime, 0.35);
  }

  playShoreWave() {
    if (!this.initialized || this.muted || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = "bandpass";
    flt.frequency.setValueAtTime(260, now);
    flt.frequency.linearRampToValueAtTime(880, now + 0.55);
    flt.frequency.exponentialRampToValueAtTime(190, now + 1.9);
    flt.Q.value = 0.7;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.45);
    g.gain.exponentialRampToValueAtTime(0.001, now + 2.0);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.master);
    src.start(now);
    src.stop(now + 2.1);
  }

  playPalmShake() {
    if (!this.initialized || this.muted || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = "bandpass";
    flt.frequency.setValueAtTime(1150 + Math.random() * 650, now);
    flt.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.13, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.master);
    src.start(now);
    src.stop(now + 0.17);
  }

  playStep() {
    if (!this.initialized || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(92 + Math.random() * 20, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.065);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  playPickup(high = false) {
    if (!this.initialized || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sine";
    const base = high ? 520 : 340;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.45, now + 0.11);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  playCrackle() {
    if (!this.initialized || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(1600 + Math.random() * 900, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.03);
    gain.gain.setValueAtTime(0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  playSeagull() {
    if (!this.initialized || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "triangle";
    const startF = 1150 + Math.random() * 320;
    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.exponentialRampToValueAtTime(startF * 1.24, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(startF * 0.72, now + 0.42);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.045, now + 0.07);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.48);
  }

  playCricket() {
    if (!this.initialized || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t0 = now + i * 0.085;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(3400 + Math.random() * 250, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.022, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.055);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + 0.06);
    }
  }

  playSpearThrust() {
    if (!this.initialized || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.14);
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 600;
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  connectPanned(node, pan = 0) {
    if (this.ctx && typeof this.ctx.createStereoPanner === "function") {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = clamp(pan, -1, 1);
      node.connect(panner);
      panner.connect(this.master);
      return;
    }
    node.connect(this.master);
  }

  playDistantDrum(volume = 1.0, pan = 0) {
    if (!this.initialized || this.muted) return;
    const v = clamp(volume, 0.15, 1.4);
    const now = this.ctx.currentTime;
    const pattern = [0, 0.34, 0.96];
    for (let i = 0; i < pattern.length; i++) {
      const t0 = now + pattern[i];
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = i === 2 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(i === 2 ? 78 : 64, t0);
      osc.frequency.exponentialRampToValueAtTime(34, t0 + 0.32);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.13 * v, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.36);
      osc.connect(gain);
      this.connectPanned(gain, pan);
      osc.start(t0);
      osc.stop(t0 + 0.38);
    }
  }

  playStalkingFootsteps(pan = 0) {
    if (!this.initialized || this.muted) return;
    const buf = this.whiteNoiseBuf || this.noiseBuf;
    if (!buf) return;
    const now = this.ctx.currentTime;
    const count = 2 + (Math.random() > 0.45 ? 1 : 0);
    for (let i = 0; i < count; i++) {
      const t0 = now + i * (0.58 + Math.random() * 0.2);
      const stepPan = clamp(pan + (i % 2 === 0 ? -0.1 : 0.1), -0.95, 0.95);
      // Crujido real de hojarasca / tierra seca (ruido blanco filtrado, bien audible)
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const flt = this.ctx.createBiquadFilter();
      flt.type = "bandpass";
      flt.frequency.setValueAtTime(680 + Math.random() * 260, t0);
      flt.Q.value = 0.9;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.28 + i * 0.05, t0 + 0.028);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.2);
      src.connect(flt);
      flt.connect(g);
      this.connectPanned(g, stepPan);
      src.start(t0);
      src.stop(t0 + 0.22);

      // Golpe grave apagado del paso
      const osc = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(115 + Math.random() * 22, t0);
      osc.frequency.exponentialRampToValueAtTime(42, t0 + 0.095);
      og.gain.setValueAtTime(0.001, t0);
      og.gain.linearRampToValueAtTime(0.26, t0 + 0.01);
      og.gain.exponentialRampToValueAtTime(0.001, t0 + 0.12);
      osc.connect(og);
      this.connectPanned(og, stepPan);
      osc.start(t0);
      osc.stop(t0 + 0.13);
    }
  }

  playTwigSnap(pan = 0) {
    if (!this.initialized || this.muted) return;
    const buf = this.whiteNoiseBuf || this.noiseBuf;
    if (!buf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = "bandpass";
    flt.frequency.setValueAtTime(1850 + Math.random() * 550, now);
    flt.frequency.exponentialRampToValueAtTime(720, now + 0.075);
    flt.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.46, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    src.connect(flt);
    flt.connect(g);
    this.connectPanned(g, pan);
    src.start(now);
    src.stop(now + 0.1);

    // Chasquido leñoso corto
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(560, now);
    osc.frequency.exponentialRampToValueAtTime(150, now + 0.05);
    og.gain.setValueAtTime(0.001, now);
    og.gain.linearRampToValueAtTime(0.22, now + 0.004);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(og);
    this.connectPanned(og, pan);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  playHurt() {
    if (!this.initialized || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.16);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  playEat() {
    if (!this.initialized || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t0 = now + i * 0.13;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(320 - i * 35, t0);
      osc.frequency.exponentialRampToValueAtTime(125, t0 + 0.08);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.14, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.095);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + 0.11);
    }
  }

  playThunder() {
    if (!this.initialized || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 1.1);
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 180;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 1.3);
  }

  playRadioStatic(duration = 1.45) {
    if (!this.initialized || this.muted) return;
    const buf = this.whiteNoiseBuf || this.noiseBuf;
    if (!buf) return;
    const now = this.ctx.currentTime;
    const dur = clamp(duration, 0.4, 3.0);

    // Chispazo de portadora VHF (tono breve de radio)
    const beep = this.ctx.createOscillator();
    const bg = this.ctx.createGain();
    beep.type = "square";
    beep.frequency.setValueAtTime(1040, now);
    bg.gain.setValueAtTime(0.001, now);
    bg.gain.linearRampToValueAtTime(0.045, now + 0.01);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    beep.connect(bg);
    bg.connect(this.master);
    beep.start(now);
    beep.stop(now + 0.1);

    // Estática filtrada en banda de voz VHF (650-2100 Hz)
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const flt = this.ctx.createBiquadFilter();
    flt.type = "bandpass";
    flt.frequency.setValueAtTime(1250, now);
    flt.Q.value = 1.1;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.04);
    g.gain.setValueAtTime(0.11, now + dur * 0.35);
    g.gain.linearRampToValueAtTime(0.18, now + dur * 0.55);
    g.gain.setValueAtTime(0.09, now + dur * 0.78);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.master);
    src.start(now);
    src.stop(now + dur + 0.05);

    // Pitido final de corte (squelch)
    const endT = now + dur - 0.07;
    const sq = this.ctx.createOscillator();
    const sqg = this.ctx.createGain();
    sq.type = "sine";
    sq.frequency.setValueAtTime(880, endT);
    sqg.gain.setValueAtTime(0.001, endT);
    sqg.gain.linearRampToValueAtTime(0.05, endT + 0.01);
    sqg.gain.exponentialRampToValueAtTime(0.001, endT + 0.08);
    sq.connect(sqg);
    sqg.connect(this.master);
    sq.start(endT);
    sq.stop(endT + 0.09);
  }

  playMonkeyCall(pan = 0) {
    if (!this.initialized || this.muted) return;
    const now = this.ctx.currentTime;
    const chirps = 2 + (Math.random() > 0.5 ? 1 : 0);
    for (let i = 0; i < chirps; i++) {
      const t0 = now + i * 0.14;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      const base = 680 + Math.random() * 220;
      osc.frequency.setValueAtTime(base, t0);
      osc.frequency.exponentialRampToValueAtTime(base * 1.65, t0 + 0.055);
      osc.frequency.exponentialRampToValueAtTime(base * 0.9, t0 + 0.11);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.11, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.12);
      osc.connect(g);
      this.connectPanned(g, pan);
    osc.start(t0);
      osc.stop(t0 + 0.13);
    }
  }

  playRescueFlare() {
    if (!this.initialized || this.muted) return;
    const buf = this.whiteNoiseBuf || this.noiseBuf;
    const now = this.ctx.currentTime;
    // Silbido ascendente de bengala
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(1480, now + 1.15);
    osc.frequency.exponentialRampToValueAtTime(520, now + 1.85);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.9);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 1.95);
    if (buf) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const flt = this.ctx.createBiquadFilter();
      flt.type = "bandpass";
      flt.frequency.setValueAtTime(900, now);
      flt.frequency.exponentialRampToValueAtTime(2400, now + 1.2);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.001, now);
      ng.gain.linearRampToValueAtTime(0.12, now + 0.06);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 1.7);
      src.connect(flt);
      flt.connect(ng);
      ng.connect(this.master);
      src.start(now);
      src.stop(now + 1.8);
    }
  }
}

// ============================================================================
