// 밀어내기 규칙: 미끄러지기, 돌진, 부딪힘, 빠지기, 얼음 깨짐, 물건, 점수, 컴퓨터 선수. 화면과 무관하게 1/60초씩 계산합니다.
import { Arena, ROUNDS } from './arena.js';
export const DT = 1 / 60;
export const RULE = {
  size: 1.2, speed: 8.6, grip: 3, glide: 0.75, // 반지름, 가장 빠른 속도, 방향을 바꾸는 힘, 손을 뗐을 때 멈추는 힘
  dash: 7.4, dashTime: 0.42, dashMax: 15, cool: 2.1, dashPush: 1.2, // 돌진으로 붙는 속도, 이어지는 시간, 최고 속도, 다시 쓰기까지, 미는 힘 배수
  bounce: 0.4, knock: 1, stun: 0.24, // 튕기는 정도, 받힌 쪽이 더 밀리는 배수, 몸을 못 가누는 시간
  crack: 1.7, pad: 0.32, water: -1.5, gravity: 20, // 금 간 얼음이 버티는 시간, 가장자리 봐주기, 물 높이
  big: 6.5, bigSize: 1.38, bigMass: 1.9, bigPush: 1.25, glove: 9, glovePush: 2.1, // 붕어빵과 글러브
  soft: 0.45, calm: 3.5, eager: [0.05, 0.22], // 받힌 동안 남는 조종 힘, 처음에 컴퓨터가 돌진하지 않는 시간, 컴퓨터가 돌진할 가능성
  itemFrom: 6, itemEvery: [4.2, 6.6], itemMax: 2, fall: 2.2, credit: 3.5, end: 2.2,
};
export const POINTS = [5, 3, 2, 1, 0, 0]; // 판마다 오래 남은 차례로 받는 점수. 한 명 밀어낼 때마다 1점이 더 붙습니다.
const PLAIN = { speed: 1, grip: 1, cool: 1, push: 1, mass: 1, dashes: 1, rescue: 0, hover: 0 };

