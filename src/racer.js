// 썰매를 탄 동물. 생김새와 차림은 species.js, 썰매는 sleds.js, 동작은 경주 상태(sim.js)를 읽어 움직입니다. 앞은 +z 입니다.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { furMaterial, furMesh } from './sculpt.js';
import { species } from './species.js';
import { makeSled, SLEDS } from './sleds.js';

// 뜨개 무늬. stripe: 없음 | 'band'(가운데 흰 줄) | 'block'(번갈아 나오는 토막)
function knit(hex, stripe) {
  const W = stripe === 'block' ? 192 : 64, H = stripe === 'band' ? 192 : 64, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.fillStyle = stripe ? hex : '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff6ea';
  if (stripe === 'band') { g.fillRect(0, 0, 64, 11); g.fillRect(0, H - 11, 64, 11); } if (stripe === 'block') g.fillRect(96, 0, 96, H);
  g.strokeStyle = 'rgba(0,20,30,.34)'; g.lineWidth = 5; g.lineCap = 'round';
  for (let i = 0; i < W / 16; i++) for (let j = -1; j <= H / 16; j++) { const x = i * 16, y = j * 16; g.beginPath(); g.moveTo(x + 1, y); g.lineTo(x + 8, y + 9); g.lineTo(x + 15, y); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map: t, color: stripe ? '#ffffff' : hex, roughness: 0.95, side: THREE.DoubleSide });
}
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m; };
const plain = (color, roughness = 0.6, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const star = () => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, r = i % 2 ? 0.045 : 0.1; s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); } return new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelSize: 0.014, bevelThickness: 0.014, bevelSegments: 2 }); };

