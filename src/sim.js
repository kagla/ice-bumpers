// 경주 규칙: 미끄러지기, 점프, 공중 묘기, 부딪힘, 컴퓨터 선수. 화면과 무관하게 1/60초씩 계산합니다.
export const DT = 1 / 60;
export const RULE = {
  base: 20.5, slopeGain: 26, accel: 0.95, steer: 10.5, gravity: 18, jump: 6.7,
  padGain: 8, padTime: 1.3, rushGain: 9, rushTime: 2.6, snackNeed: 3, trickTime: 0.5, trickGain: 6.5, trickBoost: 1.0, flipTime: 0.46, flipGain: 2.5, flipBoost: 0.9,
  iceGain: 2.5, powderMul: 0.68, hitKeep: 0.32, stun: 0.75, safe: 1.4, streamMul: 0.35, iceGrip: 2.4,
};
const PLAIN = { base: 0, steer: 1, jump: 1, stun: 1, glide: 1, airGrip: 2.6, airGain: 0, snackNeed: RULE.snackNeed, rushTime: RULE.rushTime, mass: 1, flips: 1 };

export function makeRng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class Race {
  // players: [{ name, human, skill, stat }]  stat: 캐릭터 능력(kinds.js)
  // level: 0 쉬움, 1 보통, 2 어려움 (장애물 수가 달라집니다)
  constructor(course, players, seed = 1, level = 1) {
    this.course = course; this.level = level; this.obstacles = course.obstacles.filter((o) => o.lv <= level); this.rng = makeRng(seed); this.t = 0; this.events = []; this.finished = 0;
    this.taken = new Map(); this.broken = new Map();
    const lanes = players.map((_, i) => i);
    this.racers = players.map((p, i) => {
      const row = i % 2, d = (lanes[i] - (players.length - 1) / 2) * 2.3;
      return { ...p, k: { ...PLAIN, ...p.stat, ...course.def.home?.[p.kind] }, over: 1.1 * (p.stat?.jump ?? 1) ** 2, id: i, s: 21 - row * 2.6, d, y: 0, v: 0, vd: 0, vy: 0, air: false, airT: 0, hop: false, stun: 0, safe: 0, boost: 0, boostGain: 0, rush: 0, snacks: 0, snackTotal: 0,
        trick: 0, trickLen: 0.5, flip: 0, landBonus: 0, tricks: 0, hits: 0, inStream: false, done: false, time: 0, place: i + 1, steer: 0, jumpBuf: 0, surface: 'snow', slope: 0, ai: { lane: d, think: this.rng() * 0.2, plan: null, seen: new Set(), miss: new Set() } };
    });
    for (const r of this.racers) r.y = course.ground(r.s, r.d);
    this.rank();
  }
  emit(type, r, extra) { this.events.push({ type, id: r.id, ...extra }); }
  drain() { const e = this.events; this.events = []; return e; }

  // input: { x: -1~1, jump: 눌린 순간 true }
  step(input) {
    this.t += DT;
    for (const r of this.racers) {
      if (r.human && input) { r.steer = clamp(input.x || 0, -1, 1); if (input.jump) r.jumpBuf = 0.13; }
      else this.think(r);
      this.move(r);
    }
    this.bump(); this.rank();
  }

  move(r) {
    const C = this.course, R = RULE;
    r.stun = Math.max(0, r.stun - DT); r.safe = Math.max(0, r.safe - DT); r.boost = Math.max(0, r.boost - DT); r.rush = Math.max(0, r.rush - DT); r.jumpBuf = Math.max(0, r.jumpBuf - DT);
    if (!r.done) r.time = this.t;
    const slope = C.slopeAt(r.s, r.d); r.slope = slope; r.surface = r.air ? 'air' : C.surface(r.s, r.d);
    // 앞으로 가는 빠르기
    let want = R.base + r.k.base + clamp(-slope - 0.11, -0.12, 0.2) * R.slopeGain;
    if (r.boost > 0) want += r.boostGain;
    if (r.rush > 0) want += R.rushGain;
    if (r.air && r.airT > 0.25) want += r.k.airGain;
    if (r.surface === 'ice') want += r.k.iceGain ?? R.iceGain;
    if (r.surface === 'powder' && r.rush <= 0) want *= r.k.powderMul ?? R.powderMul;
    if (!r.human) want *= r.pace ?? 1;
    if (r.stun > 0) want *= 0.45;
    if (r.done) want = Math.max(0, 11 - (r.s - C.finish) * 0.16);
    const k = r.done ? 1.3 : want > r.v ? (r.boost > 0 || r.rush > 0 || (r.air && r.k.airGain) ? 3.4 : R.accel) : r.surface === 'powder' ? 3 : 0.8;
    r.v += (want - r.v) * Math.min(1, k * DT);
    // 옆으로 가는 빠르기: 빙판과 공중에서는 방향이 늦게 바뀝니다.
    const grip = r.air ? r.k.airGrip : r.surface === 'ice' ? r.k.iceGrip ?? R.iceGrip : 9;
    const turn = r.stun > 0 ? 0.35 : 1;
    const out = -C.curvAt(r.s) * r.v * r.v * 0.32 + (r.done ? 0 : (C.windAt(r.s, this.t) * (r.air ? 1.5 : 1)) / Math.sqrt(r.k.mass));
    r.vd += ((r.steer * R.steer * r.k.steer * turn * clamp(r.v / 14, 0.25, 1) + out) - r.vd) * Math.min(1, grip * DT);
    const prevS = r.s;
    r.s += r.v * DT; r.d += r.vd * DT;
    // 길 가장자리의 눈 둑
    const half = C.halfAt(r.s) - 0.7;
    if (Math.abs(r.d) > half) {
      const side = Math.sign(r.d); r.d = side * half; if (side * r.vd > 3 && !r.air) this.emit('bank', r); r.vd = Math.min(0, r.vd * side) * side - side * 1.2; if (!r.done) r.v *= 1 - 0.55 * DT;
    }
    // 위아래
    const g = C.ground(r.s, r.d);
    if (r.air) {
      r.vy -= R.gravity * (r.vy < 0 ? r.k.glide : 1) * DT; r.y += r.vy * DT; r.airT += DT;
      // 묘기: 첫 번째는 옆으로 한 바퀴, 두 번째(flips 가 2인 친구만)는 앞으로 한 바퀴
      if (r.jumpBuf > 0 && r.trick <= 0 && r.airT > 0.12 && r.flip < r.k.flips && r.stun <= 0) { r.flip++; r.trick = r.trickLen = r.flip > 1 ? R.flipTime : R.trickTime; r.jumpBuf = 0; this.emit('trick', r, { flip: r.flip }); }
      if (r.trick > 0) { r.trick = Math.max(0, r.trick - DT); if (r.trick === 0) r.landBonus = r.flip; }
      if (r.y <= g) this.land(r, g);
    } else {
      if (r.jumpBuf > 0 && r.stun <= 0.2 && !r.done) { r.vy = Math.max(r.v * slope, -2) + R.jump * r.k.jump; r.y = g + 0.02; r.jumpBuf = 0; this.takeoff(r, 'jump'); }
      else {
        // 땅이 중력보다 빨리 꺼지면 저절로 떠오릅니다(언덕 꼭대기, 도약대 끝).
        const free = r.y + (r.vy - R.gravity * DT) * DT;
        if (free > g + 0.03 && r.v > 9) { r.vy -= R.gravity * DT; r.y = free; const big = free - g > 0.5; this.takeoff(r, big ? 'ramp' : 'crest'); }
        else { r.vy = (g - r.y) / DT; if (r.vy > 9) r.vy = 9; r.y = g; }
      }
    }
    if (!r.done) this.touch(r, prevS);
    if (!r.done && r.s >= C.finish) { r.done = true; r.time = this.t - (r.s - C.finish) / Math.max(1, r.v); this.finished++; r.final = this.finished; this.emit('finish', r, { place: this.finished }); }
  }
  takeoff(r, how) { r.air = true; r.airT = 0; r.trick = 0; r.flip = 0; r.landBonus = 0; r.ai.flip = false; if (how !== 'crest') this.emit('takeoff', r, { how }); if (how === 'ramp') r.vy = Math.max(r.vy, 5.2); }
  land(r, g) {
    const fall = -r.vy + r.v * r.slope; r.air = false; r.y = g; r.vy = r.v * r.slope;
    if (r.trick > 0) { r.trick = 0; this.crash(r, 'trickfail'); }
    else if (r.landBonus) { const more = r.landBonus - 1; r.tricks += r.landBonus; this.speedUp(r, RULE.trickGain + more * RULE.flipGain, (r.k.trickBoost ?? RULE.trickBoost) + more * RULE.flipBoost); this.emit('trickland', r, { flip: r.landBonus }); }
    else if (r.airT > 0.3) this.emit('land', r, { fall });
    r.landBonus = 0; r.flip = 0;
  }
  speedUp(r, gain, time) { r.boostGain = Math.max(r.boost > 0 ? r.boostGain : 0, gain); r.boost = Math.max(r.boost, time); r.v += gain * 0.35; }
  crash(r, what, o) {
    if (r.safe > 0) return false;
    if (r.rush > 0 && what !== 'trickfail') { this.emit('smash', r, { what, oid: o?.id }); return true; }
    r.v *= r.k.hitKeep ?? RULE.hitKeep; r.stun = RULE.stun * r.k.stun; r.safe = r.stun + RULE.safe; r.hits++; r.boost = 0;
    this.emit('crash', r, { what, oid: o?.id }); return true;
  }
  // 얼음 구멍에 빠지면 첨벙 하고 느려집니다. 질주 중에는 위로 지나갑니다.
  dunk(r, o) { if (r.safe > 0 || r.rush > 0) return; r.v *= 0.42; r.stun = Math.max(r.stun, 0.5 * r.k.stun); r.safe = r.stun + 0.9; r.hits++; r.boost = 0; this.emit('splash', r, { oid: o.id }); }
  touch(r, prevS) {
    const C = this.course, up = r.y - C.ground(r.s, r.d);
    for (const o of this.obstacles) {
      if (o.s < prevS - 3 || o.s > r.s + 3) continue;
      if (this.broken.has(o.id) && this.t - this.broken.get(o.id) < 6) continue;
      const od = C.obstacleD(o, this.t), base = r.y - C.baseY(o.s);
      if (r.s + 0.7 > o.s - o.hs && prevS - 0.5 < o.s + o.hs && Math.abs(r.d - od) < o.hd + (o.type === 'hole' ? 0.2 : 0.5) && base < o.h && C.up(o, this.t) > 0.6) {
        if (o.type === 'hole') { this.dunk(r, o); continue; }
        if (this.crash(r, o.type, o)) { if (o.type === 'snowman' || r.rush > 0 || o.type === 'fence' || o.type === 'mole') this.broken.set(o.id, this.t); r.vd += (r.d >= od ? 1 : -1) * (o.type === 'log' || o.type === 'fence' || o.type === 'stack' ? 1 : 5); }
      }
    }
    for (const p of C.pads) if (!r.air && Math.abs(p.s - r.s) < 1.6 && Math.abs(p.d - r.d) < 1.7 && r.lastPad !== p.id) { r.lastPad = p.id; this.speedUp(r, RULE.padGain, RULE.padTime); this.emit('pad', r); }
    for (const a of C.snacks) {
      if (Math.abs(a.s - r.s) > 1.3 || Math.abs(a.d - r.d) > 1.35) continue;
      const hy = r.y + 0.8 - (C.baseY(a.s) + a.h); if (hy < -1.5 || hy > 1.6) continue;
      const last = this.taken.get(a.id); if (last !== undefined && this.t - last < 4) continue;
      this.taken.set(a.id, this.t); r.snackTotal++;
      if (r.rush <= 0) { r.snacks++; if (r.snacks >= r.k.snackNeed) { r.snacks = 0; r.rush = r.k.rushTime; r.v += 3; this.emit('rush', r); } }
      this.emit('snack', r, { sid: a.id });
    }
    const wet = C.inStream(r.s) && up < 0.12 && !r.air;
    if (wet && !r.inStream) { r.v *= RULE.streamMul; r.stun = Math.max(r.stun, 0.55); r.hits++; r.boost = 0; this.emit('splash', r); }
    r.inStream = wet;
  }
  bump() {
    const a = this.racers;
    for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) {
      const p = a[i], q = a[j], ds = q.s - p.s, dd = q.d - p.d;
      if (Math.abs(ds) > 1.9 || Math.abs(dd) > 1.25 || Math.abs(p.y - q.y) > 1.1) continue;
      const side = dd === 0 ? (i % 2 ? 1 : -1) : Math.sign(dd), push = (1.25 - Math.abs(dd)) * 0.5;
      const mp = p.k.mass / (p.k.mass + q.k.mass), mq = 1 - mp; p.d -= side * push * mq; q.d += side * push * mp; // 무거운 쪽이 덜 밀립니다.
      if (this.t - (p.bumpT ?? -9) > 0.35) { p.vd -= side * 6 * mq; q.vd += side * 6 * mp; if (Math.abs(ds) > 1) { const f = ds > 0 ? p : q, l = ds > 0 ? q : p; if (f.v > l.v) { const m = (f.v + l.v) / 2; f.v = m - 0.4; l.v = m + 0.8; } } p.bumpT = q.bumpT = this.t; this.emit('bump', p, { other: q.id }); }
    }
  }
  rank() {
    const list = [...this.racers].sort((p, q) => (p.done && q.done ? p.time - q.time : p.done ? -1 : q.done ? 1 : q.s - p.s));
    list.forEach((r, i) => { r.place = i + 1; }); this.order = list;
  }

  // 컴퓨터 선수: 앞을 훑어 가장 안전하고 이득인 줄을 고릅니다.
  think(r) {
    const C = this.course, ai = r.ai, skill = r.skill ?? 0.7;
    ai.think -= DT;
    if (ai.think <= 0) {
      ai.think = 0.16 + (1 - skill) * 0.3;
      const half = C.halfAt(r.s + 12) - 1.1, see = 14 + skill * 16;
      let best = r.d, bestCost = 1e9;
      for (let i = 0; i <= 10; i++) {
        const lane = -half + (2 * half * i) / 10;
        let cost = Math.abs(lane - r.d) * 0.5 + Math.abs(lane) * 0.08 + this.rng() * (1.6 - skill);
        for (const o of this.obstacles) {
          const ds = o.s - r.s; if (ds < 1.5 || ds > see || this.broken.has(o.id) || ai.miss.has(o.id)) continue;
          if (!ai.seen.has(o.id)) { ai.seen.add(o.id); if (this.rng() > 0.8 + skill * 0.17) { ai.miss.add(o.id); continue; } }
          const when = this.t + ds / Math.max(8, r.v); if (o.pop && C.up(o, when) < 0.1 && C.up(o, when + 0.25) < 0.1) continue;
          const od = C.obstacleD(o, when), gap = Math.abs(lane - od) - o.hd - 0.75;
          if (gap < 0) cost += (o.h < r.over ? 4 : 26) * (1.3 - ds / (see * 1.2)); else if (gap < 0.7) cost += 2;
        }
        for (const p of C.pads) { const ds = p.s - r.s; if (ds > 3 && ds < see && Math.abs(p.d - lane) < 1.3) cost -= 4.5 * skill; }
        for (const a of C.snacks) { const ds = a.s - r.s; if (ds > 3 && ds < see && a.h < 1.4 && Math.abs(a.d - lane) < 1.1) cost -= 1.5 * skill; }
        for (const m of C.ramps) { const ds = m.s - r.s; if (ds > 4 && ds < see && Math.abs(m.d - lane) < m.hw - 0.4) cost -= 3 * skill; }
        for (const [a, b, l, h] of C.powder) if (r.s + 12 > a && r.s + 4 < b && lane > l - 0.4 && lane < h + 0.4) cost += (r.k.powderMul > 0.9 ? 0 : 6) * skill;
        if (r.k.iceGrip > 5) for (const [a, b, l, h] of C.ice) if (r.s + 12 > a && r.s + 4 < b && lane > l + 0.4 && lane < h - 0.4) cost -= 3 * skill;
        for (const q of this.racers) if (q !== r && q.s > r.s && q.s - r.s < 6 && Math.abs(q.d - lane) < 1.4) cost += 1.8;
        if (cost < bestCost) { bestCost = cost; best = lane; }
      }
      ai.lane = best;
      // 앞뒤 차이가 너무 벌어지지 않게 조금만 맞춥니다.
      const me = this.racers.find((q) => q.human) ?? this.racers[0], gap = me.s - r.s;
      r.pace = (r.basePace ?? 1) * (r.proxy ? 1 : C.def.rival ?? 1) * (1 + clamp(gap / 900, -0.045, 0.05));
    }
    const dx = ai.lane - r.d; r.steer = clamp(dx * 0.75 - r.vd * 0.08, -1, 1);
    if (!r.air && r.stun <= 0) {
      const lead = r.v * (0.2 + (1 - skill) * 0.05);
      for (const o of this.obstacles) { const ds = o.s - o.hs - r.s; if (ds > 0 && ds < (o.h > 1.1 ? lead * 1.35 : lead) && o.h < r.over && !ai.miss.has(o.id) && !this.broken.has(o.id) && Math.abs(C.obstacleD(o, this.t) - r.d) < o.hd + 0.7) { r.jumpBuf = 0.1; break; } }
    } else if (r.air && r.airT > 0.13 && r.airT < 0.17 && r.vy > 3.4 && this.rng() < skill * 0.35) r.jumpBuf = 0.1;
    // 두 번째 묘기: 땅에 닿기까지 남은 때를 어림해 넉넉하면 해 봅니다. 못하는 선수는 가끔 욕심을 냅니다.
    else if (r.air && r.landBonus === 1 && r.k.flips > 1 && r.trick <= 0 && !ai.flip) { ai.flip = true; const h = Math.max(0, r.y - C.ground(Math.min(r.s + r.v * 0.4, C.finish), r.d)), left = (r.vy + Math.sqrt(r.vy * r.vy + 2 * RULE.gravity * h)) / RULE.gravity; if (left > RULE.flipTime + 0.04 + (this.rng() - 0.75) * (1.15 - skill) * 0.4) r.jumpBuf = 0.1; }
  }
}
