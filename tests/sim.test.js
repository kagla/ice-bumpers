// 얼음판 밀어내기 규칙 확인: node --test tests/sim.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { Arena, ROUNDS, INNER, TILE, hexDist } from '../src/arena.js';
import { Bout, Match, DT, RULE, POINTS, makeRng } from '../src/sim.js';
import { KINDS, KIND_IDS, HIDDEN, BARS, LEVELS, CHEAT, cheatOf, roster } from '../src/kinds.js';

const STILL = { x: 0, z: 0, dash: false };
// 사람 둘을 원하는 자리에 세웁니다. 나머지는 없습니다.
function duel(a = {}, b = {}, opt = {}) { const g = new Bout([{ name: 'a', human: true, stat: a.stat }, { name: 'b', human: true, stat: b.stat }], { seed: 3, ...opt }); g.nextItem = 1e9; const set = (r, o) => Object.assign(r, { vx: 0, vz: 0, x: 0, z: 0 }, o); set(g.racers[0], { x: -3, ...a }); set(g.racers[1], { x: 3, ...b }); return g; }
const run = (g, sec, inputs = STILL) => { const seen = []; for (let i = 0; i < sec / DT; i++) { g.step(typeof inputs === 'function' ? inputs(i * DT) : inputs); seen.push(...g.drain()); } return seen; };
const push = (stat, state = {}) => { const g = duel({ stat, x: -2.6, vx: 10, ...state }, { x: 0 }); let far = 0; for (let i = 0; i < 30; i++) { g.step(STILL); far = Math.max(far, g.racers[1].vx); } return far; };

test('얼음판은 빈틈없이 이어지고 바깥은 물이다', () => {
  const a = new Arena(ROUNDS[0], makeRng(1)); assert.equal(a.tiles.length, 61); const rnd = makeRng(9);
  for (let i = 0; i < 3000; i++) { const r = Math.sqrt(rnd()) * 11, t = rnd() * 6.283, x = Math.cos(t) * r, z = Math.sin(t) * r, u = a.at(x, z); assert.ok(u, `${x} ${z}`); assert.ok(hexDist(x - u.x, z - u.z) <= INNER + 1e-6); }
  assert.equal(a.at(18, 0), undefined); assert.equal(a.on(0, 0).ring, 0); assert.ok(a.reach > 13 && a.reach < 15); assert.ok(TILE > INNER);
});

test('둘째 판은 가운데가 비어 있고 셋째 판에는 통나무가 있다', () => {
  assert.equal(new Arena(ROUNDS[1], makeRng(1)).at(0, 0), undefined); assert.ok(new Bout([{ name: 'a' }], { round: 2 }).log); assert.equal(new Bout([{ name: 'a' }], { round: 0 }).log, null);
});

test('얼음은 바깥쪽부터 금이 가고, 금이 간 뒤 가라앉는다', () => {
  for (const def of ROUNDS) { const a = new Arena(def, makeRng(5)), at = {}; for (const u of a.tiles) (at[u.ring] ??= []).push(u.at); const rings = Object.keys(at).map(Number).sort(); for (let i = 1; i < rings.length; i++) assert.ok(Math.min(...at[rings[i - 1]]) >= Math.min(...at[rings[i]]));
    const seen = []; for (let t = 0; t < 100; t += DT) a.step(t, RULE.crack, (type, u) => seen.push([type, u.id, t])); assert.equal(a.alive, 0); for (const u of a.tiles) { const c = seen.find((e) => e[0] === 'crack' && e[1] === u.id), s = seen.find((e) => e[0] === 'sink' && e[1] === u.id); assert.ok(s[2] - c[2] > RULE.crack - 0.05); } }
});

test('밀면 그쪽으로 빨라지고, 손을 떼면 미끄러지다 느려진다', () => {
  const g = duel(); run(g, 1, { x: 0, z: -1, dash: false }); const v = -g.racers[0].vz; assert.ok(v > 6 && v <= RULE.speed + 0.01, String(v)); const z = g.racers[0].z; run(g, 0.4); assert.ok(g.racers[0].z < z - 1); assert.ok(-g.racers[0].vz < v && -g.racers[0].vz > v * 0.5);
});