export class Sledder {
  constructor(kind, sled, { shells = 9 } = {}) {
    const P = this.P = species(kind), S = this.S = SLEDS[sled.type]; this.furs = []; const fur = (geo, o) => { const m = furMesh(geo, furMaterial({ shells, ...o }), shells); this.furs.push(m.children[0]); return m; }, flip = (g) => { g.children.forEach((m) => { m.material.side = THREE.DoubleSide; }); return g; };
    this.kind = kind; this.root = new THREE.Group(); this.tilt = new THREE.Group(); this.root.add(this.tilt); this.tilt.add(makeSled(sled));
    const seat = this.seat = new THREE.Group(); seat.position.set(0, S.seat, S.stand ? 0 : -0.22); if (S.stand) seat.rotation.y = Math.PI / 2; seat.scale.setScalar(P.scale ?? 1); this.tilt.add(seat);
    this.body = new THREE.Group(); seat.add(this.body); this.body.add(fur(P.body, { length: 0.028 }));
    this.legs = [-1, 1].map((s) => { const l = new THREE.Group(), f = fur(P.leg, { length: 0.024 }); l.position.set(s * 0.19, 0.11, 0.2); l.scale.x = s; l.rotation.y = 0.1 * s; if (s < 0) flip(f); l.add(f); seat.add(l); return l; });
    if (P.boot) this.boots = [-1, 1].map((s) => { const b = fur(P.boot, { length: 0.012 }); b.position.x = s * P.stance.foot; b.rotation.y = s * 0.12; seat.add(b); return b; });
    this.arms = [-1, 1].map((s) => { const a = new THREE.Group(), f = fur(P.arm, { length: 0.024 }); a.position.set(s * 0.25, 0.5, 0.06); a.scale.x = s; if (s < 0) flip(f); a.add(f); this.body.add(a); return a; });
    this.bend = { value: new THREE.Vector3(0, 0.3, 0) }; this.tail = new THREE.Group(); this.tail.position.set(...P.tail.at); this.tail.add(fur(P.tail.geo, { length: 0.03, bend: this.bend })); seat.add(this.tail);
    const head = this.head = new THREE.Group(); head.position.set(0, 1.03, 0.05); this.body.add(head); head.add(fur(P.headGeo, { cube: P.cube, length: 0.026 }));
    this.ears = !P.ear ? [] : [-1, 1].map((s) => { const e = new THREE.Group(), [x, y, z] = P.ear.at; e.position.set(s * x, y, z); e.rotation.set(-0.08, s * P.ear.turn, -s * P.ear.out); e.add(fur(P.ear.geo, { length: 0.022 })); head.add(e); return e; });
    this.face(P, head); this.dress(P, head, fur, flip);
    // 손에 쥔 밧줄
    if (S.rope) { const [ax, ay, az] = S.rope, dy = S.seat - 0.36, half = [[ax, ay, az], [Math.max(ax, 0.4), (ay + 0.71 + dy) / 2, (az + 0.2) / 2], [0.35, 0.71 + dy, 0.25], [0.2, 0.745 + dy, 0.22]];
    this.rope = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...half.map(([x, y, z]) => [-x, y, z]), [0, 0.73 + dy, 0.27], ...half.reverse()].map((p) => new THREE.Vector3(...p))), 40, 0.024, 8), plain('#e9cf9c', 0.9)); this.tilt.add(this.rope); }
    this.s = { lean: 0, pitch: 0, spin: 0, squash: 0, sq: 0, arms: 0, look: 0, tail: 0, tailUp: 0.3, blink: 2, knee: 0, grab: 0 }; this.gogT = 0; this.setGoggles(0);
  }
  face(P, head) {
    const black = plain('#140b0a', 0.08), white = new THREE.MeshBasicMaterial({ color: '#ffffff' }), [ex, ey, ez] = P.eye.at, add = (...m) => head.add(...m);
    this.eyes = [-1, 1].map((s) => { const e = new THREE.Group(); e.position.set(s * ex, ey, ez); e.rotation.y = s * (P.eye.turn ?? 0.46); e.scale.setScalar(P.eye.size); if (P.eye.iris) e.add(mesh(new THREE.SphereGeometry(0.122, 28, 18).scale(1, 1.02, 0.36), plain(P.eye.iris, 0.25), 0, 0, -0.004)); e.add(mesh(new THREE.SphereGeometry(0.088, 24, 18).scale(0.98, 1.06, 0.6), black), mesh(new THREE.SphereGeometry(0.023, 10, 8), white, 0.012 - s * 0.012, 0.036, 0.045), mesh(new THREE.SphereGeometry(0.009, 8, 6), white, -0.03, -0.028, 0.042)); e.children.forEach((c) => { c.castShadow = false; }); head.add(e); return e; });
    if (P.nose) { this.nose = plain(P.nose.color, P.nose.soft ? 0.75 : 0.3); if (P.nose.glow) this.nose.emissive.set(P.nose.glow); this.nose.emissiveIntensity = 0; add(mesh(new THREE.SphereGeometry(1, 20, 14).scale(...P.nose.size), this.nose, ...P.nose.at)); }
    if (P.mouthGeo) add(new THREE.Mesh(P.mouthGeo, plain('#33201b', 0.8)));
    if (P.beak) add(mesh(P.beak.geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }), ...P.beak.at));
    if (P.nostrils) for (const s of [-1, 1]) { const p = P.onFace(s * P.nostrils.at[0], P.nostrils.at[1]); add(mesh(new THREE.SphereGeometry(0.04, 14, 10).scale(1, 0.85, 0.7), plain(P.nostrils.color, 0.8), p.x, p.y, p.z)); }
    if (P.teeth) for (const s of [-1, 1]) { const p = P.onFace(s * P.teeth[0], P.teeth[1]); add(mesh(new THREE.ConeGeometry(0.034, 0.085, 12).rotateX(Math.PI), plain('#fffaf0', 0.4), p.x, p.y - 0.03, p.z + 0.004)); }
  }
  dress(P, head, fur, flip) {
    const N = P.neck, body = this.body;
    if (P.hornGeo) for (const s of [-1, 1]) { const h = new THREE.Group(), f = P.hornSmooth ? mesh(P.hornGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 })) : fur(P.hornGeo, { length: 0.016 }); const [hx, hy, hz] = P.hornAt ?? [0.2, 0.42, -0.06]; h.position.set(s * hx, hy, hz); h.scale.x = s; if (s < 0 && !P.hornSmooth) flip(f); h.add(f); head.add(h); for (const [x, y, z, c] of P.bulbs ?? []) { const m = plain(c, 0.3); m.emissive.set(c); (this.bulbs ??= []).push(m); h.add(mesh(new THREE.SphereGeometry(0.034, 12, 10).scale(1, 1.25, 1), m, x, y, z)); } }
    for (const w of P.wear ?? []) (w.on === 'head' ? head : body).add(w.skin === 'fur' ? fur(w.geo, { length: w.length }) : mesh(w.geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: w.skin === 'gloss' ? 0.22 : 0.85 })));
    if (P.gog?.lensGeo) { // 유리가 하나로 이어진 넓은 고글
      const vc = (o) => new THREE.MeshPhysicalMaterial({ vertexColors: true, ...o }), gog = this.goggles = new THREE.Group(); gog.add(mesh(P.gog.lensGeo, vc({ roughness: 0.08, clearcoat: 1, emissive: '#ff6a3c', emissiveIntensity: 0.18 })), mesh(P.gog.frameGeo, vc({ roughness: 0.5 }))); this.gogUp = { y: P.gog.y, z: P.gog.z, rx: P.gog.up }; this.gogDown = { ...P.gog.down, rx: 0 };
      this.strap = mesh(P.strap.clone(), plain(P.gog.strap, 0.85)); this.strap.morphTargetInfluences = [0]; this.strap.frustumCulled = false; head.add(this.strap, gog);
    } else if (P.gog) {
      const gog = this.goggles = new THREE.Group(), leather = plain('#4a2d22', 0.75), tan = plain('#8a4d2f', 0.7), lens = new THREE.MeshPhysicalMaterial({ color: P.gog.lens, roughness: 0.06, clearcoat: 1, emissive: P.gog.lens, emissiveIntensity: 0.3 });
      for (const s of [-1, 1]) { const e = new THREE.Group(); e.position.set(s * 0.18, 0, 0.0); e.rotation.set(0, s * 0.42, s * -0.1); e.add(mesh(new THREE.TorusGeometry(0.13, 0.04, 12, 32).scale(1.16, 0.9, 1.35), leather), mesh(new THREE.SphereGeometry(0.135, 26, 14).scale(1.14, 0.88, 0.34), lens, 0, 0, -0.008), mesh(new RoundedBoxGeometry(0.07, 0.115, 0.06, 2, 0.015), tan, s * 0.185, -0.005, -0.045)); gog.add(e); }
      gog.add(mesh(new THREE.CapsuleGeometry(0.038, 0.04, 4, 10).rotateZ(Math.PI / 2), leather, 0, 0, 0.045)); this.gogUp = { y: P.gog.y, z: P.gog.z, rx: -0.72 }; this.gogDown = { y: 0.045, z: 0.475, rx: 0 };
      this.strap = mesh(P.strap.clone(), leather); this.strap.morphTargetInfluences = [0]; this.strap.frustumCulled = false; head.add(this.strap, gog);
    }
    if (N.type === 'scarf') {
      const wool = knit(N.color, N.stripe), rings = N.rings ?? 1; wool.map.repeat.set(N.stripe === 'block' ? 7 : 12, N.stripe === 'band' ? 1 : 3);
      for (let i = 0; i < rings; i++) body.add(mesh(new THREE.TorusGeometry(0.275 + i * 0.035, rings > 1 ? 0.09 : 0.105, 16, 44).rotateX(Math.PI / 2).rotateY(i * 0.45).scale(1.08, 1.0, 1), wool, 0, 0.625 + (rings > 1 ? 0.045 - i * 0.13 : 0), 0.03));
      const w2 = knit(N.color, N.stripe === 'block' ? 'block' : null); if (N.stripe === 'block') { w2.map.rotation = Math.PI / 2; w2.map.repeat.set(2, 2); } else w2.map.repeat.set(2, 6); this.flap = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.075, 0.62, 2, 1, 14).translate(0, 0, -0.31), w2); this.flap.position.set(0.17, 0.64, -0.24); this.wide = 0;
    }
    if (N.type === 'cape') {
      const red = new THREE.MeshStandardMaterial({ color: N.color, roughness: 0.8, side: THREE.DoubleSide }), gold = plain('#ffc52e', 0.3, 0.3); body.add(mesh(new THREE.TorusGeometry(0.3, 0.075, 14, 40).rotateX(Math.PI / 2).scale(1.06, 0.9, 1), red, 0, 0.6, 0.02), mesh(star(), gold, 0, 0.58, 0.37));
      this.flap = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.03, 0.78, 12, 1, 14).translate(0, 0, -0.39), red); this.flap.position.set(0, 0.63, -0.24); this.wide = 0.62;
    }
    if (N.type === 'collar') body.add(mesh(new THREE.TorusGeometry(0.28, 0.085, 16, 48).rotateX(Math.PI / 2).scale(1.08, 1, 1), plain(N.color, 0.95), 0, 0.62, 0.02));
    if (N.type === 'bell') { const p = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; p.push([Math.sin(a) * 0.3, Math.cos(a) * 0.28]); } const fluff = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.1, 2), plain('#ffffff', 1), 16), o = new THREE.Object3D(); p.forEach(([x, z], i) => { o.position.set(x, 0.625 + (i % 2) * 0.012, z + 0.03); o.scale.setScalar(0.95 + (i % 3) * 0.07); o.updateMatrix(); fluff.setMatrixAt(i, o.matrix); }); fluff.castShadow = fluff.receiveShadow = true; fluff.frustumCulled = false; const gold = plain('#ffc52e', 0.25, 0.45); body.add(fluff, mesh(new THREE.SphereGeometry(0.075, 20, 16), gold, 0, 0.545, 0.37), mesh(new THREE.TorusGeometry(0.076, 0.011, 8, 24).rotateX(Math.PI / 2), gold, 0, 0.54, 0.37)); }
    if (this.flap) { this.flap.castShadow = true; this.flapBase = this.flap.geometry.attributes.position.array.slice(); this.flapLen = N.type === 'cape' ? 0.78 : 0.62; body.add(this.flap); }
  }
  setGoggles(t) { if (this.nose) this.nose.emissiveIntensity = t * 1.6; if (!this.goggles) return; const a = this.gogUp, b = this.gogDown; this.goggles.position.set(0, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t); this.goggles.rotation.x = a.rx + (b.rx - a.rx) * t; this.strap.morphTargetInfluences[0] = t; }
  // r: 경주 상태(없으면 쉬는 자세), pitch: 땅 기울기
  update(dt, time, r, pitch = 0) {
    const s = this.s, k = (v) => 1 - Math.exp(-v * dt), steer = r ? r.steer : 0, air = r?.air && r.airT > 0.08, hurt = r ? r.stun : 0, fast = r ? Math.min(1.4, r.v / 22) : 0;
    s.lean += ((r ? -r.vd * 0.036 : 0) - s.lean) * k(10); s.look += (-steer * 0.34 - s.look) * k(8); s.pitch += (pitch - s.pitch) * k(air ? 3 : 14);
    s.arms += ((air ? 1 : 0) - s.arms) * k(9); s.tail += ((r ? r.vd * 0.06 : Math.sin(time * 1.7) * 0.16) - s.tail) * k(5); s.tailUp += ((air ? 0.7 : fast > 0.4 ? 0.08 : 0.42) - s.tailUp) * k(4);
    s.sq += (-s.squash * 190 - s.sq * 15) * dt; s.squash += s.sq * dt;
    const turn = r && r.trick > 0 ? 1 - r.trick / r.trickLen : 0, over = r?.flip > 1 ? turn : 0, spin = over ? 0 : turn, crash = hurt > 0 ? Math.sin((0.75 - hurt) / 0.75 * Math.PI * 2) * 0.55 * (hurt / 0.75) : 0;
    this.tilt.rotation.set(s.pitch, spin * Math.PI * 2 + crash * 1.6, -s.lean * 0.8 + crash);
    this.tilt.position.set(0, (r?.inStream ? -0.28 : 0) + Math.abs(crash) * 0.35, 0);
    if (over) { const a = over * over * (3 - 2 * over) * Math.PI * 2; this.tilt.rotation.x += a; this.tilt.position.y += 0.8 * (1 - Math.cos(a)); this.tilt.position.z -= 0.8 * Math.sin(a); } // 앞으로 한 바퀴: 몸 가운데를 축으로 돕니다.
    const bob = r ? Math.sin(time * 23 + this.root.id) * 0.012 * fast * (air ? 0 : 1) : Math.sin(time * 2.2) * 0.014;
    this.seat.position.y = this.S.seat + bob; this.body.scale.set(1 + s.squash * 0.5, 1 - s.squash, 1 + s.squash * 0.5);
    this.body.rotation.set(-0.06 - 0.1 * fast * (air ? -1 : 0.4) + s.squash * 0.5, 0, -s.lean * 0.7);
    this.head.rotation.set((r ? 0.1 - s.pitch * 0.5 : Math.sin(time * 1.1) * 0.04) + (hurt > 0 ? 0.2 : 0), s.look + (r ? 0 : Math.sin(time * 0.7) * 0.2) + (hurt > 0 ? Math.sin(time * 26) * 0.3 : 0), s.lean * 0.9);
    this.arms.forEach((a, i) => { const sd = i ? 1 : -1; if (this.P.fly) a.scale.set(sd * (1 + s.arms * 0.75), 1 + s.arms * 0.75, 1 + s.arms * 0.75), a.rotation.set(0, sd * s.arms * 1.35, sd * s.arms * (0.45 + Math.sin(time * 15) * 0.4), 'ZYX'); else a.rotation.set(-s.arms * 1.75, 0, sd * s.arms * (0.5 + Math.sin(time * 17 + i) * 0.1)); });
    if (this.bulbs) this.bulbs.forEach((m, i) => { m.emissiveIntensity = 0.55 + 0.45 * Math.sin(time * 5 + i * 1.9); });
    if (this.rope) { this.rope.scale.set(1, 1 + s.arms * 0.42, 1 - s.arms * 0.1); this.rope.position.y = -s.arms * 0.16; }
    this.legs.forEach((l, i) => { l.rotation.x = -(this.S.legUp ?? 0) - s.arms * 0.3 + (r ? 0 : Math.sin(time * 3 + i * 2) * 0.05); });
    if (this.S.stand) this.stand(dt, time, r, { air, hurt, fast, turn, steer, bob });
    this.ears.forEach((e, i) => { const sd = i ? 1 : -1; e.rotation.x = -0.08 - 0.35 * Math.max(0, fast - 0.5) + Math.sin(time * 19 + i) * 0.03 * fast; e.rotation.z = -sd * (this.P.ear.out + 0.12 * fast); });
    const tp = this.P.tail; this.bend.value.set(s.tail * tp.sway, s.tailUp * tp.sway + (tp.curl ?? 0) * (1 - s.arms), time * (r ? 9 : 2)); this.tail.rotation.x = tp.lift - 0.1 * fast;
    s.blink -= dt; if (s.blink < -0.12) s.blink = 1.5 + Math.random() * 3; const shut = s.blink < 0 || hurt > 0.2 ? 0.15 : 1; this.eyes.forEach((e) => { e.scale.y += (shut * this.P.eye.size - e.scale.y) * k(40); });
    this.gogT += ((r && (r.rush > 0 || r.boost > 0.2) ? 1 : 0) - this.gogT) * k(11); this.setGoggles(this.gogT);
    if (!this.flap) return; const p = this.flap.geometry.attributes.position, b = this.flapBase, wind = 0.35 + fast, blow = Math.min(1, fast), long = this.flapLen / 0.62, side = this.wide ? 0.4 : 1;
    for (let i = 0; i < p.count; i++) { const z = b[i * 3 + 2], t = -z / this.flapLen, x = b[i * 3] * (1 + this.wide * t); p.array[i * 3] = x + Math.sin(time * 9 * wind - t * 4) * 0.05 * t * wind * side + t * s.tail * 0.4; p.array[i * 3 + 1] = b[i * 3 + 1] + Math.sin(time * 13 * wind - t * 5 + x * 5) * 0.06 * t * wind - t * (1 - blow * (this.wide ? 0.8 : 1)) * (this.wide ? 0.3 : 0.42) * long - (this.wide ? x * x * 0.5 : 0); p.array[i * 3 + 2] = z * (0.72 + 0.28 * blow); }
    p.needsUpdate = true;
  }
  // 보드 위에 옆으로 선 자세: 발은 판에 붙이고 무릎을 굽혔다 폅니다. 몸은 앞쪽으로 조금 틀고 얼굴은 가는 쪽을 봅니다.
  stand(dt, time, r, { air, hurt, fast, turn, bob }) {
    const s = this.s, k = (v) => 1 - Math.exp(-v * dt), legs = this.P.stance; s.knee += ((turn ? 0.42 : air ? 0.26 : r ? 0.1 + 0.12 * Math.min(1, fast) : 0.03) - s.knee) * k(12); s.grab += ((turn ? 1 : 0) - s.grab) * k(16);
    const bend = Math.max(0, Math.min(0.5, s.knee + s.squash * 0.7 + (r ? 0 : 0.02 * Math.sin(time * 2.2)))), hip = legs.rest * (1 - bend), dx = legs.foot - legs.hip[0], dy = hip - legs.ankle, reach = Math.hypot(dx, dy) / legs.long;
    this.seat.position.y = this.S.seat + (hip - legs.hip[1]) * (this.P.scale ?? 1); this.boots.forEach((b) => { b.position.y = legs.hip[1] - hip; });
    this.legs.forEach((l, i) => { const sd = i ? 1 : -1; l.position.set(sd * legs.hip[0], legs.hip[1], legs.hip[2]); l.scale.set(sd, 1, reach); l.rotation.order = 'ZXY'; l.rotation.set(Math.PI / 2, 0, sd * Math.atan2(dx, dy)); });
    this.body.rotation.set(0.1 + bend * 0.75 + s.lean * 0.75 + s.squash * 0.4, -0.5 - s.grab * 0.3, 0); this.head.rotation.set((r ? 0.0 : Math.sin(time * 1.1) * 0.04) - bend * 0.55 - s.lean * 0.5 + (hurt > 0 ? 0.2 : 0), -0.62 + s.look + (r ? 0 : Math.sin(time * 0.7) * 0.16) + (hurt > 0 ? Math.sin(time * 26) * 0.3 : 0), 0);
    this.arms.forEach((a, i) => { const sd = i ? 1 : -1, wave = Math.sin(time * 5 + i * 2.4) * 0.07 * (0.4 + fast), up = 0.12 + s.arms * 0.75 - s.lean * sd * 0.5 + wave; a.rotation.order = 'YZX'; a.rotation.set(0.02 - up * 1.1 + (i ? s.grab * 1.7 : -s.grab * 0.6), sd * (1.1 - (i ? s.grab * 0.5 : 0)), 0); }); this.tilt.position.y += bob * 0.3;
  }
  squash(v) { this.s.sq += v; }
  // 털 겹 수: 내 캐릭터만 촘촘하게 그립니다.
  setShells(n) { for (const m of this.furs) { m.count = n; m.material.userData.shells.value = n; } }
}
