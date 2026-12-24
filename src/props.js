// 장애물 모양. 월드와 도움말 그림이 함께 씁니다. 외부 모델 없이 코드로 만듭니다.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const sstep = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
export const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
export const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
export const tint = (geo, hex) => { const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo; };
export const join = (list) => mergeGeometries(list.map((g) => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); q.deleteAttribute('uv1'); return q; }));
export const lumpy = (r, det, amp, seed) => { const g = new THREE.IcosahedronGeometry(r, det), p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const f = 1 + amp * (noise(v.x * 1.4 / r + seed, v.y * 1.4 / r + v.z * 1.1 / r) - 0.5) * 2; v.multiplyScalar(f); p.setXYZ(i, v.x, v.y, v.z); } return g; };
// 위를 보는 면에 눈을 얹습니다.
export const capColor = (g, base, cap = '#f7fbff', level = 0.45) => { g.computeVertexNormals(); const N = g.attributes.normal, a = new THREE.Color(base), b = new THREE.Color(cap), c = new Float32Array(N.count * 3), q = new THREE.Color(); for (let i = 0; i < N.count; i++) { q.copy(a).lerp(b, sstep(level, level + 0.12, N.getY(i))); c[i * 3] = q.r; c[i * 3 + 1] = q.g; c[i * 3 + 2] = q.b; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
export const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
export const iceMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.05, flatShading: true, emissive: '#2f8fe0', emissiveIntensity: 0.32 });
