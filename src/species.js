// 동물 여섯 마리와 숨은 친구(누)의 생김새와 차림. 기준 그림(art/*-turnaround.png)의 비율과 무늬를 옮겼습니다. 앞은 +z, 머리 가운데가 원점입니다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ball, limb, blend, mirror, sculpt, paintCube } from './sculpt.js';

const rgb = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const sstep = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
// 타원 안이면 1, 밖이면 0
const spot = (x, y, cx, cy, rx, ry, tilt = 0, soft = 0.18) => { const c = Math.cos(tilt), s = Math.sin(tilt), dx = x - cx, dy = y - cy, u = (dx * c + dy * s) / rx, v = (-dx * s + dy * c) / ry; return 1 - sstep(1 - soft, 1 + soft, Math.hypot(u, v)); };
const dot3 = (x, y, z, c, r) => 1 - sstep(r * 0.88, r * 1.08, Math.hypot(x - c[0], y - c[1], z - c[2]));
const CREAM = rgb('#fff1dc'), DARK = rgb('#3d231c'), PINK = rgb('#e79a86');

const HEAD = [-0.66, -0.52, -0.56, 0.66, 0.56, 0.64], BODY = [-0.52, -0.14, -0.48, 0.52, 0.76, 0.52];
// 웃는 입: 얼굴 위에 얹는 가는 줄. 가운데가 처진 한 줄, 또는 코 밑에서 갈라지는 두 줄. [x, y] 점들의 목록입니다.
const span = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
const smile = (my, w) => [span(14, (t) => { const u = t * 2 - 1; return [u * w, my - 0.036 * (1 - u * u)]; })];
const split = (top, my, w) => [span(4, (t) => [0, top + (my - top) * t]), ...[-1, 1].map((s) => span(10, (t) => [s * w * t, my - 0.032 * Math.sin(t * Math.PI * 0.92)]))];
const onFace = (head, x, y) => { let z = 0.9; for (let i = 0; i < 50; i++) z -= head(x, y, z) * 0.8; return new THREE.Vector3(x, y, z + 0.018); };
function mouthGeo(head, lines) {
  return mergeGeometries(lines.map((l) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(l.map(([x, y]) => onFace(head, x, y))), 30, 0.0095, 6)));
}
const dots = (ax, y, list, r = 0.0145) => list.some(([x, q]) => Math.hypot(ax - x, y - q) < r);
const tube = (L, R) => (x, y, z) => { const t = Math.max(0, Math.min(1, -z / L)), over = Math.max(0, z, -z - L); return (Math.hypot(x, y, over) - R(t)) * 0.85; };
const pads = (x, y, big, small) => Math.max(spot(x, y, 0.03, 0.04, big, big * 0.92), spot(x, y, -0.035, 0.145, small, small * 1.25), spot(x, y, 0.03, 0.17, small, small * 1.25), spot(x, y, 0.095, 0.145, small, small * 1.25));

const sitBody = mirror(blend(0.16, ball(0, 0.4, 0, 0.27, 0.27, 0.235), ball(0, 0.2, 0, 0.34, 0.24, 0.31), ball(0.17, 0.14, 0.14, 0.17, 0.14, 0.18)));
const pawArm = blend(0.07, limb([0, 0, 0], [0.02, -0.16, 0.14], 0.1, 0.085), limb([0.02, -0.16, 0.14], [-0.04, -0.17, 0.33], 0.085, 0.09), ball(-0.045, -0.165, 0.36, 0.105, 0.1, 0.105));
const pawLeg = blend(0.08, limb([0, 0, 0], [0.03, 0.0, 0.34], 0.14, 0.105), ball(0.03, 0.075, 0.4, 0.115, 0.17, 0.1));
const ARM = [-0.24, -0.36, -0.18, 0.2, 0.18, 0.56], LEG = [-0.24, -0.24, -0.22, 0.28, 0.36, 0.6];

// ── 모자: 머리 모양을 off 만큼 부풀린 뒤 앞이 높고 뒤가 낮은 선(edge) 위만 남깁니다.
const tint = (geo, hex) => { const c = rgb(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo; };
const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };
const edge = (z, y0, tilt) => y0 + tilt * z, crown = (head, off, y0, tilt) => (x, y, z) => smax(head(x, y, z) - off, edge(z, y0, tilt) - y, 0.03);
const brim = (head, off, half, y0, tilt) => (x, y, z) => smax(head(x, y, z) - off, Math.abs(y - edge(z, y0, tilt)) - half, 0.07);
// 초승달 깃털 무늬
const moon = (x, y, list, r = 0.05) => list.some(([a, b]) => Math.abs(Math.hypot(x - a, y - b) - r) < 0.013 && y < b - r * 0.25);
// 등뼈 판: 몸에서 솟은 둥근 세모
const plates = (list) => list.map(([y, z, dy, dz, r]) => limb([0, y, z], [0, y + dy, z + dz], r, r * 0.3));