test('돌진은 튀어 나가고, 다시 쓰려면 채워야 한다', () => {
  const g = duel({ x: 0, z: 7 }, { x: 9, z: -3 }); let e = run(g, 0.1, { x: 0, z: -1, dash: true }); assert.equal(e.filter((q) => q.type === 'dash' && q.id === 0).length, 1); assert.ok(-g.racers[0].vz > RULE.dash * 0.9); assert.equal(g.racers[0].left, 0);
  e = run(g, 0.3, { x: 0, z: -1, dash: true }); assert.equal(e.filter((q) => q.type === 'dash' && q.id === 0).length, 0); g.racers[0].want = false; Object.assign(g.racers[0], { x: 0, z: 0, vx: 0, vz: 0 }); e = run(g, RULE.cool); assert.ok(e.some((q) => q.type === 'ready' && q.id === 0)); assert.equal(g.racers[0].left, 1);
});

test('달려든 쪽이 덜 밀리고 받힌 쪽이 날아간다', () => {
  const g = duel({ x: -2.6, vx: 11 }, { x: 0 }), e = run(g, 0.4); const [a, b] = g.racers; assert.ok(e.some((q) => q.type === 'bump')); assert.ok(b.vx > 5, String(b.vx)); assert.ok(b.vx > a.vx + 2); assert.equal(b.last, 0);
});

test('힘, 글러브, 붕어빵은 더 세게 밀고 무거우면 덜 밀린다', () => {
  const base = push({}); assert.ok(push({ push: 1.2 }) > base * 1.05); assert.ok(push({}, { glove: 5 }) > base * 1.5); assert.ok(push({}, { big: 5 }) > base * 1.2);
  const h = duel({ x: -2.6, vx: 10 }, { x: 0, stat: { mass: 1.5 } }); let v = 0; for (let i = 0; i < 30; i++) { h.step(STILL); v = Math.max(v, h.racers[1].vx); } assert.ok(v < base);
});

test('글러브는 한 번 치면 없어진다', () => {
  const g = duel({ x: -2.6, vx: 10, glove: 8 }, { x: 0 }), e = run(g, 0.4); assert.equal(g.racers[0].glove, 0); assert.ok(e.some((q) => q.type === 'bump' && q.glove));
});

test('물에 빠지면 탈락하고 민 친구가 점수를 얻는다', () => {
  const g = duel({ x: 0 }, { x: 10.5, z: 0, vx: 12 }); g.racers[1].last = 0; g.racers[1].lastAt = 0; const e = run(g, 2.5), out = e.find((q) => q.type === 'out'); assert.deepEqual([out.id, out.by, out.place], [1, 0, 2]); assert.equal(g.racers[0].kos, 1); assert.equal(g.racers[0].place, 1); assert.ok(g.over > 0); assert.ok(e.some((q) => q.type === 'win' && q.id === 0));
});

test('받힌 지 오래되면 스스로 빠진 것으로 본다', () => {
  const g = duel({ x: 0 }, { x: 10.5, vx: 12 }); g.racers[1].last = 0; g.racers[1].lastAt = -RULE.credit - 1; run(g, 2.5); assert.equal(g.racers[1].out, true); assert.equal(g.racers[0].kos, 0);
});

test('둘이 함께 빠져도 판이 끝나고 등수가 겹치지 않는다', () => {
  const g = duel({ x: -30 }, { x: 30 }); run(g, 2); assert.ok(g.over); assert.deepEqual(g.racers.map((r) => r.place).sort(), [1, 2]);
});

test('물범은 한 번 물에서 뛰어오르고, 두 번째에는 탈락한다', () => {
  const g = duel({ x: 0 }, { x: 10.5, vx: 12, stat: KINDS.seal.stat }); const seal = g.racers[1]; assert.equal(seal.saves, 1); const e = run(g, 3); assert.ok(e.some((q) => q.type === 'rescue') && e.some((q) => q.type === 'land')); assert.equal(seal.out, false); assert.ok(g.arena.on(seal.x, seal.z)); Object.assign(seal, { x: 30, z: 0, y: 0 }); run(g, 2); assert.equal(seal.out, true);
});

