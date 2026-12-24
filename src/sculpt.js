// 찰흙 빚기: 둥근 덩어리들을 부드럽게 이어 붙인 식(거리 함수)을 삼각형 면으로 바꿉니다. 외부 모델 파일을 쓰지 않습니다.
import * as THREE from 'three';

export const ball = (cx, cy, cz, rx, ry = rx, rz = rx, tilt = 0) => {
  const c = Math.cos(tilt), s = Math.sin(tilt);
  return (x, y, z) => {
    let px = x - cx, py = y - cy; const pz = z - cz;
    if (tilt) { const t = px * c + py * s; py = -px * s + py * c; px = t; }
    const k0 = Math.hypot(px / rx, py / ry, pz / rz), k1 = Math.hypot(px / (rx * rx), py / (ry * ry), pz / (rz * rz));
    return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
  };
};
// 양 끝 굵기가 다른 막대
export const limb = (a, b, ra, rb) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l2 = dx * dx + dy * dy + dz * dz;
  return (x, y, z) => { const px = x - a[0], py = y - a[1], pz = z - a[2], t = Math.max(0, Math.min(1, (px * dx + py * dy + pz * dz) / l2)); return Math.hypot(px - dx * t, py - dy * t, pz - dz * t) - (ra + (rb - ra) * t); };
};
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const blend = (k, ...f) => (x, y, z) => { let v = f[0](x, y, z); for (let i = 1; i < f.length; i++) v = smin(v, f[i](x, y, z), k); return v; };
export const mirror = (f) => (x, y, z) => f(Math.abs(x), y, z);

const grad = (f, x, y, z, out) => {
  const e = 0.004; let gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e);
  const l = Math.hypot(gx, gy, gz) || 1; out[0] = gx / l; out[1] = gy / l; out[2] = gz / l; return l / (2 * e);
};

// 식 → 면. box = [minx, miny, minz, maxx, maxy, maxz], paint(x, y, z, 법선) → [r, g, b]
export function sculpt(f, box, cell, paint) {
  const nx = Math.ceil((box[3] - box[0]) / cell) + 1, ny = Math.ceil((box[4] - box[1]) / cell) + 1, nz = Math.ceil((box[5] - box[2]) / cell) + 1;
  const v = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[id(i, j, k)] = f(box[0] + i * cell, box[1] + j * cell, box[2] + k * cell);
  const vert = new Int32Array(nx * ny * nz).fill(-1), pos = [], nor = [], col = [], idx = [], g = [0, 0, 0];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], c = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0;
    for (let q = 0; q < 8; q++) { c[q] = v[id(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (c[q] < 0) mask |= 1 << q; }
    if (mask === 0 || mask === 255) continue;
    let x = 0, y = 0, z = 0, n = 0;
    for (const [a, b] of E) { if (c[a] < 0 === c[b] < 0) continue; const t = c[a] / (c[a] - c[b]); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; }
    x = box[0] + (i + x / n) * cell; y = box[1] + (j + y / n) * cell; z = box[2] + (k + z / n) * cell;
    for (let r = 0; r < 3; r++) { const m = grad(f, x, y, z, g), d = f(x, y, z) / Math.max(0.3, m); x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; }
    grad(f, x, y, z, g); vert[id(i, j, k)] = pos.length / 3; pos.push(x, y, z); nor.push(g[0], g[1], g[2]);
    if (paint) { const p = paint(x, y, z, g); col.push(p[0], p[1], p[2]); }
  }
  const quad = (a, b, c2, d, flip) => { if (a < 0 || b < 0 || c2 < 0 || d < 0) return; if (flip) idx.push(a, c2, b, a, d, c2); else idx.push(a, b, c2, a, c2, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = v[id(i, j, k)] < 0;
    if (s !== v[id(i + 1, j, k)] < 0) quad(vert[id(i, j - 1, k - 1)], vert[id(i, j, k - 1)], vert[id(i, j, k)], vert[id(i, j - 1, k)], !s);
    if (s !== v[id(i, j + 1, k)] < 0) quad(vert[id(i - 1, j, k - 1)], vert[id(i - 1, j, k)], vert[id(i, j, k)], vert[id(i, j, k - 1)], !s);
    if (s !== v[id(i, j, k + 1)] < 0) quad(vert[id(i - 1, j - 1, k)], vert[id(i, j - 1, k)], vert[id(i, j, k)], vert[id(i - 1, j, k)], !s);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  if (paint) geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx); geo.computeBoundingSphere(); return geo;
}

// 얼굴 무늬처럼 경계가 또렷해야 하는 색은 가운데에서 바깥을 본 여섯 장의 그림(큐브맵)에 칠합니다.
export function paintCube(f, center, size, paint) {
  const faces = [], g = [0, 0, 0];
  for (let face = 0; face < 6; face++) {
    const data = new Uint8Array(size * size * 4);
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const u = (2 * (i + 0.5)) / size - 1, w = (2 * (j + 0.5)) / size - 1;
      let d = [[1, -w, -u], [-1, -w, u], [u, 1, w], [u, -1, -w], [u, -w, 1], [-u, -w, -1]][face]; const l = Math.hypot(...d); d = d.map((q) => q / l);
      let t = 0.2, x, y, z;
      for (let r = 0; r < 14; r++) { x = center[0] + d[0] * t; y = center[1] + d[1] * t; z = center[2] + d[2] * t; const v = f(x, y, z); t -= v; if (Math.abs(v) < 0.001) break; }
      g[0] = d[0]; g[1] = d[1]; g[2] = d[2];
      const c = paint(x, y, z, g), o = (j * size + i) * 4;
      for (let q = 0; q < 3; q++) data[o + q] = Math.round(255 * Math.pow(Math.max(0, Math.min(1, c[q])), 1 / 2.2)); data[o + 3] = 255;
    }
    const tex = new THREE.DataTexture(data, size, size); tex.needsUpdate = true; faces.push(tex);
  }
  const cube = new THREE.CubeTexture(faces); cube.format = THREE.RGBAFormat; cube.colorSpace = THREE.SRGBColorSpace; cube.generateMipmaps = true; cube.minFilter = THREE.LinearMipmapLinearFilter; cube.magFilter = THREE.LinearFilter; cube.needsUpdate = true;
  return cube;
}

