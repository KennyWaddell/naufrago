import { clamp } from "./math.js";

// 4. SHADERS GLSL ES 1.00 (WEBGL 1.0 PURO)
// ============================================================================
export const VS_LIT = `
precision mediump float;
attribute vec3 aPos;
attribute vec3 aNormal;
attribute vec3 aColor;

uniform mat4 uViewProj;
uniform mat4 uModel;
uniform float uTime;
uniform float uWindStrength;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uHemiSky;
uniform vec3 uHemiGround;
uniform vec3 uFirePos;
uniform float uFireIntensity;
uniform vec3 uTorchPos;
uniform float uTorchIntensity;
uniform float uFogNear;
uniform float uFogFar;

varying vec3 vColor;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying float vFog;

void main() {
  vec4 worldPos = uModel * vec4(aPos, 1.0);
  if (uWindStrength > 0.001 && worldPos.y > 2.8) {
    float swayAmt = clamp((worldPos.y - 2.8) * 0.045, 0.0, 0.35) * uWindStrength;
    worldPos.x += sin(uTime * 1.6 + worldPos.z * 0.35) * swayAmt;
    worldPos.z += cos(uTime * 1.3 + worldPos.x * 0.3) * swayAmt * 0.7;
  }
  gl_Position = uViewProj * worldPos;

  vec3 n = normalize(mat3(uModel) * aNormal);
  float ndl = max(dot(n, uSunDir), 0.0);
  float hemi = n.y * 0.5 + 0.5;
  vec3 light = mix(uHemiGround, uHemiSky, hemi) + uSunColor * ndl;

  if (uFireIntensity > 0.01) {
    vec3 toFire = uFirePos - worldPos.xyz;
    float d2 = dot(toFire, toFire) + 1.2;
    float atten = uFireIntensity * 4.2 / d2;
    float fnd = max(dot(n, normalize(toFire)), 0.18);
    light += vec3(1.0, 0.56, 0.22) * atten * fnd;
  }

  if (uTorchIntensity > 0.01) {
    vec3 toTorch = uTorchPos - worldPos.xyz;
    float td2 = dot(toTorch, toTorch) + 1.5;
    float tAtten = uTorchIntensity * 5.2 / td2;
    float tnd = max(dot(n, normalize(toTorch)), 0.25);
    light += vec3(1.0, 0.68, 0.3) * tAtten * tnd;
  }

  vColor = aColor * light;
  vWorldPos = worldPos.xyz;
  vNormal = n;
  float dist = gl_Position.w;
  vFog = clamp((dist - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
}
`;

export const FS_LIT = `
precision mediump float;
varying vec3 vColor;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying float vFog;
uniform vec3 uFogColor;
uniform vec3 uCamPos;
uniform vec3 uSunColor;
uniform sampler2D uDetailTex;
uniform float uTime;
uniform float uDetailStrength;
uniform float uUltraFX;

void main() {
  vec3 base = vColor;

  if (uDetailStrength > 0.01) {
    vec2 uvTop = vWorldPos.xz * 0.22;
    vec2 uvSide = (vWorldPos.xy + vWorldPos.zy) * 0.32;
    float topW = abs(vNormal.y);
    vec2 uv = mix(uvSide, uvTop, smoothstep(0.35, 0.75, topW));
    float tex = texture2D(uDetailTex, uv).r;
    float fine = texture2D(uDetailTex, uv * 3.1).g;
    float grain = (tex * 0.65 + fine * 0.35) - 0.5;
    base *= (1.0 + grain * 0.42 * uDetailStrength);
  }

  // Arena húmeda oscura con brillo sutil en la franja cercana al nivel del mar
  if (vWorldPos.y >= -0.05 && vWorldPos.y < 0.36 && vNormal.y > 0.72) {
    float wet = 1.0 - smoothstep(0.0, 0.36, vWorldPos.y);
    base *= (1.0 - wet * 0.34);
    vec3 wView = normalize(uCamPos - vWorldPos);
    base += uSunColor * wet * pow(max(dot(normalize(vNormal), wView), 0.0001), 6.0) * 0.14;
  }

  // Cáusticas submarinas animadas sobre el fondo marino y corales
  if (vWorldPos.y < -0.05 && uUltraFX > 0.01) {
    vec2 cUvA = vWorldPos.xz * 0.14 + vec2(uTime * 0.06, -uTime * 0.04);
    vec2 cUvB = vWorldPos.xz * 0.19 - vec2(uTime * 0.05, uTime * 0.05);
    float cA = texture2D(uDetailTex, cUvA).r;
    float cB = texture2D(uDetailTex, cUvB).g;
    float caust = smoothstep(0.58, 0.92, (cA + cB) * 0.5);
    base += vec3(0.24, 0.68, 0.74) * caust * 0.55 * uUltraFX;
  }

  if (uUltraFX > 0.01) {
    // Rim suave y micro-oclusión en zonas bajas
    vec3 viewDir = normalize(uCamPos - vWorldPos);
    float rim = pow(max(1.0 - max(dot(normalize(vNormal), viewDir), 0.0), 0.0001), 3.0);
    base += uSunColor * rim * 0.09 * uUltraFX;
    // Curva de contraste cálida / fílmica ligera
    vec3 mapped = base / (base + vec3(0.82)) * 1.62;
    base = mix(base, mapped, 0.55 * uUltraFX);
  }

  // Bruma de altura / valle al mirar la isla desde lo alto de la montaña
  float valleyMist = clamp((uCamPos.y - 5.2) * 0.08, 0.0, 0.34) * clamp((2.2 - vWorldPos.y) * 0.4, 0.0, 1.0);
  vec3 col = mix(base, uFogColor, clamp(vFog + valleyMist * 0.55, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
}
`;

