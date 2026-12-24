// 도움말 그림: 게임 속 모양을 그대로 한 장씩 찍습니다.
import * as THREE from 'three';
import { toys } from './world.js';
import { paint } from './props.js';
import { Sledder } from './racer.js';
import { KINDS } from './kinds.js';
import { TILE } from './arena.js';
import { RULE, POINTS } from './sim.js';

export const HELP = [
  ['점수', [
    ['stay', '오래 남기', `세 판을 해요. 끝까지 남으면 ${POINTS[0]}점, 그다음은 ${POINTS[1]}점, ${POINTS[2]}점, ${POINTS[3]}점이에요.`],
    ['push', '밀어내기', '내가 밀어서 물에 빠뜨리면 한 명에 1점이에요.'],
    ['dash', '돌진', '앞으로 튀어 나가 들이받아요. 쓰고 나면 잠깐 채워야 해요.'],
  ]],
  ['얼음판', [
    ['crack', '금 간 얼음', '흔들리다가 곧 가라앉아요. 바깥쪽부터 없어져요.'],
    ['hole', '가운데 구멍', '두 번째 판에는 가운데에도 물이 있어요.'],
    ['log', '도는 통나무', '세 번째 판에서 돌아요. 점점 빨라지고, 맞으면 밀려나요.'],
  ]],
  ['하늘에서 내려오는 것', [
    ['bread', '붕어빵', `먹으면 ${RULE.big}초 동안 커지고, 무거워지고, 힘이 세져요.`],
    ['glove', '빨간 글러브', '끼고 부딪히면 한 번은 아주 멀리 날려요.'],
  ]],
];

function floe(g, cells, crack = []) { const K = toys(); cells.forEach(([q, r], i) => { const m = new THREE.Mesh(K.tile, K.iceMat); m.position.set(TILE * 1.732 * (q + r / 2), 0, TILE * 1.5 * r); if (crack.includes(i)) { const c = new THREE.Mesh(new THREE.CircleGeometry(TILE * 0.93, 6).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2), K.crackMat); c.position.y = 0.02; m.add(c); m.rotation.set(0.06, 0, -0.07); m.position.y = -0.12; } g.add(m); }); }
const AROUND = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
let pals; const pal = (k, x, z, yaw, o = {}) => { pals ??= {}; const v = pals[k] ??= new Sledder(k, KINDS[k].sled, { shells: 5 }); v.update(0.016, 1, o.pose ?? null, 0); v.root.position.set(x, o.y ?? 0, z); v.root.rotation.set(o.rx ?? 0, yaw, o.rz ?? 0); return v.root; };
const RUN = { steer: 0, vd: 0, v: 20, air: false, airT: 0, stun: 0, trick: 0, trickLen: 1, flip: 0, rush: 0, boost: 1 };

function thing(name) {
  const g = new THREE.Group(), K = toys(), add = (geo, m) => { const q = new THREE.Mesh(geo, m); g.add(q); return q; };
  if (name === 'bread') { add(K.breadG, K.breadMat).rotation.y = 0.35; } else if (name === 'glove') { add(K.glove, K.gloveMat).rotation.y = 0.9; }
  else if (name === 'crack') floe(g, [[0, 0], ...AROUND.slice(0, 3)], [0]);
  else if (name === 'hole') { floe(g, AROUND); add(new THREE.CircleGeometry(TILE * 1.4, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2f8fc9' })).position.y = -0.7; }
  else if (name === 'log') { const a = add(K.pole(4.6), paint), b = add(K.post, paint); a.position.y = 0.72; b.position.y = 0; g.rotation.y = 0.35; }
  else if (name === 'stay') { floe(g, [[0, 0]]); g.add(pal('redpanda', 0, 0, 0.35)); }
  else if (name === 'push') { floe(g, [[0, 0]]); g.add(pal('reindeer', -0.5, 0, 1.45, { pose: RUN }), pal('seal', 2.3, 0, 1.2, { y: 0.25, rz: -0.55 })); }
  else if (name === 'dash') g.add(pal('otter', 0, 0, 0.95, { pose: RUN }));
  return g;
}
export function shootHelp(renderer) {
  const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(24, 1, 0.1, 80), out = {}, box = new THREE.Box3(), ball = new THREE.Sphere(); s.background = new THREE.Color('#cfe6f8'); s.add(new THREE.HemisphereLight('#ffffff', '#b9cfe6', 2.2)); const sun = new THREE.DirectionalLight('#fff3dc', 2.6); sun.position.set(-3, 5, 5); s.add(sun); renderer.setPixelRatio(1); renderer.setSize(184, 184, false);
  for (const [, list] of HELP) for (const [name] of list) { const g = thing(name); s.add(g); box.setFromObject(g).getBoundingSphere(ball); const r = ball.radius * ({ log: 4.4, stay: 3.6, push: 3.7, dash: 3.9, hole: 3.7, crack: 3.6 }[name] ?? 4.2), up = { hole: 1.1, crack: 1.0, log: 0.6 }[name] ?? 0.42; c.position.set(ball.center.x, ball.center.y + r * up * 0.8, ball.center.z + r * (1.05 - up * 0.3)); c.lookAt(ball.center); renderer.render(s, c); s.remove(g); out[name] = renderer.domElement.toDataURL('image/webp', 0.9); }
  return out;
}