const MAKE = {
  redpanda() {
    const RUST = rgb('#cf5a21'), DEEP = rgb('#a63c14'), WINE = rgb('#6e2414');
    const head = mirror(blend(0.16, ball(0, 0.06, -0.02, 0.46, 0.41, 0.43), ball(0.27, -0.14, 0.05, 0.27, 0.21, 0.3), ball(0, -0.17, 0.3, 0.2, 0.15, 0.17), ball(0.42, -0.14, 0.0, 0.15, 0.125, 0.17)));
    const face = (x, y, z) => {
      const ax = Math.abs(x); let c = mix(RUST, DEEP, sstep(0.15, -0.35, y) * 0.4); if (z <= -0.12) return c; const f = sstep(-0.12, -0.06, z);
      c = mix(c, WINE, f * spot(ax, y, 0.3, -0.2, 0.085, 0.24, 0.16, 0.07)); c = mix(c, CREAM, f * spot(ax, y, 0.445, -0.13, 0.125, 0.185, 0.12, 0.05)); c = mix(c, CREAM, f * spot(ax, y, 0.165, 0.185, 0.062, 0.05, 0.2, 0.08));
      c = mix(c, CREAM, f * spot(ax, y, 0, -0.215, 0.235, 0.185, 0, 0.045)); c = mix(c, CREAM, f * spot(ax, y, 0, -0.06, 0.1, 0.075, 0, 0.08));
      return mix(c, PINK, f * 0.3 * spot(ax, y, 0.42, -0.15, 0.07, 0.06, 0, 0.7));
    };
    const ear = (x, y, z) => { const w = 0.185 * Math.sqrt(Math.max(0.02, 1 - Math.max(0, (y + 0.1) / 0.36))) + 0.012, r = 0.07; const qx = Math.max(0, Math.abs(x) - Math.max(0.01, w - r)), qy = Math.max(0, y - 0.13, -0.16 - y), qz = Math.max(0, Math.abs(z + x * x * 0.8) - 0.012); return (Math.hypot(qx, qy, qz) - r) * 0.8; };
    const L = 0.92;
    return {
      head, face,
      ear: { geo: sculpt(ear, [-0.32, -0.32, -0.2, 0.32, 0.32, 0.18], 0.027, (x, y, z, n) => { const inner = sstep(0.02, -0.02, Math.abs(x) - 0.098 * Math.sqrt(Math.max(0, 1 - Math.max(0, (y + 0.1) / 0.225)))) * (y < 0.125 ? 1 : 0); return n[2] > 0.25 ? mix(CREAM, DARK, inner) : CREAM; }), at: [0.37, 0.4, -0.05], turn: 0.3, out: 0.42 },
      body: sculpt(sitBody, BODY, 0.036, (x, y, z) => mix(RUST, DARK, sstep(-0.02, 0.1, z - Math.abs(x) * 0.25 + (0.25 - y) * 0.12))),
      arm: sculpt(pawArm, ARM, 0.03, () => DARK), leg: sculpt(pawLeg, LEG, 0.032, (x, y, z, n) => (n[2] > 0.75 && z > 0.44 ? mix(DARK, PINK, 0.75 * pads(x, y, 0.06, 0.024)) : DARK)),
      tail: { geo: sculpt(tube(L, (t) => 0.1 + 0.135 * sstep(0, 0.7, t)), [-0.34, -0.34, -L - 0.32, 0.34, 0.34, 0.2], 0.034, (x, y, z) => { const t = -z / (L + 0.235), w = Math.sin((t - 0.105) * Math.PI * 2 * 4.6); return t > 0.86 ? DARK : t < 0.1 ? RUST : mix(RUST, DARK, sstep(-0.12, 0.12, w)); }), at: [0, 0.17, -0.24], lift: 0.42, sway: 1 },
      eye: { at: [0.215, 0.035, 0.375], size: 1 }, nose: { color: '#2a1512', size: [0.076, 0.049, 0.042], at: [0, -0.1, 0.478] }, gog: { y: 0.345, z: 0.385, lens: '#ffb52e' }, mouth: smile(-0.195, 0.085), neck: { type: 'scarf', color: '#12a29a' },
    };
  },
  reindeer() {
    const TAN = rgb('#bd7432'), SHADE = rgb('#9d5a22'), HOOF = rgb('#3f251d'), SHIN = rgb('#69402b'), BONE = rgb('#f0d6b4');
    const head = mirror(blend(0.16, ball(0, 0.06, -0.02, 0.425, 0.4, 0.42), ball(0.21, -0.15, 0.05, 0.26, 0.215, 0.29), ball(0, -0.18, 0.29, 0.23, 0.155, 0.19)));
    const face = (x, y, z) => {
      const ax = Math.abs(x); let c = mix(TAN, SHADE, sstep(0.1, -0.35, y) * 0.3); if (z <= 0) return c; const f = sstep(0, 0.08, z);
      c = mix(c, CREAM, f * spot(ax, y, 0, -0.27, 0.315, 0.215, 0, 0.04)); c = mix(c, CREAM, f * spot(ax, y, 0.17, 0.18, 0.055, 0.042, -0.1, 0.08));
      return mix(c, PINK, f * 0.28 * spot(ax, y, 0.35, -0.1, 0.07, 0.05, 0, 0.7));
    };
    const ear = blend(0.04, ball(0, 0.16, 0, 0.12, 0.2, 0.062), limb([0, 0, 0], [0, 0.31, -0.01], 0.055, 0.045));
    const horn = blend(0.07, limb([0, -0.05, 0], [0.03, 0.15, 0], 0.062, 0.06), limb([0.03, 0.14, 0], [-0.075, 0.31, 0.01], 0.058, 0.066), limb([0.03, 0.14, 0], [0.17, 0.35, -0.02], 0.058, 0.07));
    return {
      head, face,
      ear: { geo: sculpt(ear, [-0.22, -0.12, -0.14, 0.22, 0.44, 0.14], 0.026, (x, y, z, n) => mix(TAN, CREAM, n[2] > 0.15 ? spot(x, y, 0, 0.165, 0.075, 0.15, 0, 0.1) : 0)), at: [0.39, 0.16, -0.04], turn: 0.15, out: 1.3 },
      extra: [-1, 1].map((s) => ({ geo: 'horn', at: [s * 0.2, 0.43, -0.05], side: s })), hornGeo: sculpt(horn, [-0.2, -0.16, -0.14, 0.3, 0.48, 0.14], 0.027, () => BONE),
      body: sculpt(sitBody, BODY, 0.036, (x, y, z) => (z > 0 ? mix(TAN, CREAM, spot(x, y, 0, 0.3, 0.2, 0.27, 0, 0.06)) : mix(TAN, CREAM, spot(x, y, 0, 0.1, 0.16, 0.12, 0, 0.08)))),
      arm: sculpt(pawArm, ARM, 0.03, (x, y, z) => mix(TAN, HOOF, sstep(0.245, 0.265, z))), leg: sculpt(blend(0.08, limb([0, 0, 0], [0.03, 0.0, 0.34], 0.14, 0.105), ball(0.03, 0.06, 0.4, 0.12, 0.155, 0.1)), LEG, 0.032, (x, y, z, n) => (z > 0.31 ? (n[2] > 0.7 && Math.abs(x - 0.03) < 0.012 ? DARK : HOOF) : mix(TAN, SHIN, sstep(0.13, 0.15, z)))),
      tail: { geo: sculpt(tube(0.15, (t) => 0.085 - 0.02 * t), [-0.2, -0.2, -0.32, 0.2, 0.2, 0.16], 0.028, (x, y, z, n) => mix(CREAM, TAN, sstep(-0.05, 0.05, y))), at: [0, 0.27, -0.25], lift: 0.75, sway: 0.4 },
      eye: { at: [0.195, 0.03, 0.368], size: 1 }, nose: { color: '#d11f3f', size: [0.1, 0.09, 0.085], at: [0, -0.075, 0.485], soft: true, glow: '#ff2038' }, neck: { type: 'scarf', color: '#c9253a', stripe: 'band' },
      bulbs: [[-0.02, 0.1, 0.075, '#ffd23f'], [0.075, 0.22, 0.07, '#3ec1d3'], [-0.075, 0.34, 0.06, '#ff5a3c'], [0.185, 0.36, 0.05, '#7fe06a']], mouth: smile(-0.2, 0.1),
    };
  },
  otter() {
    const COCOA = rgb('#6a3d2e'), SHADE = rgb('#54301f'), LIGHT = rgb('#b07a58');
    const head = mirror(blend(0.16, ball(0, 0.05, -0.03, 0.46, 0.385, 0.43), ball(0.28, -0.12, 0.04, 0.27, 0.215, 0.31), ball(0, -0.15, 0.29, 0.25, 0.17, 0.19)));
    const face = (x, y, z) => {
      const ax = Math.abs(x); let c = mix(COCOA, SHADE, sstep(0.2, -0.35, y) * 0.3); if (z <= -0.03) return c; const f = sstep(-0.03, 0.02, z);
      c = mix(c, CREAM, f * Math.max(spot(ax, y, 0.24, -0.225, 0.36, 0.215, 0.1, 0.035), spot(ax, y, 0, -0.27, 0.32, 0.22, 0, 0.035))); c = mix(c, LIGHT, f * spot(ax, y, 0.2, 0.17, 0.05, 0.021, 0.12, 0.12));
      if (dots(ax, y, [[0.275, -0.12], [0.335, -0.09], [0.335, -0.155]])) return DARK;
      return mix(c, PINK, f * 0.25 * spot(ax, y, 0.42, -0.14, 0.07, 0.06, 0, 0.7));
    };
    const L = 1.0;
    return {
      head, face,
      ear: { geo: sculpt(ball(0, 0, 0, 0.105, 0.105, 0.07), [-0.18, -0.18, -0.14, 0.18, 0.18, 0.14], 0.026, (x, y, z, n) => mix(COCOA, SHADE, n[2] > 0.4 ? spot(x, y, 0, 0, 0.06, 0.06) : 0)), at: [0.465, 0.17, -0.06], turn: 0.35, out: 0.5 },
      body: sculpt(sitBody, BODY, 0.036, (x, y, z) => (z > 0 ? mix(COCOA, CREAM, spot(x, y, 0, 0.32, 0.215, 0.28, 0, 0.06)) : COCOA)),
      arm: sculpt(pawArm, ARM, 0.03, () => COCOA), leg: sculpt(blend(0.08, limb([0, 0, 0], [0.03, 0.0, 0.34], 0.14, 0.105), ball(0.03, 0.07, 0.4, 0.135, 0.165, 0.085)), LEG, 0.032, (x, y, z, n) => (n[2] > 0.75 && z > 0.43 ? mix(COCOA, PINK, 0.6 * pads(x, y, 0.06, 0.024)) : COCOA)),
      tail: { geo: sculpt(tube(L, (t) => 0.205 - 0.135 * t), [-0.34, -0.34, -L - 0.16, 0.34, 0.34, 0.28], 0.036, () => COCOA), at: [0, 0.18, -0.2], lift: 0.13, sway: 0.85, curl: -0.28 },
      eye: { at: [0.215, 0.05, 0.368], size: 0.96 }, nose: { color: '#3a211b', size: [0.128, 0.076, 0.062], at: [0, -0.055, 0.468], soft: true }, neck: { type: 'none' },
      wear: [
        { on: 'head', skin: 'gloss', geo: sculpt((x, y, z) => Math.min(crown(head, 0.062, 0.12, 0.34)(x, y, z), brim(head, 0.085, 0.028, 0.125, 0.34)(x, y, z)), [-0.68, -0.2, -0.64, 0.68, 0.62, 0.6], 0.03, (x, y, z) => mix(rgb('#2b2f3a'), mix(rgb('#ffc21f'), rgb('#ffffff'), sstep(0.055, 0.03, Math.abs(Math.abs(x) - 0.1))), sstep(-0.012, 0.022, y - edge(z, 0.165, 0.34)))) },
        { on: 'body', skin: 'cloth', geo: sculpt((x, y, z) => smax(smax(sitBody(x, y, z) - 0.06, Math.abs(y - 0.36) - 0.2, 0.05), 0.045 - Math.hypot(Math.max(0, Math.abs(x)), Math.min(0, z) * 9) , 0.03), [-0.5, 0.08, -0.46, 0.5, 0.64, 0.46], 0.03, (x, y, z) => mix(mix(rgb('#ff5f22'), rgb('#2b2f3a'), sstep(0.04, 0.02, Math.abs(y - 0.3))), rgb('#fff6df'), sstep(0.045, 0.022, Math.abs(y - 0.45)))) },
      ], mouth: split(-0.1, -0.185, 0.105),
    };
  },
  seal() {
    const GREY = rgb('#a5b5c9'), SHADE = rgb('#8b9cb4'), SPOT = rgb('#6d7b94'), IVORY = rgb('#fbf0e2');
    const head = mirror(blend(0.1, blend(0.16, ball(0, 0.05, -0.02, 0.45, 0.41, 0.43), ball(0.22, -0.15, 0.04, 0.27, 0.21, 0.31)), ball(0.085, -0.165, 0.345, 0.15, 0.125, 0.135)));
    const face = (x, y, z) => {
      const ax = Math.abs(x); let c = mix(GREY, SHADE, sstep(0.1, -0.35, y) * 0.3);
      for (const [p, r] of [[[0, 0.45, -0.12], 0.105], [[0.21, 0.385, -0.2], 0.062], [[0.33, 0.27, -0.24], 0.05], [[0.13, 0.36, -0.33], 0.045]]) c = mix(c, SPOT, dot3(ax, y, z, p, r));
      if (z <= 0) return c; const f = sstep(0, 0.06, z);
      c = mix(c, SPOT, f * Math.max(spot(ax, y, 0, 0.185, 0.055, 0.045, 0, 0.1), spot(ax, y, 0.115, 0.165, 0.026, 0.024, 0, 0.15), spot(ax, y, 0.405, -0.08, 0.05, 0.06, 0, 0.1)));
      c = mix(c, IVORY, f * spot(ax, y, 0, -0.27, 0.32, 0.2, 0, 0.05)); c = mix(c, IVORY, f * spot(ax, y, 0, -0.17, 0.235, 0.14, 0, 0.05));
      return dots(ax, y, [[0.125, -0.155], [0.175, -0.135], [0.18, -0.185]], 0.0125) ? DARK : c;
    };
    const body = mirror(blend(0.16, ball(0, 0.39, 0, 0.275, 0.28, 0.245), ball(0, 0.19, -0.01, 0.38, 0.26, 0.345), ball(0.15, 0.13, 0.14, 0.17, 0.13, 0.18)));
    const fan = [0, 0, 0].map((_, i) => limb([0.03, -0.02, 0.36], [0.03 + (i - 1) * 0.115, 0.185 - Math.abs(i - 1) * 0.03, 0.4], 0.075, 0.062));
    return {
      head, face, ear: null,
      body: sculpt(body, [-0.56, -0.16, -0.52, 0.56, 0.78, 0.52], 0.036, (x, y, z) => { if (z > 0) return mix(GREY, IVORY, spot(x, y, 0, 0.29, 0.235, 0.29, 0, 0.05)); let c = GREY; for (const [p, r] of [[[0, 0.41, -0.25], 0.09], [[0.23, 0.33, -0.2], 0.055], [[0.14, 0.23, -0.33], 0.05]]) c = mix(c, SPOT, dot3(Math.abs(x), y, z, p, r)); return c; }),
      arm: sculpt(blend(0.08, limb([0, 0, 0], [0.03, -0.14, 0.16], 0.095, 0.1), ball(-0.02, -0.17, 0.32, 0.075, 0.105, 0.15)), ARM, 0.03, () => GREY),
      leg: sculpt(blend(0.05, limb([0, 0, 0], [0.03, 0.0, 0.32], 0.135, 0.095), ...fan), [-0.26, -0.24, -0.22, 0.32, 0.36, 0.6], 0.03, () => GREY),
      tail: { geo: sculpt(tube(0.13, (t) => 0.085 - 0.025 * t), [-0.2, -0.2, -0.32, 0.2, 0.2, 0.16], 0.028, () => GREY), at: [0, 0.13, -0.31], lift: 0.25, sway: 0.4 },
      eye: { at: [0.225, 0.04, 0.372], size: 1.12 }, nose: { color: '#3a211b', size: [0.07, 0.05, 0.045], at: [0, -0.09, 0.483], soft: true }, neck: { type: 'bell' },
      wear: [{ on: 'head', skin: 'fur', length: 0.022, geo: sculpt((x, y, z) => { const hat = blend(0.14, crown(head, 0.045, 0.2, 0.3), limb([0.02, 0.4, -0.1], [0.16, 0.7, -0.2], 0.27, 0.15), limb([0.16, 0.7, -0.2], [0.45, 0.72, -0.27], 0.14, 0.075)); return Math.min(hat(x, y, z), brim(head, 0.105, 0.075, 0.215, 0.3)(x, y, z), Math.hypot(x - 0.54, y - 0.62, z + 0.29) - 0.125); }, [-0.68, -0.1, -0.68, 0.74, 0.92, 0.62], 0.034, (x, y, z) => (y < edge(z, 0.3, 0.3) || Math.hypot(x - 0.54, y - 0.62, z + 0.29) < 0.15 ? rgb('#ffffff') : rgb('#d7263d'))) }], mouth: split(-0.12, -0.2, 0.088),
    };
  },
  owl() {
    const SNOW = rgb('#f8f4ec'), SHADE = rgb('#ddd8d2'), SLATE = rgb('#76808f'), CLAW = rgb('#33343c');
    const head = mirror(blend(0.05, blend(0.16, ball(0, 0.05, -0.02, 0.47, 0.42, 0.44), ball(0.2, -0.13, 0.03, 0.28, 0.24, 0.32)), ball(0.19, -0.03, 0.27, 0.235, 0.25, 0.155)));
    const face = (x, y, z) => (z > 0 ? mix(SNOW, SHADE, 0.55 * sstep(0.03, 0, Math.abs(Math.hypot((Math.abs(x) - 0.19) / 0.235, (y + 0.03) / 0.25) - 1.0) * 0.24)) : [[0, -0.05], [0.24, -0.05], [0.12, -0.14], [0.36, -0.14], [0, -0.23], [0.24, -0.23]].some(([a, b]) => Math.hypot((Math.abs(x) - a) / 0.024, (y - b) / 0.036) < 1) ? SLATE : SNOW); // 뒤통수는 얼굴처럼 보이지 않게 작은 점무늬
    const body = mirror(blend(0.16, ball(0, 0.38, 0, 0.31, 0.29, 0.275), ball(0, 0.2, 0, 0.38, 0.25, 0.34), ball(0.16, 0.14, 0.14, 0.16, 0.13, 0.17)));
    const wing = blend(0.07, limb([0, 0, 0], [0.04, -0.15, 0.13], 0.11, 0.115), limb([0.04, -0.15, 0.13], [-0.04, -0.16, 0.34], 0.11, 0.075), ...[0, 1, 2].map((i) => limb([0.06, -0.12, 0.0 + i * 0.09], [0.1, -0.33 + i * 0.03, -0.03 + i * 0.13], 0.075, 0.045)));
    const toes = [0, 1, 2].map((i) => limb([0.03, 0.0, 0.3], [0.03 + (i - 1) * 0.085, 0.16 - Math.abs(i - 1) * 0.02, 0.37], 0.06, 0.05)), fan = [0, 1, 2, 3, 4].map((i) => limb([0, 0, 0], [(i - 2) * 0.115, -0.02, -0.34 + Math.abs(i - 2) * 0.035], 0.075, 0.062));
    return {
      head, face, ear: null, fly: true, scale: 0.98,
      body: sculpt(body, [-0.56, -0.14, -0.5, 0.56, 0.78, 0.52], 0.034, (x, y, z) => (z > 0.1 && moon(Math.abs(x), y, [[0.1, 0.4], [0.2, 0.28]], 0.045) ? SLATE : SNOW)),
      arm: sculpt(wing, [-0.26, -0.5, -0.22, 0.3, 0.2, 0.56], 0.03, (x, y, z) => (x > 0.08 && Math.abs(Math.sin(z * 17 + 1)) < 0.35 && y > -0.2 && y < -0.05 ? SLATE : SNOW)),
      leg: sculpt(blend(0.05, limb([0, 0, 0], [0.03, 0.0, 0.26], 0.14, 0.1), ...toes), [-0.24, -0.24, -0.22, 0.3, 0.34, 0.56], 0.03, (x, y, z) => mix(SNOW, CLAW, sstep(0.27, 0.29, z))),
      tail: { geo: sculpt(blend(0.03, ...fan), [-0.42, -0.2, -0.52, 0.42, 0.2, 0.16], 0.03, () => SNOW), at: [0, 0.14, -0.29], lift: 0.12, sway: 0.4 },
      eye: { at: [0.19, -0.02, 0.412], size: 1.02, turn: 0.3, iris: '#ffc21f' }, beak: { geo: sculpt(blend(0.03, limb([0, 0, 0], [0, -0.07, 0.045], 0.058, 0.045), limb([0, -0.07, 0.045], [0, -0.14, 0.03], 0.04, 0.012)), [-0.12, -0.22, -0.12, 0.12, 0.12, 0.16], 0.018, () => CLAW), at: [0, -0.07, 0.42] }, mouth: null, neck: { type: 'cape', color: '#d7263d' },
      wear: [{ on: 'head', skin: 'fur', length: 0.02, geo: sculpt((x, y, z) => { const rib = 0.006 * Math.cos(Math.atan2(x, z) * 22); return Math.min(crown(head, 0.05, 0.16, 0.3)(x, y, z) - rib, brim(head, 0.095, 0.085, 0.235, 0.3)(x, y, z) - rib, Math.hypot(x, y - 0.61, z + 0.08) - 0.145); }, [-0.68, -0.12, -0.66, 0.68, 0.8, 0.62], 0.032, (x, y, z) => (Math.hypot(x, y - 0.61, z + 0.08) < 0.165 ? rgb('#ffffff') : mix(rgb('#3f97dc'), rgb('#2b74b8'), sstep(0.2, -0.7, Math.cos(Math.atan2(x, z) * 22))))) }],
    };
  },
  croc() {
    const LEAF = rgb('#7cba2c'), SHADE = rgb('#5f9a20'), PLATE = rgb('#2f7a34'), BELLY = rgb('#f1ee7c'), WOOL = rgb('#f07a1c'), ROSE = rgb('#ff9aa2');
    const core = mirror(blend(0.07, blend(0.16, ball(0, 0.0, -0.05, 0.47, 0.36, 0.43), ball(0.25, -0.14, 0.02, 0.26, 0.2, 0.32), ball(0, -0.05, 0.37, 0.27, 0.165, 0.29), ball(0.11, 0.02, 0.52, 0.12, 0.09, 0.12)), ball(0.2, 0.31, 0.1, 0.15, 0.165, 0.155)));
    const spikes = plates([[0.3, -0.24, 0.12, -0.05, 0.085], [0.12, -0.42, 0.08, -0.1, 0.09], [-0.1, -0.44, 0.02, -0.12, 0.085], [-0.28, -0.36, -0.02, -0.11, 0.07]]), head = (x, y, z) => Math.min(core(x, y, z), ...spikes.map((f) => f(x, y, z)));
    const face = (x, y, z) => { if (z < 0 && core(x, y, z) > 0.012) return PLATE; const ax = Math.abs(x); let c = mix(LEAF, SHADE, sstep(0.0, -0.4, y) * 0.35); if (z > 0) c = mix(c, ROSE, spot(ax, y, 0.395, -0.12, 0.075, 0.08, 0, 0.12)); return c; };
    const back = plates([[0.5, -0.2, 0.05, -0.09, 0.07], [0.33, -0.27, 0.04, -0.1, 0.075]]), body = (x, y, z) => Math.min(sitBody(x, y, z), ...back.map((f) => f(x, y, z)));
    const L = 1.0, tailCore = tube(L, (t) => 0.21 - 0.145 * t), ridge = [0.12, 0.32, 0.52, 0.72, 0.9].map((t) => limb([0, 0.17 - 0.145 * t, -t * L], [0, 0.3 - 0.165 * t, -t * L - 0.05], 0.075 - 0.03 * t, 0.022)), tail = (x, y, z) => Math.min(tailCore(x, y, z), ...ridge.map((f) => f(x, y, z)));
    const mitten = blend(0.06, limb([0, 0, 0], [0.02, -0.16, 0.14], 0.095, 0.08), limb([0.02, -0.16, 0.14], [-0.04, -0.17, 0.33], 0.085, 0.1), ball(-0.045, -0.165, 0.37, 0.125, 0.12, 0.125), ball(-0.06, -0.05, 0.31, 0.05, 0.07, 0.055));
    return {
      head, face, ear: null, scale: 1.05, headBox: [-0.66, -0.52, -0.72, 0.66, 0.58, 0.82],
      body: sculpt(body, [-0.52, -0.14, -0.48, 0.52, 0.76, 0.52], 0.034, (x, y, z) => (z < 0 && sitBody(x, y, z) > 0.012 ? PLATE : z > 0 ? mix(LEAF, Math.abs(((y * 8) % 1) - 0.5) < 0.09 ? mix(BELLY, LEAF, 0.4) : BELLY, spot(x, y, 0, 0.31, 0.205, 0.28, 0, 0.06)) : LEAF)),
      arm: sculpt(mitten, [-0.26, -0.38, -0.18, 0.2, 0.18, 0.58], 0.03, (x, y, z) => mix(LEAF, WOOL, sstep(0.17, 0.19, z))), leg: sculpt(blend(0.08, limb([0, 0, 0], [0.03, 0.0, 0.34], 0.15, 0.115), ball(0.03, 0.06, 0.4, 0.13, 0.16, 0.1)), LEG, 0.032, () => LEAF),
      tail: { geo: sculpt(tail, [-0.34, -0.32, -L - 0.16, 0.34, 0.4, 0.28], 0.034, (x, y, z) => (y > 0 && tailCore(x, y, z) > 0.012 ? PLATE : LEAF)), at: [0, 0.18, -0.2], lift: 0.1, sway: 0.7, curl: -0.12 },
      eye: { at: [0.2, 0.33, 0.225], size: 1.06, turn: 0.12 }, nose: null, nostrils: { color: '#2f7a34', at: [0.105, 0.075] }, teeth: [0.2, -0.175],
      mouth: [span(18, (t) => { const u = t * 2 - 1; return [u * 0.262, -0.175 + 0.1 * u ** 6]; })], neck: { type: 'scarf', color: '#f07a1c', stripe: 'block', rings: 2 },
      wear: [{ on: 'head', skin: 'fur', length: 0.03, geo: sculpt(mirror(ball(0.51, -0.01, -0.1, 0.12, 0.17, 0.17)), [-0.72, -0.24, -0.34, 0.72, 0.22, 0.14], 0.032, () => rgb('#fff3df')) }, { on: 'head', skin: 'cloth', geo: tint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.55, 0.08, -0.1], [-0.5, 0.33, -0.1], [-0.3, 0.54, -0.1], [0, 0.61, -0.1], [0.3, 0.54, -0.1], [0.5, 0.33, -0.1], [0.55, 0.08, -0.1]].map((p) => new THREE.Vector3(...p))), 40, 0.034, 10), '#f07a1c') }],
    };
  },
  // 누: 긴 얼굴, 위로 휜 뿔, 턱수염과 갈기. 보드 위에 서므로 다리와 부츠를 따로 만듭니다.
  gnu() {
    const SLATE = rgb('#66738d'), SHADE = rgb('#56627c'), STRIPE = rgb('#3d3b4c'), COAL = rgb('#3d363d'), MUZZLE = rgb('#51464f'), IVORY = rgb('#f3dfc2'), NAVY = rgb('#22397c'), INK = rgb('#1b2c60'), MINT = rgb('#5fd39a'), WHITE = rgb('#fbf3e6');
    const muzzle = ball(0, -0.27, 0.56, 0.2, 0.15, 0.165), head = mirror(blend(0.13, ball(0, 0.08, -0.04, 0.385, 0.385, 0.39), ball(0.17, -0.12, -0.01, 0.25, 0.235, 0.3), limb([0, 0.06, 0.2], [0, -0.22, 0.48], 0.17, 0.155), muzzle));
    const face = (x, y, z) => {
      const ax = Math.abs(x); let c = mix(SLATE, SHADE, sstep(0.0, -0.35, y) * 0.5);
      if (ax > 0.15) c = mix(c, STRIPE, Math.max(spot(z, y, 0.2, -0.13, 0.024, 0.12, 0.22, 0.2), spot(z, y, 0.08, -0.1, 0.026, 0.14, 0.18, 0.2), spot(z, y, -0.05, -0.12, 0.024, 0.12, 0.12, 0.2)));
      if (z > 0.1) c = mix(c, COAL, sstep(0.012, -0.012, ax - (0.135 + 0.06 * sstep(0.2, -0.2, y))) * sstep(0.1, 0.16, z));
      return mix(c, MUZZLE, sstep(0.05, 0.03, muzzle(x, y, z)));
    };
    const cap = blend(0.1, head, ball(0, 0.16, -0.07, 0.39, 0.42, 0.39)), rib = (x, z) => Math.cos(Math.atan2(x, z + 0.07) * 26), horn = blend(0.05, limb([0, 0, 0], [0.22, -0.045, 0.01], 0.088, 0.086), limb([0.22, -0.045, 0.01], [0.355, 0.05, 0], 0.085, 0.077), limb([0.355, 0.05, 0], [0.385, 0.22, -0.02], 0.076, 0.053), limb([0.385, 0.22, -0.02], [0.31, 0.42, -0.04], 0.052, 0.02));
    const locks = (list) => mirror(blend(0.03, ...list.map(([y, z, w]) => limb([0.035, y, z], [0.035 + w, y - 0.1, z - 0.075], 0.078, 0.034)))), puff = (x, y, z) => 0.022 * Math.abs(Math.sin((y - 0.115) * Math.PI / 0.145));
    const L = 0.62, plate = (x, y) => { const a = Math.max(0, Math.abs(x) - 0.17), b = Math.max(0, Math.abs(y) - 0.015); return smax(Math.hypot(a, b) - 0.135, 0.1 - Math.hypot(x, y + 0.205), 0.06); }, bow = (x, y, z) => z + x * x * 1.15 + y * y * 0.25;
    return {
      head, face, headBox: [-0.56, -0.52, -0.54, 0.56, 0.56, 0.82], scale: 0.95,
      ear: { geo: sculpt(blend(0.04, ball(0, 0.19, 0, 0.112, 0.2, 0.055), limb([0, 0, 0], [0, 0.38, -0.01], 0.05, 0.032)), [-0.2, -0.12, -0.14, 0.2, 0.48, 0.14], 0.026, (x, y, z, n) => mix(SLATE, IVORY, n[2] > 0.15 ? spot(x, y, 0, 0.2, 0.066, 0.15, 0, 0.1) : 0)), at: [0.37, 0.02, -0.05], turn: 0.2, out: 1.72 },
      hornGeo: sculpt(horn, [-0.12, -0.18, -0.14, 0.52, 0.52, 0.14], 0.025, (x, y) => mix(rgb('#efd9b6'), rgb('#fbf0da'), sstep(0.15, 0.4, y))), hornAt: [0.38, 0.19, -0.06], hornSmooth: true,
      body: sculpt(sitBody, BODY, 0.036, () => SLATE),
      arm: sculpt(pawArm, ARM, 0.03, (x, y, z) => mix(mix(SLATE, STRIPE, z < 0.12 && y < 0.06 ? sstep(0.45, 0.75, Math.cos((x + 0.01) * 52)) : 0), COAL, sstep(0.2, 0.22, z))),
      leg: sculpt(limb([0, 0, 0], [0, 0, 0.36], 0.14, 0.12), [-0.24, -0.24, -0.2, 0.24, 0.24, 0.54], 0.032, () => SLATE),
      boot: sculpt((x, y, z) => smax(Math.min(blend(0.05, limb([0, 0.12, -0.03], [0, 0.27, -0.03], 0.135, 0.14), ball(0, 0.1, 0.07, 0.145, 0.115, 0.21))(x, y, z), Math.max(Math.hypot(Math.max(0, Math.abs(x) - 0.06), z < 0 ? z + 0.02 : Math.max(0, z - 0.14)) - 0.105, y - 0.05)), -y, 0.02), [-0.24, -0.08, -0.26, 0.24, 0.48, 0.36], 0.028, (x, y, z) => mix(mix(NAVY, rgb('#3a57a8'), Math.max(sstep(0.04, 0.03, Math.abs(y - 0.31)), z > 0 ? sstep(0.034, 0.024, Math.abs(y - 0.2 + (z - 0.05) * 0.35)) : 0)), MINT, sstep(0.062, 0.05, y))),
      stance: { foot: 0.37, ankle: 0.2, hip: [0.17, 0.12, 0], rest: 0.5, long: 0.36 },
      tail: { geo: sculpt(tube(L, (t) => 0.04 + 0.075 * Math.sin(Math.PI * sstep(0.62, 1.12, t))), [-0.2, -0.2, -L - 0.16, 0.2, 0.2, 0.12], 0.026, (x, y, z) => mix(SLATE, COAL, sstep(0.7, 0.73, -z / L))), at: [0, 0.18, -0.25], lift: -0.68, sway: 0.7 },
      eye: { at: [0.215, 0.045, 0.31], size: 0.98, turn: 0.62 }, nose: null, nostrils: { color: '#241c22', at: [0.088, -0.225] }, mouth: smile(-0.315, 0.085), neck: { type: 'collar', color: '#5fd39a' },
      gog: { y: 0.36, z: 0.4, up: -0.42, down: { y: 0.055, z: 0.47 }, strap: '#1b2c60', off: 0.12,
        lensGeo: sculpt((x, y, z) => smax(plate(x, y), Math.abs(bow(x, y, z)) - 0.034, 0.03), [-0.38, -0.22, -0.24, 0.38, 0.22, 0.1], 0.022, (x, y) => mix(rgb('#ff9a1f'), rgb('#ff4fa0'), sstep(-0.22, 0.24, x - y * 0.6))),
        frameGeo: sculpt((x, y, z) => smax(Math.abs(plate(x, y) - 0.012) - 0.026, Math.abs(bow(x, y, z) + 0.014) - 0.052, 0.03), [-0.4, -0.24, -0.28, 0.4, 0.24, 0.12], 0.02, (x, y, z) => mix(WHITE, INK, sstep(-0.035, -0.05, bow(x, y, z)))) },
      wear: [
        { on: 'head', skin: 'fur', length: 0.016, geo: sculpt((x, y, z) => Math.min(crown(cap, 0.045, 0.15, 0.26)(x, y, z) - 0.005 * rib(x, z), brim(cap, 0.075, 0.068, 0.2, 0.26)(x, y, z)), [-0.6, -0.1, -0.62, 0.6, 0.72, 0.62], 0.03, (x, y, z) => { const h = y - edge(z, 0.2, 0.26); return h < 0.078 ? INK : mix(mix(NAVY, INK, sstep(0.1, -0.7, rib(x, z)) * 0.6), WHITE, sstep(0.045, 0.033, Math.abs(h - 0.165))); }) },
        { on: 'head', skin: 'fur', length: 0.03, geo: sculpt(mirror(blend(0.05, limb([0, -0.36, 0.42], [0, -0.64, 0.42], 0.145, 0.045), limb([0.15, -0.27, 0.36], [0.09, -0.5, 0.4], 0.085, 0.05), limb([0.06, -0.42, 0.44], [0.055, -0.6, 0.46], 0.09, 0.035))), [-0.34, -0.78, 0.16, 0.34, -0.1, 0.66], 0.03, () => IVORY) },
        { on: 'head', skin: 'fur', length: 0.026, geo: sculpt(locks([[0.1, -0.37, 0.05], [-0.03, -0.38, 0.055], [-0.16, -0.36, 0.055], [-0.29, -0.31, 0.05]]), [-0.24, -0.52, -0.6, 0.24, 0.26, -0.16], 0.03, () => COAL) },
        { on: 'body', skin: 'fur', length: 0.026, geo: sculpt(locks([[0.68, -0.27, 0.045], [0.56, -0.29, 0.04], [0.44, -0.31, 0.03]]), [-0.22, 0.22, -0.52, 0.22, 0.84, -0.12], 0.03, () => COAL) },
        { on: 'body', skin: 'fur', length: 0.014, geo: sculpt((x, y, z) => smax(smax(sitBody(x, y, z) - 0.05 - puff(x, y, z), Math.abs(y - 0.355) - 0.24, 0.05), 0.1 - (z > 0 ? Math.abs(x) : Math.hypot(x, z * 9)), 0.04), [-0.52, 0.04, -0.46, 0.52, 0.68, 0.46], 0.028, (x, y, z) => mix(MINT, rgb('#46b782'), sstep(0.012, 0.003, puff(x, y, z)))) },
      ],
    };
  },
};