export const VS_SKY = `
precision mediump float;
attribute vec2 aPos;
varying vec2 vNdc;
void main() {
  vNdc = aPos;
  gl_Position = vec4(aPos, 0.9999, 1.0);
}
`;

export const FS_SKY = `
precision mediump float;
varying vec2 vNdc;
uniform vec3 uCamFwd;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform float uTanHalfFov;
uniform float uAspect;
uniform vec3 uSunDir;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform vec3 uSunGlowColor;
uniform float uSunVis;
uniform float uSkyFX;
uniform float uTime;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    v += vnoise(p) * amp;
    p = p * 2.04 + vec2(1.7, 9.2);
    amp *= 0.5;
  }
  return v;
}

void main() {
  vec3 dir = normalize(uCamFwd + uCamRight * (vNdc.x * uAspect * uTanHalfFov) + uCamUp * (vNdc.y * uTanHalfFov));
  float h = clamp(dir.y * 0.9 + 0.04, 0.0, 1.0);
  vec3 col = mix(uSkyHorizon, uSkyZenith, pow(max(h, 0.0001), 0.6));

  if (uSkyFX > 0.01) {
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0001);
    float glow = pow(sunDot, 7.0) * 0.28 + pow(sunDot, 38.0) * 0.42;
    float disc = smoothstep(0.9965, 0.9986, sunDot) * 1.45;
    col += uSunGlowColor * (glow + disc) * uSunVis * uSkyFX;

    // Nubes volumétricas procedurales proyectadas sobre el domo
    if (dir.y > 0.03) {
      vec2 cloudUv = dir.xz / (dir.y + 0.28) * 1.15 + vec2(uTime * 0.014, uTime * 0.005);
      float n = fbm(cloudUv);
      float density = smoothstep(0.46, 0.78, n) * smoothstep(0.03, 0.24, dir.y);
      float bright = smoothstep(0.45, 0.85, fbm(cloudUv + normalize(uSunDir.xz + vec2(0.001)) * 0.12));
      vec3 cloudBase = mix(uSkyHorizon * 1.08, vec3(0.96, 0.97, 1.0), 0.55);
      vec3 cloudLit = mix(cloudBase * 0.82, vec3(1.0, 0.98, 0.94) * (0.7 + uSunVis * 0.45), bright + sunDot * 0.28);
      col = mix(col, cloudLit, density * 0.78 * uSkyFX);
    }
  }

  gl_FragColor = vec4(col, 1.0);
}
`;

export const VS_SHADOW = `
precision mediump float;
attribute vec3 aPos;
attribute vec2 aUv;
uniform mat4 uViewProj;
uniform mat4 uModel;
varying vec2 vUv;
void main() {
  vUv = aUv;
  gl_Position = uViewProj * (uModel * vec4(aPos, 1.0));
}
`;

export const FS_SHADOW = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uShadowTex;
uniform float uAlpha;
uniform vec3 uColor;
void main() {
  float a = texture2D(uShadowTex, vUv).a * uAlpha;
  gl_FragColor = vec4(uColor, a);
}
`;

export const VS_STARS = `
precision mediump float;
attribute vec3 aPos;
uniform mat4 uViewProj;
uniform float uPointSize;
void main() {
  gl_Position = uViewProj * vec4(aPos, 1.0);
  gl_PointSize = uPointSize;
}
`;

export const FS_STARS = `
precision mediump float;
uniform float uAlpha;
void main() {
  gl_FragColor = vec4(vec3(0.95, 0.96, 1.0) * uAlpha, 1.0);
}
`;

export const VS_WATER = `
precision mediump float;
attribute vec3 aPos;
attribute vec3 aColor;

