// 어느 맵에서 어느 친구를 골라도 1등을 할 수 있고, 늘 1등은 아닌지 봅니다. 맵과 친구마다 따로 나누어 함께 돌립니다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { buildCourse, COURSES } from '../src/course.js';
import { Race, makeRng } from '../src/sim.js';
import { KINDS, ALL_IDS as KIND_IDS, roster } from '../src/kinds.js';
const N = 60; // 24번만 달리면 운에 따라 실제 승률(산의 순록 약 70%)보다 크게 높게 나오기도 해서 넉넉히 달립니다.
if (!isMainThread) {
  const { map, kinds } = workerData, course = buildCourse(COURSES[map]);
  parentPort.postMessage(kinds.map((kind) => { let wins = 0; for (let seed = 1; seed <= N; seed++) { const f = roster(kind, makeRng(seed), 1, false, KIND_IDS); f[0] = { ...f[0], human: false, skill: 0.95, basePace: 1 }; const race = new Race(course, f, seed); race.racers[0].proxy = true; while (race.t < 200 && !race.racers[0].done) race.step(null); if (race.racers[0].place === 1) wins++; } return [kind, wins]; }));
} else for (const [map, def] of COURSES.entries()) test(`${def.name}: 누구를 골라도 1등을 할 수 있다`, async (t) => {
  const part = (kinds) => new Promise((ok, no) => new Worker(new URL(import.meta.url), { workerData: { map, kinds } }).once('message', ok).once('error', no));
  const res = (await Promise.all([part(KIND_IDS.slice(0, 2)), part(KIND_IDS.slice(2, 4)), part(KIND_IDS.slice(4))])).flat(); t.diagnostic(res.map(([k, w]) => `${KINDS[k].label} ${w}/${N}`).join(', '));
  for (const [kind, w] of res) assert.ok(w >= 1 && w <= N * 0.9, `${KINDS[kind].label} ${w}/${N}`);
});
