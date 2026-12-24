// 썰매 여섯 종류와 보드. 앞은 +z, 바닥은 y = 0 입니다. seat: 앉는 높이(서서 타면 발바닥 높이), rope: 끈을 묶는 자리(오른쪽 기준), stand: 옆으로 서서 탐
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { ball, blend, sculpt } from './sculpt.js';

const rgb = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const std = (color, roughness = 0.5, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const gloss = (roughness = 0.3) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness });
const box = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 3, r);
const rbox = (cx, cy, cz, hx, hy, hz, r) => (x, y, z) => { const a = Math.abs(x - cx) - hx + r, b = Math.abs(y - cy) - hy + r, c = Math.abs(z - cz) - hz + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - r; };
// 옆에서 본 선([z, y] 점들)을 두께만큼 벌리고 폭만큼 늘인 판
function ribbon(points, thick, width, bevel = 0.012) {
  const c = new THREE.CatmullRomCurve3(points.map(([z, y]) => new THREE.Vector3(z, y, 0))).getSpacedPoints(60), a = [], b = [], h = thick / 2;
  c.forEach((p, i) => { const q = c[Math.max(0, i - 1)], r = c[Math.min(60, i + 1)], l = Math.hypot(r.x - q.x, r.y - q.y), nx = (-(r.y - q.y) / l) * h, ny = ((r.x - q.x) / l) * h; a.push(new THREE.Vector2(p.x + nx, p.y + ny)); b.unshift(new THREE.Vector2(p.x - nx, p.y - ny)); });
  return toCreasedNormals(new THREE.ExtrudeGeometry(new THREE.Shape([...a, ...b]), { depth: width - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 1 }), 0.7).rotateY(-Math.PI / 2).translate(width / 2 - bevel, 0, 0);
}
// 경계를 부드럽게 섞어 칠합니다. on(값): 0 보다 작으면 1, 크면 0
const on = (v, soft = 0.022) => { const t = Math.max(0, Math.min(1, 0.5 - v / soft)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const cache = {}, once = (key, make) => (cache[key] ??= make());

export const SLEDS = {
  // 나무 썰매
  wood: { seat: 0.36, rope: [0.37, 0.43, 0.72], build(add, c) {
    const wood = std('#d99a55', 0.6), wood2 = std('#c07f42', 0.65), paint = std(c.main, 0.28), bolt = std('#b9c6d3', 0.3, 0.6);
    for (let i = 0; i < 4; i++) add(box(0.215, 0.07, 1.62, 0.03), i % 2 ? wood2 : wood, (i - 1.5) * 0.225, 0.33, 0);
    const run = ribbon([[-0.95, 0.13], [-0.8, 0.045], [-0.5, 0.02], [0.45, 0.02], [0.82, 0.07], [1.07, 0.26], [1.08, 0.48], [0.92, 0.57], [0.82, 0.5]], 0.084, 0.094);
    for (const s of [-1, 1]) { add(run, paint, s * 0.4, 0, 0); for (const z of [-0.52, 0.42]) { add(box(0.08, 0.27, 0.12), wood2, s * 0.4, 0.17, z); for (const y of [0.13, 0.24]) add(new THREE.SphereGeometry(0.02, 8, 6), bolt, s * 0.442, y, z); } add(new THREE.TorusGeometry(0.045, 0.016, 8, 16), paint, s * 0.368, 0.42, 0.72); }
    for (const z of [-0.52, 0.42]) add(box(0.86, 0.07, 0.11), wood2, 0, 0.275, z);
  } },
  // 산타 썰매: 앞뒤가 말려 올라간 옆판과 금색 날
  sleigh: { seat: 0.33, rope: [0.3, 0.52, 0.9], build(add, c) {
    const body = std(c.main, 0.35), dark = std(c.deep, 0.5), gold = std('#f0b429', 0.28, 0.35), s = new THREE.Shape(); s.moveTo(-0.7, 0.2); s.lineTo(0.55, 0.2); s.bezierCurveTo(0.95, 0.2, 1.14, 0.42, 1.03, 0.58); s.bezierCurveTo(0.95, 0.68, 0.8, 0.62, 0.81, 0.53); s.bezierCurveTo(0.78, 0.42, 0.5, 0.38, 0.2, 0.39); s.bezierCurveTo(-0.25, 0.44, -0.5, 0.5, -0.66, 0.68); s.bezierCurveTo(-0.76, 0.8, -1.0, 0.8, -1.0, 0.62); s.bezierCurveTo(-0.98, 0.42, -0.85, 0.2, -0.7, 0.2);
    const side = new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelSize: 0.016, bevelThickness: 0.016, bevelSegments: 3, curveSegments: 16 }).rotateY(-Math.PI / 2).translate(0.02, 0, 0), pts = s.getSpacedPoints(90).map((p) => new THREE.Vector3(0, p.y, p.x)), trim = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 120, 0.022, 7, true);
    for (const x of [-0.42, 0.42]) { add(side, body, x, 0, 0); add(trim, gold, x + Math.sign(x) * 0.035, 0, 0); add(ribbon([[-1.0, 0.1], [-0.8, 0.04], [0.5, 0.04], [0.98, 0.1], [1.25, 0.32], [1.2, 0.55], [1.06, 0.5]], 0.055, 0.06), gold, x * 0.86, 0, 0); for (const z of [-0.5, 0.42]) add(box(0.045, 0.2, 0.06), gold, x * 0.86, 0.13, z); }
    add(box(0.82, 0.06, 1.35), dark, 0, 0.24, -0.06); add(ribbon([[-0.72, 0.24], [-0.88, 0.4], [-0.92, 0.6]], 0.05, 0.82), body, 0, 0, 0); add(ribbon([[0.55, 0.22], [0.84, 0.28], [0.98, 0.42], [0.99, 0.52]], 0.05, 0.82), body, 0, 0, 0); add(box(0.66, 0.1, 0.62, 0.05), std('#fff1dc', 0.9), 0, 0.29, -0.24);
  } },
  // 봅슬레이: 매끈한 통 모양
  bob: { seat: 0.27, rope: [0.17, 0.52, 0.6], build(add, c) {
    const main = rgb(c.main), white = rgb('#ffffff'), deep = rgb(c.deep);
    add(once(`bob${c.main}`, () => { const out = blend(0.16, rbox(0, 0.26, -0.16, 0.44, 0.2, 0.76, 0.17), ball(0, 0.3, 0.6, 0.37, 0.22, 0.56)), hole = rbox(0, 0.5, -0.16, 0.35, 0.31, 0.65, 0.17); return sculpt((x, y, z) => Math.max(out(x, y, z), -hole(x, y, z)), [-0.56, -0.02, -1.04, 0.56, 0.64, 1.28], 0.026, (x, y, z) => { if (-hole(x, y, z) > -0.012) return deep; const ax = Math.abs(x), nose = on(0.47 - z), side = on(0.36 - ax); return mix(main, white, Math.max(nose * on(Math.abs(ax - 0.1) - 0.045), side * (1 - nose) * on((Math.hypot((z + 0.22) / 0.2, (y - 0.27) / 0.14) - 1) * 0.15), on(Math.abs(y - 0.12) - 0.026))); }); }), gloss(0.22), 0, 0, 0);
    const steel = std('#c5d2de', 0.25, 0.7); for (const x of [-0.27, 0.27]) add(ribbon([[-0.86, 0.07], [-0.7, 0.03], [0.6, 0.03], [0.85, 0.08], [1.0, 0.18]], 0.045, 0.06), steel, x, 0, 0);
    add(new THREE.TorusGeometry(0.12, 0.024, 10, 28), std('#2b2f3a', 0.6), 0, 0.6, 0.44);
  } },
  // 도넛 튜브
  donut: { seat: 0.25, legUp: 0.3, rope: [0.4, 0.42, 0.44], build(add, c) {
    const glaze = rgb(c.main), dough = rgb('#dda35b'), R = 0.56;
    add(once(`donut${c.main}`, () => sculpt((x, y, z) => Math.hypot(Math.hypot(x, z / 1.14) - R, (y - 0.2) * 0.95) - 0.195, [-0.84, -0.06, -0.94, 0.84, 0.48, 0.94], 0.034, (x, y, z) => mix(dough, glaze, on(0.19 + 0.032 * Math.sin(Math.atan2(x, z) * 9) - y, 0.03)))), gloss(0.35), 0, 0, 0);
    add(new THREE.CylinderGeometry(0.44, 0.44, 0.06, 32).scale(1, 1, 1.14), std('#c98d48', 0.7), 0, 0.13, 0);
    const n = 84, m = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.014, 0.05, 3, 6), std('#ffffff', 0.4), n), o = new THREE.Object3D(), col = ['#ffffff', '#ffd23f', '#3ec1d3', '#7a55d8', '#ff5a3c'], up = new THREE.Vector3(0, 1, 0), nor = new THREE.Vector3(), spin = new THREE.Quaternion();
    for (let i = 0; i < n; i++) { const a = i * 2.39996, b = 0.45 + ((i * 0.7549) % 1) * 2.25, rr = R + Math.cos(b) * 0.197; o.position.set(Math.sin(a) * rr, 0.2 + Math.sin(b) * 0.205, Math.cos(a) * rr * 1.14); nor.set(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)); o.quaternion.setFromUnitVectors(up, nor).multiply(spin.setFromEuler(new THREE.Euler(Math.PI / 2, i * 1.7, 0, 'YXZ'))); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, new THREE.Color(col[i % 5])); }
    m.frustumCulled = false; add(m, null, 0, 0, 0);
  } },
  // 접시 썰매
  saucer: { seat: 0.2, rope: [0.52, 0.4, 0.42], build(add, c) {
    const main = rgb(c.main), light = rgb(c.deep), rim = rgb('#ffcf3f'), bowl = ball(0, 0.47, 0, 0.8, 0.42, 0.86);
    add(once(`saucer${c.main}`, () => sculpt((x, y, z) => Math.min(Math.max(Math.abs(bowl(x, y, z)) - 0.028, y - 0.37), Math.hypot((Math.hypot(x / 0.777, z / 0.835) - 1) * 0.8, y - 0.37) - 0.045), [-0.92, -0.02, -0.98, 0.92, 0.48, 0.98], 0.034, (x, y, z) => { const q = Math.hypot(x / 0.777, z / 0.835); return q > 0.93 && y > 0.31 ? rim : mix(main, light, Math.max(on(Math.abs(q - 0.66) - 0.05, 0.04), on(Math.abs(q - 0.86) - 0.025, 0.04))); })), gloss(0.25), 0, 0, 0);
  } },
  // 널썰매: 앞이 둥글게 말린 넓은 판
  toboggan: { seat: 0.21, rope: [0.36, 0.44, 0.94], build(add, c) {
    const a = std(c.main, 0.4), b = std(c.deep, 0.45), g = once('toboggan', () => ribbon([[-1.12, 0.05], [-0.6, 0.045], [0.5, 0.045], [0.88, 0.07], [1.1, 0.2], [1.12, 0.36], [0.98, 0.46], [0.84, 0.39]], 0.055, 0.178, 0.014));
    for (let i = 0; i < 5; i++) add(g, i % 2 ? b : a, (i - 2) * 0.183, 0, 0); const wood = std('#a8672f', 0.65); for (const z of [-0.85, 0.45]) add(box(0.94, 0.05, 0.09), wood, 0, 0.09, z); add(box(0.94, 0.05, 0.07), wood, 0, 0.47, 0.97);
    add(box(0.7, 0.1, 0.74, 0.05), std('#fff1dc', 0.9), 0, 0.13, -0.2);
  } },
  // 스노보드: 앞뒤가 둥글게 들린 판과 발을 묶는 자리 둘
  board: { seat: 0.095, rope: null, stand: true, build(add, c) {
    const main = rgb(c.main), deep = rgb(c.deep), hot = rgb('#ff8a3c'), white = rgb('#ffffff'), L = 1.16, rise = (z) => 0.035 + 0.17 * Math.max(0, (Math.abs(z) - 0.62) / 0.54) ** 1.9, half = (z) => 0.235 + 0.035 * Math.min(1, z * z);
    add(once(`board${c.main}`, () => sculpt((x, y, z) => { const w = half(z), rim = Math.hypot(x, Math.max(0, Math.abs(z) - (L - w)) * 0.92) - w, up = Math.abs(y - rise(z)) - 0.03; return Math.hypot(Math.max(rim + 0.02, 0), Math.max(up + 0.02, 0)) + Math.min(Math.max(rim + 0.02, up + 0.02), 0) - 0.02; }, [-0.4, -0.05, -1.26, 0.4, 0.4, 1.26], 0.023, (x, y, z, n) => { const w = half(z), rim = Math.hypot(x, Math.max(0, Math.abs(z) - (L - w)) * 0.92) - w; if (n[1] < -0.2) return main;  const q = Math.abs(z) + x * 0.55; return mix(mix(mix(deep, main, on(Math.abs(q - 0.68) - 0.075, 0.03)), hot, on(Math.abs(q - 0.82) - 0.03, 0.03)), white, on(-0.045 - rim, 0.03)); })), gloss(0.24), 0, 0, 0);
    const dark = std('#2b2f3a', 0.55), cup = std('#2b2f3a', 0.55); cup.side = THREE.DoubleSide; // 뒤꿈치 받침
    for (const z of [-0.37, 0.37]) { add(box(0.4, 0.035, 0.23, 0.015), dark, 0, 0.078, z); add(new THREE.CylinderGeometry(0.175, 0.16, 0.17, 20, 1, true, Math.PI, Math.PI), cup, 0, 0.17, z); }
  } },
};
export function makeSled({ type, ...colors }) {
  const g = new THREE.Group(); SLEDS[type].build((geo, mat, x, y, z) => { const m = mat ? new THREE.Mesh(geo, mat) : geo; m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; }, colors); return g;
}