export function makeRng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class Bout {
  // players: [{ name, human, skill, stat }]  round: 0~2 번째 판  aim: 사람을 노리는 정도
  constructor(players, { seed = 1, round = 0, aim = 0 } = {}) {
    this.rng = makeRng(seed * 31 + round * 977 + 5); this.def = ROUNDS[round]; this.arena = new Arena(this.def, this.rng); this.t = 0; this.aim = aim; this.events = []; this.items = []; this.itemId = 0; this.nextItem = RULE.itemFrom; this.over = 0; this.out = 0;
    this.log = this.def.log ? { a: this.rng() * 6.28, w: 0.62, len: this.def.log } : null;
    const turn = this.rng() * 6.28;
    this.racers = players.map((p, i) => {
      const a = i === 0 ? Math.PI / 2 : Math.PI / 2 + (i / players.length) * Math.PI * 2, R = 7.6, x = Math.cos(a) * R, z = Math.sin(a) * R; // 나는 늘 화면 앞쪽에서 시작합니다.
      return { ...p, k: { ...PLAIN, ...p.stat }, id: i, x, z, y: 0, vx: 0, vz: 0, vy: 0, yaw: Math.atan2(-x, -z), ix: 0, iz: 0, want: false, dash: 0, charge: 0, left: (p.stat?.dashes ?? 1), stun: 0, big: 0, glove: 0, size: RULE.size, air: false, saves: p.stat?.rescue ?? 0, hover: p.stat?.hover ?? 0, leap: null, hurt: 0, spin: 0,
        out: false, outAt: 0, place: 0, kos: 0, hits: 0, last: null, lastAt: -9, ai: { t: this.rng() * 0.3, rest: 0, target: null, side: this.rng() < 0.5 ? -1 : 1, err: 0, turn } };
    });
  }
  emit(type, r, extra) { this.events.push({ type, id: r?.id ?? -1, ...extra }); }
  drain() { const e = this.events; this.events = []; return e; }
  get living() { return this.racers.filter((r) => !r.out); }

  // input: { x, z: -1~1, dash: 눌린 순간 true }
  step(input) {
    this.t += DT;
    for (const r of this.racers) {
      if (r.out) continue;
      if (r.human && input) { const m = Math.hypot(input.x, input.z), k = m > 1 ? 1 / m : 1; r.ix = input.x * k; r.iz = input.z * k; if (input.dash) r.want = true; } else this.think(r);
      this.move(r);
    }
    this.bump(); this.roll(); this.drops();
    this.arena.step(this.t, RULE.crack, (type, u) => this.emit(type, null, { tile: u.id }));
    if (!this.over && this.living.length <= 1) { this.over = this.t; const w = this.living[0]; if (w) { w.place = 1; this.emit('win', w); } }
  }
  get done() { return this.over > 0 && this.t > this.over + RULE.end; }

  move(r) {
    const R = RULE, k = r.k; r.stun = Math.max(0, r.stun - DT); r.dash = Math.max(0, r.dash - DT); r.hurt = Math.max(0, r.hurt - DT); r.glove = Math.max(0, r.glove - DT); if (r.big > 0) { r.big = Math.max(0, r.big - DT); if (!r.big) this.emit('small', r); }
    r.size += ((r.big > 0 ? R.size * R.bigSize : R.size) - r.size) * Math.min(1, DT * 9);
    if (r.leap) return this.leap(r);
    // 돌진 채우기: 두 번 쓰는 친구는 하나씩 찹니다.
    if (r.left < k.dashes) { r.charge += DT / (R.cool * k.cool); if (r.charge >= 1) { r.left++; r.charge = 0; if (r.human) this.emit('ready', r); } }
    const m = Math.hypot(r.ix, r.iz), falling = r.y < -0.02;
    if (r.want) { r.want = false; if (r.left > 0 && !falling && r.stun <= 0.1) { const a = m > 0.2 ? Math.atan2(r.ix, r.iz) : r.yaw, dx = Math.sin(a), dz = Math.cos(a), on = r.vx * dx + r.vz * dz, side = 0.35; // 가던 방향의 옆 흐름은 줄이고 앞으로 튀어 나갑니다.
      r.vx = dx * Math.max(0, on) + (r.vx - dx * on) * side + dx * R.dash; r.vz = dz * Math.max(0, on) + (r.vz - dz * on) * side + dz * R.dash; r.yaw = a; r.left--; if (r.left === k.dashes - 1) r.charge = 0; r.dash = R.dashTime; this.emit('dash', r); } }
    if (!falling) {
      const top = R.speed * k.speed * (r.big > 0 ? 0.94 : 1), soft = r.stun > 0 ? R.soft : 1, hold = r.dash > 0 ? 0.35 : 1;
      if (m > 0.05) { const g = Math.min(1, R.grip * k.grip * soft * hold * DT); r.vx += (r.ix * top - r.vx) * g; r.vz += (r.iz * top - r.vz) * g; }
      else { const g = 1 - R.glide * soft * DT; r.vx *= g; r.vz *= g; }
    }
    const v = Math.hypot(r.vx, r.vz), cap = r.stun > 0 ? 23 : R.dashMax; if (v > cap) { r.vx *= cap / v; r.vz *= cap / v; }
    r.x += r.vx * DT; r.z += r.vz * DT;
    // 몸은 가려는 쪽을 봅니다. 받혀서 밀리는 동안에는 돌아보지 않습니다.
    if (m > 0.15 && r.stun <= 0.05) { let d = Math.atan2(r.ix, r.iz) - r.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); r.yaw += d * Math.min(1, 9 * DT); }
    // 얼음 밖이면 떨어집니다. 흰올빼미는 날갯짓하는 동안 버팁니다.
    const on = !falling && this.arena.on(r.x, r.z, R.pad); r.air = false;
    if (on) { r.y = 0; r.vy = 0; r.air0 = false; if (k.hover && r.hover < k.hover) r.hover = Math.min(k.hover, r.hover + DT * 0.16); return; }
    if (!falling && r.hover > 0 && this.arena.alive) { if (r.hover === k.hover || !r.air0) this.emit('hover', r); r.air0 = true; r.hover = Math.max(0, r.hover - DT); r.air = true; if (r.hover > 0) { const g = Math.min(1, 3.2 * DT); r.vx += (r.ix * R.speed - r.vx) * g; r.vz += (r.iz * R.speed - r.vz) * g; return; } }
    r.air0 = false; r.air = true; if (!falling) { r.vy = 1.6; this.emit('slip', r); } r.vy -= R.gravity * DT; r.y += r.vy * DT; if (r.y >= -0.02) r.y = -0.021; r.vx *= 1 - 1.2 * DT; r.vz *= 1 - 1.2 * DT;
    if (r.y < R.water) this.splash(r);
  }
  splash(r) {
    this.emit('splash', r);
    if (r.saves > 0 && !this.over) { // 물범: 물 밖으로 뛰어올라 가까운 얼음에 내려앉습니다.
      const to = this.haven(r, 1.5); if (to) { r.saves--; r.leap = { t: 0, x: r.x, z: r.z, tx: to.x, tz: to.z, len: 1.0 }; r.vx = r.vz = r.vy = 0; r.stun = 0; this.emit('rescue', r); return; }
    }
    r.out = true; r.outAt = this.t; r.place = this.racers.length - this.out; this.out++; const by = r.last !== null && this.t - r.lastAt < RULE.credit ? this.racers[r.last] : null; if (by) by.kos++;
    this.emit('out', r, { by: by?.id ?? -1, place: r.place });
  }
  leap(r) { const L = r.leap; L.t += DT; const u = Math.min(1, L.t / L.len), e = u * u * (3 - 2 * u); r.x = L.x + (L.tx - L.x) * e; r.z = L.z + (L.tz - L.z) * e; r.y = RULE.water * (1 - e) + Math.sin(u * Math.PI) * 3.6; r.air = true; r.yaw = Math.atan2(L.tx - L.x, L.tz - L.z); if (u >= 1) { r.leap = null; r.y = 0; r.vy = 0; r.air = false; r.last = null; this.emit('land', r); } }

  // 부딪힘: 다가가던 쪽이 민 것으로 보고, 미는 힘만큼 상대가 더 밀려납니다.
  bump() {
    const L = this.racers, R = RULE;
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j]; if (a.out || b.out || a.leap || b.leap || a.y < -0.6 || b.y < -0.6) continue;
      let nx = b.x - a.x, nz = b.z - a.z; const d = Math.hypot(nx, nz) || 0.01, need = a.size + b.size; if (d >= need) continue; nx /= d; nz /= d;
      const ma = a.k.mass * (a.big > 0 ? R.bigMass : 1), mb = b.k.mass * (b.big > 0 ? R.bigMass : 1), gap = need - d; a.x -= nx * gap * mb / (ma + mb); a.z -= nz * gap * mb / (ma + mb); b.x += nx * gap * ma / (ma + mb); b.z += nz * gap * ma / (ma + mb);
      const pa = a.vx * nx + a.vz * nz, pb = -(b.vx * nx + b.vz * nz), u = pa + pb; if (u <= 0) continue; const J = (1 + R.bounce) * u / (1 / ma + 1 / mb), hitA = Math.max(0, pb) / (Math.max(0, pa) + Math.max(0, pb) + 0.01), hitB = 1 - hitA;
      const power = (q) => { let p = q.k.push * (q.dash > 0 ? R.dashPush : 1) * (q.big > 0 ? R.bigPush : 1); if (q.glove > 0 && u > 2.5) p *= R.glovePush; return p; }, ka = 1 + (power(b) * R.knock - 1) * hitA, kb = 1 + (power(a) * R.knock - 1) * hitB; // 밀린 쪽에 곱하는 값
      a.vx -= nx * J / ma * ka; a.vz -= nz * J / ma * ka; b.vx += nx * J / mb * kb; b.vz += nz * J / mb * kb;
      const fa = J / ma * ka, fb = J / mb * kb; if (u > 1.2) { this.hit(a, b, fa, hitA); this.hit(b, a, fb, hitB); this.emit('bump', a, { other: b.id, power: Math.max(fa, fb), x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, glove: (a.glove > 0 || b.glove > 0) && u > 2.5 }); if (u > 2.5) { if (a.glove > 0) a.glove = 0; if (b.glove > 0) b.glove = 0; } }
    }
  }
  // who 가 by 에게 force 만큼 밀렸습니다. share: 상대가 다가온 몫
  hit(who, by, force, share) { who.last = by.id; who.lastAt = this.t; if (share < 0.25 && force < 7) return; who.stun = Math.max(who.stun, Math.min(0.75, RULE.stun * force / 8 * (who.big > 0 ? 0.5 : 1))); if (force > 7) { who.hurt = 0.75; who.hits++; who.dash = 0; } }

  // 도는 통나무: 가운데 기둥에서 한쪽으로 뻗어 천천히 빨라집니다.
  roll() {
    const G = this.log; if (!G) return; G.w = Math.min(1.25, 0.62 + this.t * 0.0095); G.a += G.w * DT; const c = Math.cos(G.a), s = Math.sin(G.a);
    for (const r of this.racers) {
      if (r.out || r.leap || r.y < -0.3) continue; const along = r.x * c + r.z * s, off = -r.x * s + r.z * c, dist = Math.hypot(r.x, r.z), post = 0.95 + r.size;
      if (dist < post) { const q = dist || 0.01, nx = r.x / q, nz = r.z / q, vn = r.vx * nx + r.vz * nz; r.x = nx * post; r.z = nz * post; if (vn < 0) { r.vx -= nx * vn * 1.7; r.vz -= nz * vn * 1.7; } }
      if (along < 0.4 || along > G.len + r.size * 0.6 || Math.abs(off) > r.size + 0.42) continue;
      const e = Math.sign(off) || 1, nx = -s * e, nz = c * e, push = e > 0 ? G.w * along : 0, vn = r.vx * nx + r.vz * nz; r.x += nx * (r.size + 0.43 - Math.abs(off)); r.z += nz * (r.size + 0.43 - Math.abs(off));
      const want = push * 1.15 + (e > 0 ? 3.4 : 1.2); if (vn < want) { const f = (want - vn) / Math.sqrt(r.k.mass * (r.big > 0 ? RULE.bigMass : 1)); r.vx += nx * f; r.vz += nz * f; if (f > 2.5) { r.stun = Math.max(r.stun, 0.18); if (f > 5) r.hurt = 0.75; this.emit('log', r, { power: f }); } }
    }
  }

  // 하늘에서 내려오는 물건: 붕어빵(커지기)과 글러브(다음 한 방이 세짐)
  drops() {
    if (this.t > this.nextItem && this.items.length < RULE.itemMax && !this.over) { const [a, b] = RULE.itemEvery; this.nextItem = this.t + a + this.rng() * (b - a); const ok = this.arena.tiles.filter((u) => u.state === 0 && u.at > this.t + 6 && !this.items.some((i) => Math.hypot(i.x - u.x, i.z - u.z) < 4) && (!this.log || u.ring > 1)); if (ok.length) { const u = ok[Math.floor(this.rng() * ok.length)], it = { id: this.itemId++, type: this.rng() < 0.55 ? 'bread' : 'glove', x: u.x, z: u.z, y: 9, born: this.t }; this.items.push(it); this.emit('drop', null, { item: it.id }); } }
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i]; it.y = Math.max(0, 9 * (1 - (this.t - it.born) / RULE.fall)); if (!this.arena.on(it.x, it.z)) { this.items.splice(i, 1); continue; } if (it.y > 1.4) continue;
      for (const r of this.racers) if (!r.out && !r.leap && r.y > -0.1 && Math.hypot(r.x - it.x, r.z - it.z) < r.size + 0.55) { this.items.splice(i, 1); if (it.type === 'bread') r.big = RULE.big; else r.glove = RULE.glove; this.emit('take', r, { what: it.type, x: it.x, z: it.z }); break; }
    }
  }

  // 가장 마음 놓고 설 수 있는 조각: 둘레에 멀쩡한 얼음이 많고 가까운 곳
  haven(r, far = 0.45) { let best = null, top = -1e9; for (const u of this.arena.tiles) { if (u.state !== 0) continue; let n = 0; for (const v of u.near) n += v.state === 0 && v.at > this.t + 1.5; const s = n * 1.1 - Math.hypot(u.x - r.x, u.z - r.z) * far - (u.at < this.t + 2.5 ? 4 : 0) - (this.log && u.ring === 0 ? 9 : 0); if (s > top) { top = s; best = u; } } return best; }

  // 컴퓨터 선수: 위험하면 안쪽으로, 아니면 가장자리에 가까운 상대를 안쪽에서 바깥으로 밀어냅니다.
  think(r) {
    const A = r.ai, q = r.skill, rnd = this.rng; A.t -= DT; if (r.leap) return; if (A.t > 0) return; A.t = (0.3 - 0.22 * q) * (0.7 + rnd() * 0.6);
    const ar = this.arena, v = Math.hypot(r.vx, r.vz), home = this.haven(r); let lean = 0, lx = 0, lz = 0; const go = (x, z, k = 1) => { const m = Math.hypot(x, z) || 1; x = x / m + lx * lean; z = z / m + lz * lean; const n = Math.max(1, Math.hypot(x, z)); r.ix = x / n * k; r.iz = z / n * k; };
    if (!home) { const u = ar.on(r.x, r.z, 1); go(u ? u.x - r.x : -r.x, u ? u.z - r.z : -r.z, 0.5); return; }
    // 지금 자리와 조금 뒤 자리가 괜찮은지
    const ahead = 0.32 + 0.38 * q, here = ar.at(r.x, r.z), bad = !here || here.state !== 0 || !ar.firm(r.x + r.vx * ahead, r.z + r.vz * ahead), hx = home.x - r.x, hz = home.z - r.z, hm = Math.hypot(hx, hz) || 1;
    if (bad || r.y < 0) { const slow = here && here.state === 0 ? 0.55 : 0; go(hx / hm - r.vx * slow * 0.12, hz / hm - r.vz * slow * 0.12); if (r.left > 0 && q > 0.35 && r.stun <= 0.1 && hm > 1.6 && (!here || here.state === 2 || (r.vx * hx + r.vz * hz < -3 * hm && ar.room(r.x, r.z, r.vx / (v || 1), r.vz / (v || 1), 4) < 2)) && rnd() < 0.3 + q * 0.6) r.want = true; return; }
    // 등 뒤가 바로 물이면 무엇을 하든 조금씩 안쪽으로 붙습니다.
    lx = hx / hm; lz = hz / hm; if (hm > 1.2) lean = Math.max(0, 3.4 - ar.room(r.x, r.z, -lx, -lz, 4)) * (0.12 + 0.3 * q);
    // 통나무가 다가오면 도는 방향으로 달아납니다.
    if (this.log) { const L = this.log, a = Math.atan2(r.z, r.x), gap = ((a - L.a) % 6.283 + 6.283) % 6.283, rr = Math.hypot(r.x, r.z), time = gap / L.w; if (rr < L.len + 1.6 && time < 0.55 + 0.6 * q) { const tx = -r.z / rr, tz = r.x / rr, out = ar.firm(r.x * (1 + 2.4 / rr), r.z * (1 + 2.4 / rr)) && rr > L.len - 1.5 ? 0.7 : -0.12; go(tx + (r.x / rr) * out, tz + (r.z / rr) * out); return; } }
    if (A.rest > 0) { A.rest -= 0.15; go(hx, hz, hm > 2 ? 0.5 : 0); return; } if (rnd() < 0.05 * (1 - q)) A.rest = 0.6 + rnd();
    // 나에게 돌진해 오는 상대는 옆으로 피합니다.
    for (const o of this.racers) { if (o === r || o.out) continue; const dx = r.x - o.x, dz = r.z - o.z, d = Math.hypot(dx, dz) || 1, ov = Math.hypot(o.vx, o.vz); if (d < 6.5 && ov > 9 && (o.vx * dx + o.vz * dz) / (d * ov) > 0.9 && ar.room(r.x, r.z, dx / d, dz / d, 7) < 6 && rnd() < q * 0.75) { const a = ar.room(r.x, r.z, -dz / d, dx / d, 5), b = ar.room(r.x, r.z, dz / d, -dx / d, 5), e = a > b ? 1 : -1; go(-dz * e + dx * -0.2, dx * e + dz * -0.2); return; } }
    // 물건 줍기
    let it = null, near = 4 + 5 * q; for (const i of this.items) { const d = Math.hypot(i.x - r.x, i.z - r.z); if (i.y < 4.5 && d < near) { near = d; it = i; } }
    // 밀어낼 상대 고르기
    let best = null, top = -1e9; for (const o of this.racers) { if (o === r || o.out || o.leap) continue; const dx = o.x - r.x, dz = o.z - r.z, d = Math.hypot(dx, dz) || 1, back = ar.room(o.x, o.z, dx / d, dz / d, 12), s = -d * 0.55 - back * 0.75 + (o.stun > 0 ? 1.5 : 0) + (o.human ? this.aim : 0) + (A.target === o.id ? 1.3 : 0) - (o.k.mass * (o.big > 0 ? 1.9 : 1) - 1) * 3 + rnd() * 2.5 * (1 - q); if (s > top) { top = s; best = o; } }
    if (it && (!best || near < Math.hypot(best.x - r.x, best.z - r.z) * 1.4 || r.big <= 0 && rnd() < 0.5)) { go(it.x - r.x - r.vx * 0.25, it.z - r.z - r.vz * 0.25); return; }
    if (!best) { go(hx, hz, 0.4); return; } A.target = best.id; if (rnd() < 0.2) A.err = (rnd() - 0.5) * (1 - q) * 1.5;
    const d0 = Math.hypot(best.x - r.x, best.z - r.z), lead = Math.min(0.55, d0 / 13) * q, tx = best.x + best.vx * lead, tz = best.z + best.vz * lead; let dx = tx - r.x, dz = tz - r.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    const back = ar.room(best.x, best.z, dx, dz, 12), mine = ar.room(r.x, r.z, -dx, -dz, 9);
    // 상대가 나보다 안쪽에 있으면 바로 들이받지 않고 안쪽으로 돌아 들어갑니다.
    if (mine < 3 && back > 7 && q > 0.45 && d > 2.6) { go(dx * 0.55 + (hx / hm) * 0.8 - dz * 0.7 * A.side, dz * 0.55 + (hz / hm) * 0.8 + dx * 0.7 * A.side); return; }
    const c = Math.cos(A.err), s = Math.sin(A.err); go(dx * c - dz * s, dx * s + dz * c, 0.75 + 0.25 * q);
    const face = (r.vx * dx + r.vz * dz) / (v || 1), safe = ar.room(r.x, r.z, dx, dz, 12) > Math.min(9, d + 3.5) || (back < 4 && d < 3.2 + q);
    if (r.left > 0 && d < 3.4 + 2.6 * q && r.stun <= 0 && (face > 0.8 || v < 2) && safe && this.t > RULE.calm && rnd() < RULE.eager[0] + RULE.eager[1] * q) r.want = true;
  }
}