uniform mat4 uViewProj;
uniform mat4 uModel;
uniform float uTime;
uniform float uFogNear;
uniform float uFogFar;

varying vec3 vColor;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying float vShore;
varying float vWave;
varying float vFog;

void main() {
  vec3 p = aPos;
  float shore = smoothstep(6.8, 14.5, p.z);
  float wave = (sin(p.x * 0.42 + uTime * 1.45) * 0.09 + cos(p.z * 0.5 - uTime * 1.05) * 0.07) * shore;
  p.y += wave;
  vec4 worldPos = uModel * vec4(p, 1.0);
  gl_Position = uViewProj * worldPos;

  vNormal = normalize(vec3(-cos(p.x * 0.42 + uTime * 1.45) * 0.12 * shore, 1.0, sin(p.z * 0.5 - uTime * 1.05) * 0.11 * shore));
  vColor = aColor;
  vWorldPos = worldPos.xyz;
  vShore = shore;
  vWave = wave;
  float dist = gl_Position.w;
  vFog = clamp((dist - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
}
`;

export const FS_WATER = `
precision mediump float;
varying vec3 vColor;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying float vShore;
varying float vWave;
varying float vFog;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uHemiSky;
uniform vec3 uHemiGround;
uniform vec3 uFogColor;
uniform sampler2D uDetailTex;
uniform float uTime;
uniform float uDetailStrength;
uniform float uUltraFX;

void main() {
  vec3 n = normalize(vNormal);
  vec2 uvA = vWorldPos.xz * 0.07 + vec2(uTime * 0.022, uTime * 0.014);
  vec2 uvB = vWorldPos.xz * 0.13 - vec2(uTime * 0.018, uTime * 0.026);
  float rA = texture2D(uDetailTex, uvA).r - 0.5;
  float rB = texture2D(uDetailTex, uvB).g - 0.5;
  float rippleAmt = mix(0.18, 0.52, max(uDetailStrength, uUltraFX * 0.8));
  n = normalize(n + vec3(rA, 0.0, rB) * rippleAmt * (0.25 + vShore * 0.75));

  vec3 viewDir = normalize(uCamPos - vWorldPos);
  float ndl = max(dot(n, uSunDir), 0.0);
  vec3 light = mix(uHemiGround, uHemiSky, 0.78) + uSunColor * (0.25 + ndl * 0.55);

  vec3 shallowCol = vec3(0.14, 0.68, 0.71);
  vec3 deepCol = vec3(0.02, 0.21, 0.36);
  vec3 base = mix(shallowCol, deepCol, smoothstep(0.06, 0.9, vShore));

  // Doble banda de espuma orgánica en la orilla + dispersión turquesa + crestas de ola
  float shoreWave = sin(vWorldPos.x * 0.55 + uTime * 1.9 + rA * 4.0) * 0.5 + 0.5;
  float foamEdge = (1.0 - smoothstep(0.01, 0.14, vShore)) * (0.55 + shoreWave * 0.45);
  float surfBand = smoothstep(0.08, 0.13, vShore + sin(vWorldPos.x * 0.35 - uTime * 1.45) * 0.04) *
                   (1.0 - smoothstep(0.13, 0.24, vShore + sin(vWorldPos.x * 0.35 - uTime * 1.45) * 0.04)) *
                   (0.32 + shoreWave * 0.32);
  float caustic = max(0.0, sin(vWorldPos.x * 1.4 + uTime * 1.7 + rB * 6.0) * cos(vWorldPos.z * 1.3 - uTime * 1.3)) *
                  (1.0 - smoothstep(0.0, 0.52, vShore)) * 0.12;
  float crestFoam = smoothstep(0.068, 0.14, vWave) * 0.24;
  vec3 col = (base + vec3(caustic * 0.7, caustic * 1.0, caustic * 1.05) + vec3(foamEdge * 0.64 + surfBand * 0.5 + crestFoam)) * light;

  // Fresnel + reflejo solar especular nítido
  float fresnel = pow(max(1.0 - max(dot(n, viewDir), 0.0), 0.0001), 3.2);
  col = mix(col, uHemiSky * 1.12, fresnel * mix(0.32, 0.62, uUltraFX));
  vec3 h = normalize(uSunDir + viewDir);
  float spec = pow(max(dot(n, h), 0.0001), 72.0) * 1.8 + pow(max(dot(n, h), 0.0001), 18.0) * 0.18;
  col += uSunColor * spec * mix(0.5, 1.4, uUltraFX);

  col = mix(col, uFogColor, vFog);
  float alpha = clamp(0.46 + smoothstep(0.0, 0.38, vShore) * 0.52, 0.46, 0.98);
  gl_FragColor = vec4(col, alpha);
}
`;

export const FS_FLAT = `
precision mediump float;
varying vec3 vColor;
varying float vFog;
uniform vec3 uFogColor;

void main() {
  vec3 col = mix(vColor, uFogColor, vFog);
  gl_FragColor = vec4(col, 1.0);
}
`;

export function createDetailTexture(gl) {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const nx = (x / size) * Math.PI * 2;
      const ny = (y / size) * Math.PI * 2;
      // Ruido periódico tileable + grano fino
      const macro = (Math.sin(nx * 3 + Math.cos(ny * 2)) * 0.5 + 0.5) * 0.55 +
                    (Math.cos(ny * 5 + Math.sin(nx * 4)) * 0.5 + 0.5) * 0.45;
      const hash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const grain = hash - Math.floor(hash);
      const r = Math.floor(clamp((macro * 0.6 + grain * 0.4) * 255, 0, 255));
      const g = Math.floor(clamp((grain * 0.72 + macro * 0.28) * 255, 0, 255));
      d[idx] = r;
      d[idx + 1] = g;
      d[idx + 2] = r;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  return tex;
}

export function createShadowTexture(gl) {
  const size = 64;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  const grad = ctx.createRadialGradient(size * 0.5, size * 0.5, 4, size * 0.5, size * 0.5, size * 0.5);
  grad.addColorStop(0, "rgba(0,0,0,0.58)");
  grad.addColorStop(0.55, "rgba(0,0,0,0.26)");
  grad.addColorStop(1, "rgba(0,0,0,0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return tex;
}

export function createSilhouetteTexture(gl) {
  const w = 128;
  const h = 256;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, w, h);

  // Silueta humana borrosa y difuminada para niebla nocturna (sin bordes duros)
  const drawBody = (alpha, blurPx) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    if ("filter" in ctx) ctx.filter = `blur(${blurPx}px)`;
    ctx.fillStyle = "#080b09";
    // Cabeza ligeramente inclinada
    ctx.beginPath();
    ctx.ellipse(w * 0.51, h * 0.145, 14, 17, 0.08, 0, Math.PI * 2);
    ctx.fill();
    // Cuello y hombros algo caídos
    ctx.beginPath();
    ctx.moveTo(w * 0.30, h * 0.25);
    ctx.quadraticCurveTo(w * 0.50, h * 0.19, w * 0.70, h * 0.26);
    ctx.lineTo(w * 0.65, h * 0.56);
    ctx.lineTo(w * 0.35, h * 0.56);
    ctx.closePath();
    ctx.fill();
    // Brazos largos colgando
    ctx.beginPath();
    ctx.ellipse(w * 0.28, h * 0.41, 8, 34, 0.09, 0, Math.PI * 2);
    ctx.ellipse(w * 0.72, h * 0.42, 8, 34, -0.07, 0, Math.PI * 2);
    ctx.fill();
    // Piernas separadas que se desvanecen hacia el suelo
    ctx.beginPath();
    ctx.ellipse(w * 0.41, h * 0.72, 10, 46, 0.03, 0, Math.PI * 2);
    ctx.ellipse(w * 0.59, h * 0.73, 10, 46, -0.03, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawBody(0.45, 11);
  drawBody(0.75, 5);
  drawBody(0.5, 2);

  // Difuminado extra en los pies para integrarse en la niebla
  ctx.globalCompositeOperation = "destination-out";
  const fadeBottom = ctx.createLinearGradient(0, h * 0.78, 0, h);
  fadeBottom.addColorStop(0, "rgba(0,0,0,0)");
  fadeBottom.addColorStop(1, "rgba(0,0,0,1)");
  ctx.fillStyle = fadeBottom;
  ctx.fillRect(0, h * 0.78, w, h * 0.22);
  ctx.globalCompositeOperation = "source-over";

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return tex;
}

export const VS_FLAT = `
precision mediump float;
attribute vec3 aPos;
attribute vec3 aColor;
uniform mat4 uViewProj;
uniform mat4 uModel;
uniform float uFogNear;
uniform float uFogFar;
uniform float uTint;
varying vec3 vColor;
varying float vFog;

void main() {
  vec4 worldPos = uModel * vec4(aPos, 1.0);
  gl_Position = uViewProj * worldPos;
  vColor = aColor * uTint;
  vFog = clamp((gl_Position.w - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
}
`;

export function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(sh) || "shader error";
    gl.deleteShader(sh);
    throw new Error(info);
  }
  return sh;
}

export function createProgram(gl, vsSrc, fsSrc) {
  const prog = gl.createProgram();
  gl.attachShader(prog, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(prog, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog) || "link error";
    gl.deleteProgram(prog);
    throw new Error(info);
  }
  return prog;
}

// ============================================================================
