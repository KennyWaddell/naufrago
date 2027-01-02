import { clamp, lerp, getTerrainHeight } from "./math.js";

// 5. CONSTRUCTOR DE MALLAS LOW-POLY (FLAT SHADING)
// ============================================================================
export class MeshBuilder {
  constructor() {
    this.data = [];
    this.triCount = 0;
  }

  tri(a, b, c, color) {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;

    const r = color[0];
    const g = color[1];
    const bl = color[2];

    this.data.push(
      a[0], a[1], a[2], nx, ny, nz, r, g, bl,
      b[0], b[1], b[2], nx, ny, nz, r, g, bl,
      c[0], c[1], c[2], nx, ny, nz, r, g, bl
    );
    this.triCount++;
  }

  quad(a, b, c, d, color) {
    this.tri(a, b, c, color);
    this.tri(a, c, d, color);
  }

  box(cx, cy, cz, sx, sy, sz, color, rotY = 0) {
    const hx = sx * 0.5;
    const hy = sy * 0.5;
    const hz = sz * 0.5;
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    const pt = (x, y, z) => [
      cx + x * cos + z * sin,
      cy + y,
      cz - x * sin + z * cos
    ];
    const p000 = pt(-hx, -hy, -hz);
    const p100 = pt(hx, -hy, -hz);
    const p110 = pt(hx, hy, -hz);
    const p010 = pt(-hx, hy, -hz);
    const p001 = pt(-hx, -hy, hz);
    const p101 = pt(hx, -hy, hz);
    const p111 = pt(hx, hy, hz);
    const p011 = pt(-hx, hy, hz);

    this.quad(p001, p101, p111, p011, color); // frente
    this.quad(p100, p000, p010, p110, color); // atrás
    this.quad(p101, p100, p110, p111, color); // der
    this.quad(p000, p001, p011, p010, color); // izq
    this.quad(p011, p111, p110, p010, color); // arriba
    this.quad(p000, p100, p101, p001, color); // abajo
  }

  cylinder(cx, cy, cz, rBottom, rTop, height, segs, color, leanX = 0, leanZ = 0) {
    const step = (Math.PI * 2) / segs;
    for (let i = 0; i < segs; i++) {
      const a0 = i * step;
      const a1 = (i + 1) * step;
      const b0 = [cx + Math.cos(a0) * rBottom, cy, cz + Math.sin(a0) * rBottom];
      const b1 = [cx + Math.cos(a1) * rBottom, cy, cz + Math.sin(a1) * rBottom];
      const t0 = [cx + leanX + Math.cos(a0) * rTop, cy + height, cz + leanZ + Math.sin(a0) * rTop];
      const t1 = [cx + leanX + Math.cos(a1) * rTop, cy + height, cz + leanZ + Math.sin(a1) * rTop];
      this.quad(b0, b1, t1, t0, color);
    }
  }

