// 도움말 그림: 게임 속 모양을 그대로 한 장씩 찍습니다.
import * as THREE from 'three';
import { makeProp, lumpy, tint, paint, join } from './props.js';

export const HELP = [
  ['도와주는 것', [
    ['bread', '붕어빵', '3개를 모으면 질주해요. 질주할 때는 장애물도 부수고 지나가요.'],
    ['pad', '노란 발판', '밟으면 잠깐 빨라져요.'],
    ['ramp', '도약대', '높이 떠올라요. 공중에서 점프를 한 번 더 누르면 묘기를 부려요.'],
  ]],
  ['점프로 넘는 것', [
    ['log', '통나무', '낮아서 점프로 넘어요.'],
    ['fence', '울타리', '점프로 넘어요.'],
    ['hole', '얼음 구멍', '빠지면 크게 느려져요. 넘거나 비켜요.'],
    ['mole', '눈두더지', '올라왔을 때만 부딪혀요. 들어가면 지나가도 돼요.'],
  ]],
  ['옆으로 비키는 것', [
    ['rock', '바위', '일찍 점프하면 넘을 수도 있지만 비키는 쪽이 쉬워요.'],
    ['snowman', '눈사람', '키가 커서 비켜야 해요.'],
    ['crystal', '얼음 기둥', '키가 커서 비켜야 해요.'],
    ['ball', '구르는 눈덩이', '길을 좌우로 오가요.'],
    ['stack', '통나무 더미', '높아서 순록 솔이만 뛰어넘어요.'],
  ]],
  ['길의 상태', [
    ['ice', '빙판', '빨라지지만 방향이 늦게 바뀌어요.'],
    ['powder', '깊은 눈', '느려져요. 물범 방울은 괜찮아요.'],
    ['wind', '옆바람', '한쪽으로 밀려요. 반대쪽으로 버텨요.'],
  ]],
];

function thing(name, mats) {
  const g = new THREE.Group(), add = (geo, m) => { const q = new THREE.Mesh(geo, m); g.add(q); return q; };
  if (name === 'bread') add(mats.bread, mats.breadMat).scale.setScalar(2.1);
  else if (name === 'pad') { const q = add(new THREE.PlaneGeometry(2, 3).rotateX(-Math.PI / 2), mats.pad); q.rotation.y = 0.35; }
  else if (name === 'ramp') { const s = new THREE.Shape([[-1.7, 0], [1.7, 0], [1.7, 1.5], [0.6, 0.72], [-0.6, 0.2]].map((v) => new THREE.Vector2(...v))), side = new THREE.MeshStandardMaterial({ color: '#eaf4ff' }); add(new THREE.ExtrudeGeometry(s, { depth: 2.4, bevelEnabled: false }).translate(0, 0, -1.2), side); const top = new THREE.PlaneGeometry(2.4, 1, 1, 16), p = top.attributes.position, uv = top.attributes.uv; for (let i = 0; i < p.count; i++) { const u = uv.getY(i), z = p.getX(i); p.setXYZ(i, -1.7 + u * 3.4, (u < 0.324 ? u / 0.324 * 0.2 : u < 0.676 ? 0.2 + (u - 0.324) / 0.352 * 0.52 : 0.72 + (u - 0.676) / 0.324 * 0.78) + 0.02, -z); uv.setY(i, u * 1.3); } top.computeVertexNormals(); add(top, mats.ramp.clone()).material.side = THREE.DoubleSide; g.rotation.y = 0.7; }
  else if (name === 'ice') { const q = add(new THREE.CircleGeometry(1.5, 40).rotateX(-Math.PI / 2).scale(1.15, 1, 0.9), mats.ice.clone()); q.material.map = mats.ice.map.clone(); q.material.map.repeat.set(1, 1); q.material.map.needsUpdate = true; for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283; add(tint(lumpy(0.2 + (i % 3) * 0.05, 1, 0.2, i).scale(1.2, 0.5, 1), '#f7fbff'), paint).position.set(Math.cos(a) * 1.75, 0, Math.sin(a) * 1.4); } }
  else if (name === 'powder') for (let i = 0; i < 26; i++) { const a = i * 2.4, r = Math.sqrt(i / 26) * 1.6; add(tint(lumpy(0.62, 2, 0.1, i).scale(1.1, 0.6, 1), i % 3 ? '#ffffff' : '#dcebfb'), paint).position.set(Math.cos(a) * r, 0.25 * (1 - r / 1.8), Math.sin(a) * r * 0.8); }
  else if (name === 'wind') { add(join([tint(new THREE.CylinderGeometry(0.07, 0.09, 3, 8).translate(-1.2, 1, 0), '#8a9bb5'), ...Array.from({ length: 5 }, (_, i) => tint(new THREE.CylinderGeometry(0.46 - i * 0.06, 0.4 - i * 0.06, 0.6, 16).rotateZ(Math.PI / 2).translate(-0.9 + i * 0.58, 2.25 - i * i * 0.025, 0), i % 2 ? '#ffffff' : '#ff5a3c'))]), paint).rotation.y = -0.3; }
  else { const { root, rise } = makeProp(name, 1); if (rise) rise.position.y = 0.2; root.rotation.y = { fence: 0.55, log: 0.6, stack: 0.6, snowman: -0.35, mole: -0.35 }[name] ?? 0.3; g.add(root); }
  return g;
}
export function shootHelp(renderer, mats) {
  const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(24, 1, 0.1, 80), out = {}, box = new THREE.Box3(), ball = new THREE.Sphere(); s.background = new THREE.Color('#cfe6f8'); s.add(new THREE.HemisphereLight('#ffffff', '#b9cfe6', 2.2)); const sun = new THREE.DirectionalLight('#fff3dc', 2.6); sun.position.set(-3, 5, 5); s.add(sun); renderer.setPixelRatio(1); renderer.setSize(184, 184, false);
  for (const [, list] of HELP) for (const [name] of list) { const g = thing(name, mats); s.add(g); box.setFromObject(g).getBoundingSphere(ball); const r = ball.radius * ({ bread: 4.9, log: 4.9, fence: 4.9, stack: 4.7, hole: 3.6, mole: 3.6, pad: 3.7 }[name] ?? 4.1); c.position.set(ball.center.x, ball.center.y + r * 0.42, ball.center.z + r * 0.92); c.lookAt(ball.center); renderer.render(s, c); s.remove(g); out[name] = renderer.domElement.toDataURL('image/webp', 0.9); }
  return out;
}