// 세 판을 이어서 하는 한 경기
export class Match {
  constructor(players, { seed = 1, aim = 0 } = {}) { this.players = players; this.seed = seed; this.aim = aim; this.round = -1; this.score = players.map(() => 0); this.kos = players.map(() => 0); this.wins = players.map(() => 0); this.log = []; this.next(); }
  next() { this.round++; this.bout = new Bout(this.players, { seed: this.seed, round: this.round, aim: this.aim }); return this.bout; }
  // 한 판이 끝나면 점수를 더합니다. [{ id, place, kos, points }]
  settle() { const got = this.bout.racers.map((r) => ({ id: r.id, place: r.place, kos: r.kos, points: POINTS[r.place - 1] + r.kos })); for (const g of got) { this.score[g.id] += g.points; this.kos[g.id] += g.kos; if (g.place === 1) this.wins[g.id]++; } this.log.push(got); return got; }
  get last() { return this.round >= ROUNDS.length - 1; }
  // 점수, 이긴 판, 밀어낸 수, 마지막 판 등수 차례로 견줍니다.
  table() { const end = this.log.at(-1); return this.players.map((p, id) => ({ id, score: this.score[id], wins: this.wins[id], kos: this.kos[id] })).sort((a, b) => b.score - a.score || b.wins - a.wins || b.kos - a.kos || (end ? end[a.id].place - end[b.id].place : 0)); }
}