  rock(cx, cy, cz, rx, ry, rz, color, seed) {
    const segs = 6;
    const top = [cx + Math.sin(seed) * 0.1 * rx, cy + ry, cz + Math.cos(seed) * 0.1 * rz];
    const bot = [cx, cy - ry * 0.42, cz];
    const ring = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2 + seed;
      const jitter = 0.78 + 0.34 * Math.abs(Math.sin(seed * 3.1 + i * 2.1));
      ring.push([
        cx + Math.cos(a) * rx * jitter,
        cy + ry * (0.22 + 0.16 * Math.cos(i + seed)),
        cz + Math.sin(a) * rz * jitter
      ]);
    }
    for (let i = 0; i < segs; i++) {
      const n = (i + 1) % segs;
      this.tri(ring[n], ring[i], top, color);
      this.tri(ring[i], ring[n], bot, color);
    }
  }

  palm(x, z, height, leanX, leanZ, seed) {
    const y0 = getTerrainHeight(x, z) - 0.15;
    const segs = 4;
    let px = x;
    let py = y0;
    let pz = z;
    const trunkColors = [
      [0.48, 0.33, 0.21],
      [0.42, 0.28, 0.17]
    ];
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs;
      const t1 = (i + 1) / segs;
      const sh = height / segs;
      const lx = leanX * (t1 - t0) * 1.15;
      const lz = leanZ * (t1 - t0) * 1.15;
      this.cylinder(
        px, py, pz,
        lerp(0.28, 0.15, t0),
        lerp(0.28, 0.15, t1),
        sh, 5,
        trunkColors[i % 2],
        lx, lz
      );
      px += lx;
      py += sh;
      pz += lz;
    }

    // Corona de 6 hojas facetadas
    const leafCount = 6;
    const leafColors = [
      [0.24, 0.56, 0.26],
      [0.29, 0.63, 0.31]
    ];
    for (let i = 0; i < leafCount; i++) {
      const a = (i / leafCount) * Math.PI * 2 + seed;
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      const sx = -dz * 0.48;
      const sz = dx * 0.48;
      const len = 2.35 + (i % 2) * 0.35;
      const pBase = [px, py, pz];
      const pMidL = [px + dx * len * 0.52 + sx, py + 0.36, pz + dz * len * 0.52 + sz];
      const pMidR = [px + dx * len * 0.52 - sx, py + 0.36, pz + dz * len * 0.52 - sz];
      const pTip = [px + dx * len, py - 0.68, pz + dz * len];
      const col = leafColors[i % 2];
      this.tri(pBase, pMidL, pTip, col);
      this.tri(pBase, pTip, pMidR, col);
      // Cara inferior para visibilidad desde abajo
      this.tri(pBase, pTip, pMidL, col);
      this.tri(pBase, pMidR, pTip, col);
    }
  }

  upload(gl) {
    const arr = new Float32Array(this.data);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
    return {
      buffer: buf,
      vertexCount: arr.length / 9,
      triCount: this.triCount
    };
  }
}

export function buildFlatBoxMesh(gl, sx, sy, sz, color) {
  const hx = sx * 0.5;
  const hy = sy * 0.5;
  const hz = sz * 0.5;
  const r = color[0], g = color[1], b = color[2];
  const verts = [];
  const q = (p0, p1, p2, p3) => {
    verts.push(
      p0[0], p0[1], p0[2], r, g, b,
      p1[0], p1[1], p1[2], r, g, b,
      p2[0], p2[1], p2[2], r, g, b,
      p0[0], p0[1], p0[2], r, g, b,
      p2[0], p2[1], p2[2], r, g, b,
      p3[0], p3[1], p3[2], r, g, b
    );
  };
  const a = [-hx, -hy, hz], bb = [hx, -hy, hz], c = [hx, hy, hz], d = [-hx, hy, hz];
  const e = [-hx, -hy, -hz], f = [hx, -hy, -hz], gg = [hx, hy, -hz], h = [-hx, hy, -hz];
  q(a, bb, c, d);
  q(f, e, h, gg);
  q(bb, f, gg, c);
  q(e, a, d, h);
  q(d, c, gg, h);
  q(e, f, bb, a);
  const arr = new Float32Array(verts);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
  return { buffer: buf, vertexCount: arr.length / 6, triCount: arr.length / 18 };
}

export function buildBirdMesh(gl) {
  const c = [0.16, 0.2, 0.26];
  const r = c[0], g = c[1], b = c[2];
  const arr = new Float32Array([
    0, 0, 0.22, r, g, b,  -0.75, 0.14, -0.18, r, g, b,  0, -0.05, -0.12, r, g, b,
    0, 0, 0.22, r, g, b,   0, -0.05, -0.12, r, g, b,    0.75, 0.14, -0.18, r, g, b
  ]);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
  return { buffer: buf, vertexCount: arr.length / 6, triCount: 2 };
}

// ============================================================================
