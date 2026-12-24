// 난이도 확인: 사람 대신 실력이 다른 대리 선수가 달릴 때 난이도와 맵마다 1등 비율과 평균 등수를 봅니다.
// node tests/levels.mjs [경주 수] [--cheat 치트키를 켠 채로] [--gnu 그누만]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { buildCourse, COURSES } from '../src/course.js';
import { Race, makeRng } from '../src/sim.js';
import { KIND_IDS, ALL_IDS, HIDDEN, LEVELS, roster } from '../src/kinds.js';
if (!isMainThread) {
  const { map, N, level, cheat, gnu } = workerData, course = buildCourse(COURSES[map]), out = [];
  for (const skill of [0.3, 0.6, 0.9]) { let win = 0, place = 0, t = 0, hits = 0; for (let seed = 1; seed <= N; seed++) { const f = roster(gnu ? HIDDEN : KIND_IDS[seed % 6], makeRng(seed), level, cheat, gnu ? ALL_IDS : KIND_IDS); f[0] = { ...f[0], human: false, skill, basePace: 1 }; const race = new Race(course, f, seed, level); race.racers[0].proxy = true; while (race.t < 150 && !race.racers[0].done) race.step(null); const r = race.racers[0]; win += r.place === 1; place += r.place; t += r.time; hits += r.hits; } out.push([level, skill, win / N, place / N, t / N, hits / N]); }
  parentPort.postMessage(out);
} else {
  const N = parseInt(process.argv[2]) || 60, all = await Promise.all(COURSES.map(async (_, map) => (await Promise.all([0, 1, 2].map((level) => new Promise((ok, no) => new Worker(new URL(import.meta.url), { workerData: { map, N, level, cheat: process.argv.includes('--cheat'), gnu: process.argv.includes('--gnu') } }).once('message', ok).once('error', no))))).flat()));
  all.forEach((rows, m) => { console.log(COURSES[m].name); for (const [l, s, w, p, t, h] of rows) console.log(`  ${LEVELS[l].name} 대리 실력 ${s}: 1등 ${(w * 100).toFixed(0)}% 평균 ${p.toFixed(1)}등 ${t.toFixed(1)}초 부딪힘 ${h.toFixed(1)}`); });
}