// 짧은 털: 같은 형상을 조금씩 부풀려 겹쳐 그리고, 무늬 그림의 높낮이에 따라 솎아 냅니다.
let noiseTex;
function furNoise() {
  if (noiseTex) return noiseTex;
  const n = 32, d = new Uint8Array(n * n * n); let a = 7;
  for (let i = 0; i < d.length; i++) { a = (Math.imul(a, 1664525) + 1013904223) | 0; d[i] = (a >>> 24) & 255; }
  noiseTex = new THREE.Data3DTexture(d, n, n, n); noiseTex.format = THREE.RedFormat; noiseTex.minFilter = noiseTex.magFilter = THREE.LinearFilter; noiseTex.wrapS = noiseTex.wrapT = noiseTex.wrapR = THREE.RepeatWrapping; noiseTex.unpackAlignment = 1; noiseTex.needsUpdate = true; return noiseTex;
}
export const BEND = `
  uniform vec3 uBend;
  vec3 bendTail(vec3 p){ float t = max(0.0, -p.z); float k = t*t; p.x += uBend.x*k; p.y += uBend.y*k; p.x += sin(t*5.0 - uBend.z)*0.035*t; return p; }`;

export function furMaterial({ cube = null, center = [0, 0, 0], length = 0.045, shells = 10, density = 46, bend = null, color = 0xffffff }) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.95, vertexColors: !cube });
  m.userData.shells = { value: shells };
  m.customProgramCacheKey = () => `fur${cube ? 'c' : 'v'}${bend ? 'b' : ''}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uLen: { value: length }, uShells: m.userData.shells, uDens: { value: density }, uNoise: { value: furNoise() }, uCenter: { value: new THREE.Vector3(...center) } });
    if (cube) s.uniforms.uCube = { value: cube }; if (bend) s.uniforms.uBend = bend;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      uniform float uLen, uShells; varying vec3 vRest; varying float vShell; ${bend ? BEND : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vRest = position; vShell = float(gl_InstanceID)/uShells;
      transformed += objectNormal*uLen*vShell; transformed.y -= uLen*0.45*vShell*vShell; ${bend ? 'transformed = bendTail(transformed);' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler3D; uniform sampler3D uNoise; uniform float uDens; uniform vec3 uCenter; varying vec3 vRest; varying float vShell; ${cube ? 'uniform samplerCube uCube;' : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      ${cube ? 'diffuseColor.rgb *= texture(uCube, vRest-uCenter).rgb;' : ''}
      float strand = texture(uNoise, vRest*uDens/32.0*1.7).r*0.75 + texture(uNoise, vRest*uDens/32.0*0.6+0.37).r*0.35;
      if (vShell > 0.001 && strand < vShell*0.8+0.17) discard;
      diffuseColor.rgb *= mix(0.66, 1.1, vShell) * (0.9 + 0.2*strand);`)
      .replace('#include <opaque_fragment>', `
      float rim = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 2.5); outgoingLight += diffuseColor.rgb*rim*0.35;
      #include <opaque_fragment>`);
  };
  return m;
}
export function furMesh(geo, mat, shells) {
  const g = new THREE.Group(), m = new THREE.InstancedMesh(geo, mat, shells), id = new THREE.Matrix4();
  for (let i = 0; i < shells; i++) m.setMatrixAt(i, id);
  m.receiveShadow = true; m.frustumCulled = false; g.add(m);
  // 그림자는 겹친 털 대신 형상 하나로만 드리웁니다.
  const cast = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); cast.castShadow = true; g.add(cast);
  return g;
}
