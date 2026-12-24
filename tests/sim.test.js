import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCourse, COURSES, SNOW_HILL, WIND_PEAK, OBSTACLE_SIZE } from '../src/course.js';
import { Race, makeRng } from '../src/sim.js';
import { KINDS, KIND_IDS, ALL_IDS, HIDDEN, LEVELS, CHEAT, cheatStat, cheatOf, roster } from '../src/kinds.js';

const maps = COURSES.map(buildCourse), [hill, lake, peak] = maps;
const field = (kind, seed, level = 1) => roster(kind, makeRng(seed), level);
// 한 명만 세워 원하는 자리에서 달리게 합니다.
const solo = (course, kind, s, d = 0, v = 22, level = 1) => { const race = new Race(course, [{ name: kind, kind, human: true, stat: KINDS[kind].stat }], 1, level), r = race.racers[0]; Object.assign(r, { s, d, v, y: course.ground(s, d) }); return { race, r }; };
const still = { x: 0, jump: false };

// 사람 자리를 컴퓨터 판단으로 대신 달리게 합니다.
function run(course, seed, skill, level = 1, kind = KIND_IDS[seed % 6]) {
  const f = field(kind, seed, level); f[0] = { ...f[0], human: false, skill, basePace: 1 };
  const race = new Race(course, f, seed, level); race.racers[0].proxy = true;
  while (race.t < 200 && race.racers.some((r) => !r.done)) race.step(null);
  return race;
}
for (const course of maps) test(`${course.def.name}: 어느 난이도든 모두 42~85초에 들어온다`, () => {
  for (let level = 0; level < 3; level++) for (let seed = 1; seed <= 4; seed++) for (const r of run(course, seed, 0.8, level).racers) { assert.ok(r.done && Number.isFinite(r.d + r.y + r.v), `${LEVELS[level].name} ${seed}`); assert.ok(r.time > 42 && r.time < 85, `${r.time}`); }
});
test('보통부터는 가만히 있으면 1등을 못 한다', () => {
  for (const course of maps) for (const level of [1, 2]) for (let seed = 1; seed <= 6; seed++) { const race = new Race(course, field(KIND_IDS[seed % 6], seed, level), seed, level); while (race.t < 200 && !race.racers[0].done) race.step(still); assert.notEqual(race.racers[0].place, 1, `${course.def.name} ${seed}`); }
});
test('어느 난이도에서도 길이 완전히 막히지 않는다', () => {
  // 뛰어넘지 못하는 장애물을 비켜 갈 자리가 어느 곳에나 1.6m 넘게 남아야 합니다. (굴러다니는 눈덩이는 움직이므로 빼고 봅니다.)
  for (const course of maps) for (let s = 90; s < course.finish; s++) {
    const half = course.halfAt(s) - 0.7, block = course.obstacles.filter((o) => o.h > 1.1 && !o.sweep && Math.abs(o.s - s) < 6).map((o) => [o.d - o.hd - 0.5, o.d + o.hd + 0.5]).sort((a, b) => a[0] - b[0]);
    let at = -half, room = 0; for (const [a, b] of block) { room = Math.max(room, a - at); at = Math.max(at, b); } room = Math.max(room, half - at);
    assert.ok(room > 1.6, `${course.def.name} ${s}m ${room.toFixed(2)}`);
  }
});
test('맵마다 이름·모습·유리한 친구가 다르고, 첫 화면 구간은 같다', () => {
  for (const key of ['id', 'name', 'note', 'theme']) assert.equal(new Set(COURSES.map((c) => c[key])).size, 3, key);
  assert.deepEqual(COURSES.flatMap((c) => c.good).sort(), [...KIND_IDS].sort(), '여섯 친구가 한 번씩 유리하다');
  for (let s = 0; s < 90; s += 5) for (const c of [lake, peak]) { assert.ok(Math.abs(c.baseY(s) - hill.baseY(s)) < 0.01, `${s}`); assert.equal(c.curvAt(s), hill.curvAt(s)); }
});
test('어려울수록 장애물이 많고 상대가 빠르다', () => {
  for (const course of maps) { const n = [0, 1, 2].map((l) => new Race(course, field('seal', 1, l), 1, l).obstacles.length); assert.ok(n[0] < n[1] && n[1] < n[2], `${n}`); }
  const pace = [0, 1, 2].map((l) => LEVELS[l].rivals.reduce((a, [, p]) => a + p, 0)); assert.ok(pace[0] < pace[1] && pace[1] < pace[2]);
});
test('여섯 명은 서로 다른 친구이고 나는 고른 동물이다', () => {
  for (let level = 0; level < 3; level++) for (const kind of KIND_IDS) for (let seed = 1; seed <= 6; seed++) { const f = field(kind, seed, level); assert.equal(f.length, 6); assert.equal(f[0].kind, kind); assert.ok(f[0].human); assert.equal(new Set(f.map((r) => r.name)).size, 6); assert.equal(new Set(f.map((r) => r.kind)).size, 6); }
});
test('치트키는 정해진 말일 때만 듣고, 고른 친구만 강해진다', () => {
  for (const ok of ['솔그루', ' 솔그루 ', '솔그루'.normalize('NFD')]) assert.equal(cheatOf(ok), 'max', ok); for (const ok of ['그누보드', ' 그누 보드 ', '그누보드'.normalize('NFD')]) assert.equal(cheatOf(ok), HIDDEN, ok);
  for (const no of ['', '솔그', '솔그루루', 'thfrmfn', '솔구루', '그누', '그누보', '그누보드드', 'constructor', '__proto__']) assert.equal(cheatOf(no), null, no);
  assert.ok(Object.values(CHEAT.bars).every((n) => n === 5));
  for (const kind of ALL_IDS) { const f = roster(kind, makeRng(3), 1, true), own = KINDS[kind].stat, s = cheatStat(kind); assert.deepEqual(f[0].stat, s); for (const r of f.slice(1)) assert.equal(r.stat, KINDS[r.kind].stat); for (const k of ['base', 'steer', 'jump', 'trickBoost', 'hitKeep']) assert.ok(s[k] >= (own[k] ?? 0), `${kind} ${k}`); assert.ok(s.stun <= (own.stun ?? 1) && s.snackNeed === 2); }
  assert.equal(KINDS.redpanda.stat.jump, undefined, '원래 능력은 그대로다');
});
test('숨은 친구는 찾기 전에는 나오지 않고, 찾은 뒤에는 상대로도 나온다', () => {
  assert.equal(KIND_IDS.length, 6); assert.ok(!KIND_IDS.includes(HIDDEN)); let met = 0;
  for (let seed = 1; seed <= 40; seed++) { assert.ok(!roster('owl', makeRng(seed)).some((r) => r.kind === HIDDEN)); const f = roster('owl', makeRng(seed), 1, false, ALL_IDS); assert.equal(new Set(f.map((r) => r.kind)).size, 6); met += f.some((r) => r.kind === HIDDEN); }
  assert.ok(met > 20 && met < 40, `${met}`); const f = roster(HIDDEN, makeRng(1), 1, false, ALL_IDS); assert.equal(f[0].kind, HIDDEN); assert.equal(f.length, 6); assert.equal(new Set(f.map((r) => r.kind)).size, 6);
});
test('그누만 한 번 뛰어 묘기를 두 번 하고, 두 번 하면 더 빨라지며, 덜 끝내고 닿으면 넘어진다', () => {
  // 공중에 띄워 놓고 점프 단추를 여러 번 누릅니다. high: 처음 솟는 빠르기
  const go = (kind, high, taps, map = hill) => { const { race, r } = solo(map, kind, 60); r.air = true; r.vy = high; const log = []; for (let i = 0; i < 240 && (r.air || i < 5); i++) { race.step({ x: 0, jump: taps.some((t) => Math.abs(race.t - t) < 1e-3 + 1 / 120) }); for (const e of race.drain()) if (e.type.startsWith('trick') || e.type === 'crash') log.push(e.what ?? `${e.type}${e.flip ?? ''}`); } return { log, r }; };
  const two = [0.2, 0.75, 1.3], one = [0.2]; assert.deepEqual(go('gnu', 13, two).log, ['trick1', 'trick2', 'trickland2'], '두 번까지'); for (const kind of KIND_IDS) assert.deepEqual(go(kind, 13, two).log, ['trick1', 'trickland1'], kind);
  assert.deepEqual(go('gnu', 13, one).log, ['trick1', 'trickland1']); const a = go('gnu', 13, two).r, b = go('gnu', 13, one).r; assert.ok(a.v > b.v + 0.5 && a.boostGain > b.boostGain + 2 && a.boost > b.boost + 0.5 && a.tricks === 2 && b.tricks === 1, `${a.v} ${b.v}`);
  assert.equal(go('gnu', 6.5, two).log.at(-1), 'trickfail', '낮게 뛰고 욕심내면 넘어진다');
});
test('능력 차이가 실제 움직임에 드러난다', () => {
  const free = (kind, x = 0, jump = false) => { const { race, r } = solo(hill, kind, 60); let top = 0; for (let i = 0; i < (jump ? 40 : 25); i++) { race.step({ x, jump: jump && i === 0 }); top = Math.max(top, r.y - hill.ground(r.s, r.d)); } return { r, top }; };
  assert.ok(free('reindeer', 0, true).top > free('redpanda', 0, true).top * 1.15, '순록이 더 높이 뛴다');
  assert.ok(Math.abs(free('otter', 1).r.d) > Math.abs(free('reindeer', 1).r.d) * 1.15, '수달이 더 빨리 비킨다');
  const [a, b, lo, hi] = SNOW_HILL.powder[0], deep = (kind) => { const { race, r } = solo(hill, kind, a + 1, (lo + hi) / 2); while (r.s < b - 1 && race.t < 9) race.step(still); return race.t; };
  assert.ok(deep('seal') < deep('redpanda') * 0.95, '물범이 깊은 눈을 빨리 지난다');
  const hang = (course, kind) => { const { race, r } = solo(course, kind, 60); race.step({ x: 0, jump: true }); while (r.air && race.t < 5) race.step(still); return race.t; };
  assert.ok(hang(hill, 'owl') > hang(hill, 'redpanda') * 1.08, '올빼미가 더 오래 난다'); assert.ok(hang(lake, 'owl') > hang(hill, 'owl'), '올빼미는 얼음 호수에서 더 오래 난다');
  const eat = (kind) => { const { race, r } = solo(hill, kind, 60); let n = 0; for (const q of hill.snacks.filter((x) => x.h < 1.4)) { Object.assign(r, { s: q.s, d: q.d, y: hill.ground(q.s, q.d), air: false }); race.touch(r, r.s - 0.3); n++; if (r.rush > 0) return n; } return 99; };
  assert.equal(eat('croc'), 2); assert.equal(eat('redpanda'), 3);
});
test('얼음 구멍에 빠지면 느려지고, 뛰어넘으면 괜찮다', () => {
  const o = lake.obstacles.find((q) => q.type === 'hole' && q.lv === 0), go = (jump) => { const { race, r } = solo(lake, 'redpanda', o.s - 7, o.d); for (let i = 0; r.s < o.s + 3 && i < 200; i++) race.step({ x: 0, jump: jump && i === 6 }); return r; };
  assert.equal(go(false).hits, 1); assert.equal(go(true).hits, 0);
});
test('눈두더지는 올라왔을 때만 부딪힌다', () => {
  const o = hill.obstacles.find((q) => q.type === 'mole' && q.lv === 0), go = (up) => { const { race, r } = solo(hill, 'redpanda', o.s - 1.6, o.d); while ((hill.up(o, race.t) === 1 && hill.up(o, race.t + 0.2) === 1) !== up || (!up && (hill.up(o, race.t) > 0 || hill.up(o, race.t + 0.3) > 0))) race.t += 1 / 60; while (r.s < o.s + 2) race.step(still); return r.hits; };
  assert.equal(go(true), 1); assert.equal(go(false), 0);
});
test('높은 통나무 더미는 순록만 뛰어넘는다', () => {
  // 평평한 길에 더미 하나만 놓고, 가장 좋은 때를 포함해 여러 때에 뛰어 봅니다.
  const flat = buildCourse({ ...SNOW_HILL, bumps: [], ramps: [], streams: [], ice: [], powder: [], pads: [], snacks: [], segments: [[300, 0, -0.12, 8]], obstacles: [['stack', 150, 0]] });
  const best = (kind) => { let ok = 0; for (let wait = 0; wait < 60; wait++) { const { race, r } = solo(flat, kind, 130); r.y = flat.ground(130, 0); for (let i = 0; r.s < 156 && i < 300; i++) race.step({ x: 0, jump: i === wait }); if (r.hits === 0) ok++; } return ok; };
  assert.ok(best('reindeer') >= 3, `순록 ${best('reindeer')}`); for (const kind of ALL_IDS) if (kind !== 'reindeer') assert.equal(best(kind), 0, KINDS[kind].label);
  assert.ok(OBSTACLE_SIZE.stack.h > 1.35);
});
test('옆바람은 옆으로 밀지만 반대로 버틸 수 있다', () => {
  const [a, , force] = WIND_PEAK.wind[0], go = (x) => { const { race, r } = solo(peak, 'redpanda', a + 8); for (let i = 0; i < 40; i++) race.step({ x, jump: false }); return r.d; };
  assert.ok(Math.sign(go(0)) === Math.sign(force) && Math.abs(go(0)) > 0.3, `${go(0)}`); assert.ok(Math.sign(go(-Math.sign(force))) !== Math.sign(force)); assert.equal(hill.windAt(300, 1), 0);
});