// 고글 끈: 머리 표면을 따라 감은 띠. 고글을 올렸을 때와 내렸을 때 두 모양을 오갑니다. split: 넓은 고글은 앞쪽 끈을 머리 안에 숨깁니다.
function strapGeo(head, off = 0.055, split = false) { // off: 올렸을 때 머리에서 뜨는 만큼(모자 위에 두를 때)
  const N = 72, ring = (front, back, off) => { const p = []; for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a); for (let j = 0; j < 4; j++) { const w = (j === 0 || j === 3 ? -1 : 1) * 0.052, y = back + (front - back) * (dz * 0.5 + 0.5) + w; let lo = 0, hi = 0.8; for (let q = 0; q < 16; q++) { const m = (lo + hi) / 2; if (head(dx * m, y, dz * m) < 0) lo = m; else hi = m; } const r = split && dz > 0.62 ? lo - 0.06 : lo + (j < 2 ? off : -0.01); p.push(dx * r, y, dz * r); } } return p; };
  const up = ring(0.32, -0.02, off), down = ring(0.05, 0.0, 0.055), idx = []; for (let i = 0; i < N; i++) for (let j = 0; j < 4; j++) { const a = i * 4 + j, b = i * 4 + ((j + 1) % 4), c = a + 4, d = b + 4; idx.push(a, d, b, a, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(up, 3)); g.setIndex(idx); g.computeVertexNormals(); g.morphAttributes.position = [new THREE.Float32BufferAttribute(down, 3)]; return g;
}

const cache = {};
export function species(kind) {
  if (cache[kind]) return cache[kind];
  const p = MAKE[kind](); p.headGeo = sculpt(p.head, p.headBox ?? HEAD, 0.034); p.cube = paintCube(p.head, [0, 0, 0], 224, p.face); if (p.gog) p.strap = strapGeo(p.head, p.gog.off, !!p.gog.lensGeo); if (p.mouth) p.mouthGeo = mouthGeo(p.head, p.mouth);
  p.onFace = (x, y) => onFace(p.head, x, y); return (cache[kind] = p);
}
