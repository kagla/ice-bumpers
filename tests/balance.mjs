// 능력 균형: 같은 실력의 여섯(일곱 가운데 하나씩 번갈아 쉼)이 달릴 때 맵마다 캐릭터별 평균 시간 차이와 1등 비율을 봅니다. [유리] 표시는 그 맵에서 유리해야 하는 친구입니다.
// node tests/balance.mjs [맵마다 경주 수]            node tests/balance.mjs [경주 수] --tune   (세 맵 평균 시간이 같아지는 base 값을 찾아 줍니다)
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { buildCourse, COURSES } from '../src/course.js';
import { Race } from '../src/sim.js';
import { KINDS, ALL_IDS as KIND_IDS } from '../src/kinds.js';
function measure({ map, base, from, N, skills }) {
  const course = buildCourse(COURSES[map]), sum = KIND_IDS.map(() => ({ t: 0, n: 0, win: 0, hits: 0, tricks: 0 }));
  for (let i = 0; i < N; i++) {
    const seed = from + i, skill = skills[i % skills.length], kinds = KIND_IDS.map((_, q) => KIND_IDS[(q + seed) % 7]).slice(0, 6);
    const race = new Race(course, kinds.map((k) => ({ name: k, kind: k, skill, basePace: 1, stat: { ...KINDS[k].stat, base: base[k] } })), seed);
    while (race.t < 120 && race.racers.some((r) => !r.done)) race.step(null);
    for (const r of race.racers) { const q = sum[KIND_IDS.indexOf(r.kind)]; q.t += r.time; q.n++; q.hits += r.hits; q.tricks += r.tricks; if (r.place === 1) q.win++; }
  }
  return sum.map((q) => ({ t: q.t / q.n, win: q.win / q.n, hits: q.hits / q.n, tricks: q.tricks / q.n }));
}
if (!isMainThread) parentPort.postMessage(measure(workerData));
else {
  const N = parseInt(process.argv[2]) || 240, tune = process.argv.includes('--tune'), base = Object.fromEntries(KIND_IDS.map((k) => [k, KINDS[k].stat.base]));
  const run = (data) => new Promise((ok, no) => new Worker(new URL(import.meta.url), { workerData: data }).once('message', ok).once('error', no));
  for (let round = 0; round < (tune ? 4 : 1); round++) {
    const all = await Promise.all(COURSES.map((_, map) => run({ map, base, from: 1 + round * N, N, skills: [0.6, 0.8, 0.95] })));
    all.forEach((res, m) => { const mean = res.reduce((a, r) => a + r.t, 0) / 7; console.log(`${COURSES[m].name} 평균 ${mean.toFixed(1)}초: ` + KIND_IDS.map((k, i) => `${COURSES[m].good.includes(k) ? '[유리]' : ''}${KINDS[k].label} ${(res[i].t - mean).toFixed(2)}초 1등 ${(res[i].win * 100).toFixed(0)}% 충돌 ${res[i].hits.toFixed(1)} 묘기 ${res[i].tricks.toFixed(1)}`).join(' | ')); });
    if (!tune) break;
    const avg = KIND_IDS.map((_, i) => all.reduce((a, r) => a + r[i].t, 0) / all.length), mean = avg.reduce((a, b) => a + b) / 7; KIND_IDS.forEach((k, i) => { base[k] += (avg[i] - mean) * 0.3; }); const low = Math.min(...Object.values(base)); for (const k of KIND_IDS) base[k] = +(base[k] - low).toFixed(3); console.log('  base →', JSON.stringify(base));
  }
}
