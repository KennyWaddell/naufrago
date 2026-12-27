import { CONFIG } from "./config.js";

// 2. UTILIDADES MATEMÁTICAS PRE-ALOCADAS (CERO ALLOCS EN LOOP)
// ============================================================================
export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function lerpColor(out, a, b, t) {
  out[0] = a[0] + (b[0] - a[0]) * t;
  out[1] = a[1] + (b[1] - a[1]) * t;
  out[2] = a[2] + (b[2] - a[2]) * t;
  return out;
}

export function normalize3(out, x, y, z) {
  const len = Math.hypot(x, y, z) || 1;
  out[0] = x / len;
  out[1] = y / len;
  out[2] = z / len;
  return out;
}

export function mat4Identity(out) {
  out.fill(0);
  out[0] = 1;
  out[5] = 1;
  out[10] = 1;
  out[15] = 1;
  return out;
}

export function mat4Perspective(out, fov, aspect, near, far) {
  const f = 1 / Math.tan(fov * 0.5);
  const nf = 1 / (near - far);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

export function mat4LookAt(out, ex, ey, ez, cx, cy, cz) {
  let zx = ex - cx;
  let zy = ey - cy;
  let zz = ez - cz;
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len; zy /= len; zz /= len;

  // up = (0, 1, 0)
  let xx = zz;
  let xy = 0;
  let xz = -zx;
  len = Math.hypot(xx, xy, xz) || 1;
  xx /= len; xy /= len; xz /= len;

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
  out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
  out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
  out[12] = -(xx * ex + xy * ey + xz * ez);
  out[13] = -(yx * ex + yy * ey + yz * ez);
  out[14] = -(zx * ex + zy * ey + zz * ez);
  out[15] = 1;
  return out;
}

export function mat4Multiply(out, a, b) {
  for (let c = 0; c < 4; c++) {
    const bc0 = b[c * 4];
    const bc1 = b[c * 4 + 1];
    const bc2 = b[c * 4 + 2];
    const bc3 = b[c * 4 + 3];
    out[c * 4] = a[0] * bc0 + a[4] * bc1 + a[8] * bc2 + a[12] * bc3;
    out[c * 4 + 1] = a[1] * bc0 + a[5] * bc1 + a[9] * bc2 + a[13] * bc3;
    out[c * 4 + 2] = a[2] * bc0 + a[6] * bc1 + a[10] * bc2 + a[14] * bc3;
    out[c * 4 + 3] = a[3] * bc0 + a[7] * bc1 + a[11] * bc2 + a[15] * bc3;
  }
  return out;
}

export function mat4SetTRS(out, x, y, z, sx, sy, sz, rotY) {
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  out[0] = c * sx; out[1] = 0; out[2] = -s * sx; out[3] = 0;
  out[4] = 0; out[5] = sy; out[6] = 0; out[7] = 0;
  out[8] = s * sz; out[9] = 0; out[10] = c * sz; out[11] = 0;
  out[12] = x; out[13] = y; out[14] = z; out[15] = 1;
  return out;
}

// ============================================================================
// 3. TERRENO DETERMINÍSTICO
// ============================================================================
export function pseudoNoise(x, z) {
  return Math.sin(x * 0.21 + z * 0.13) * 0.5 + Math.cos(x * 0.11 - z * 0.27) * 0.5;
}

export function getTerrainHeight(x, z) {
  // Base de playa amplia hacia el mar (z+) y fondo marino buceable
  let h = 0.55;
  if (z > 4) {
    h -= (z - 4) * 0.14;
    if (h < -7.2) h = -7.2;
  }

  // Interior de la isla enorme (~8x área) con colinas, selvas y valles explorables
  if (z < -12) {
    const d = -12 - z;
    h += Math.min(d, 48) * 0.068;
    h += Math.max(0, pseudoNoise(x * 0.14, z * 0.14)) * Math.min(d * 0.06, 2.8);
    h += pseudoNoise(x * 0.045 + 1.7, z * 0.045 - 0.9) * Math.min(d * 0.035, 3.2);
  }

  // Montaña mirador central-norte (meseta panorámica)
  const md = Math.hypot(x * 0.8, z + 64);
  if (md < 28) {
    const t = 1 - md / 28;
    const smooth = t * t * (3 - 2 * t);
    h += Math.min(smooth * 14.5, 12.0);
  }

  // Cordillera norte / este (zona alta antes de la selva oscura de la tribu)
  const md2 = Math.hypot((x - 140) * 0.65, z + 150);
  if (md2 < 54) {
    const t = 1 - md2 / 54;
    h += t * t * (3 - 2 * t) * 14.5;
  }

  // Valle occidental suavizado hacia el campamento de sobrevivientes
  const mdW = Math.hypot((x + 175) * 0.7, z + 165);
  if (mdW < 42) {
    const t = 1 - mdW / 42;
    h = lerp(h, 3.1, t * t * 0.75);
  }

  // Laderas costeras exteriores en los bordes lejanos de la gran isla
  const ax = Math.abs(x);
  if (ax > 292) {
    const d = ax - 292;
    h += Math.min(d * 0.35 + d * d * 0.02, 12.0);
  }
  if (z < -278) {
    const d = -278 - z;
    h += Math.min(d * 0.35 + d * d * 0.02, 13.0);
  }

  // Ondulación natural de arena y suelo
  h += pseudoNoise(x * 0.42, z * 0.42) * 0.13;

  // Cauce del arroyo de agua dulce en el flanco derecho
  const streamCurveX = CONFIG.streamCenterX + Math.sin(z * 0.16) * 1.1;
  const distStream = Math.abs(x - streamCurveX);
  if (z < 12 && z > -32 && distStream < 2.2) {
    const t = 1 - distStream / 2.2;
    h -= t * t * 0.52;
  }

  return h;
}

export function getStreamXAt(z) {
  return CONFIG.streamCenterX + Math.sin(z * 0.16) * 1.1;
}

// ============================================================================