test('흰올빼미는 얼음 밖에서 잠깐 버티고 돌아온다', () => {
  const edge = { x: 12.5, z: 0, vx: 3 }, back = { x: -1, z: 0, dash: false }, owl = duel({ ...edge, stat: KINDS.owl.stat }, { x: 0, z: 6 }), other = duel(edge, { x: 0, z: 6 }); const e = run(owl, 1.5, (t) => (t < 0.25 ? { x: 1, z: 0, dash: false } : back)); run(other, 1.5, (t) => (t < 0.25 ? { x: 1, z: 0, dash: false } : back)); assert.ok(e.some((q) => q.type === 'hover')); assert.equal(owl.racers[0].out, false); assert.equal(owl.racers[0].y, 0); assert.ok(other.racers[0].out || other.racers[0].y < 0);
});

test('누는 돌진을 두 번 이어서 쓴다', () => {
  const g = duel({ x: 0, z: 9, stat: KINDS[HIDDEN].stat }, { x: 9, z: -3 }), e = run(g, 0.7, (t) => ({ x: 0, z: -1, dash: Math.round(t / DT) % 20 === 1 })); assert.equal(e.filter((q) => q.type === 'dash' && q.id === 0).length, 2);
});

test('통나무에 맞으면 도는 쪽으로 밀리고 점점 빨라진다', () => {
  const g = duel({ x: 5, z: 1.9 }, { x: -9, z: -3 }, { round: 2 }); g.log.a = 0; const w = g.log.w, e = run(g, 0.8); assert.ok(e.some((q) => q.type === 'log' && q.id === 0)); assert.ok(g.racers[0].z > 3); run(g, 10); assert.ok(g.log.w > w);
});

test('붕어빵을 먹으면 커졌다가 돌아온다', () => {
  const g = duel({ x: 0 }, { x: 8 }); g.items.push({ id: 0, type: 'bread', x: 0, z: 0, y: 0, born: -9 }); let e = run(g, 1); assert.ok(e.some((q) => q.type === 'take' && q.what === 'bread')); assert.ok(g.racers[0].size > RULE.size * 1.3); e = run(g, RULE.big); assert.ok(e.some((q) => q.type === 'small')); run(g, 0.6); assert.ok(g.racers[0].size < RULE.size * 1.03);
});

test('세 판을 끝까지 하면 점수가 맞고 같은 씨앗은 같은 결과를 낸다', () => {
  const play = (seed) => { const m = new Match(roster('otter', makeRng(seed), 1).map((p) => ({ ...p, human: false, skill: p.skill ?? 0.6 })), { seed }); for (;;) { const b = m.bout; let n = 0; while (!b.done && n++ < 100 / DT) { b.step(null); for (const r of b.racers) assert.ok(Number.isFinite(r.x + r.z + r.y + r.vx + r.vz)); } assert.ok(b.over && b.over < 82, String(b.over)); const got = m.settle(); assert.deepEqual(got.map((g) => g.place).sort(), [1, 2, 3, 4, 5, 6]); if (m.last) break; m.next(); } return m; };
  for (const seed of [4, 11]) { const m = play(seed), sum = m.score.reduce((a, b) => a + b, 0), kos = m.kos.reduce((a, b) => a + b, 0); assert.equal(sum, POINTS.reduce((a, b) => a + b, 0) * 3 + kos); const t = m.table(); for (let i = 1; i < 6; i++) assert.ok(t[i - 1].score >= t[i].score); if (seed === 4) assert.deepEqual(play(seed).score, m.score); }
});

test('친구마다 다르고, 치트키와 난이도가 준비돼 있다', () => {
  assert.equal(KIND_IDS.length, 6); assert.equal(new Set([...KIND_IDS, HIDDEN].map((k) => BARS.map(([b]) => KINDS[k].bars[b]).join())).size, 7); assert.equal(new Set([...KIND_IDS, HIDDEN].map((k) => KINDS[k].trait)).size, 7);
  assert.equal(cheatOf('솔그루'), 'max'); assert.ok(cheatOf('그누보드')); assert.ok(!cheatOf('아무거나')); assert.equal(LEVELS.length, 3); for (const [b] of BARS) assert.equal(CHEAT.bars[b], 5);
  const f = roster('owl', makeRng(2), 1); assert.equal(f.length, 6); assert.equal(f[0].kind, 'owl'); assert.equal(new Set(f.map((p) => p.kind)).size, 6);
});
