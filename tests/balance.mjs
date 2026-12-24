// 균형 확인: 같은 실력의 친구들이 겨룰 때 이기는 비율과, 사람 대신 실력이 다른 대리 선수가 할 때 난이도별 1등 비율을 봅니다.
// node tests/balance.mjs [경기 수]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { Bout, Match, makeRng } from '../src/sim.js';
import { KINDS, ALL_IDS, KIND_IDS, LEVELS, roster } from '../src/kinds.js';
import { ROUNDS } from '../src/arena.js';
const play = (b, cap = 100) => { while (!b.done && b.t < cap) b.step(null); return b; };
if (!isMainThread) {
  const { job, N, arg } = workerData; let out;
  if (job === 'kinds') { out = {}; const len = [], falls = []; for (let seed = 1; seed <= N; seed++) { const ids = ALL_IDS.map((_, i) => ALL_IDS[(i + seed) % 7]).slice(0, 6), rnd = makeRng(seed); ids.sort(() => rnd() - 0.5); const b = play(new Bout(ids.map((k) => ({ name: k, kind: k, stat: KINDS[k].stat, skill: 0.8 })), { seed, round: arg })); len.push(b.over); for (const r of b.racers) { const q = out[r.kind] ??= { n: 0, win: 0, place: 0, kos: 0, pts: 0 }; q.n++; q.win += r.place === 1; q.place += r.place; q.kos += r.kos; } falls.push(b.racers.reduce((a, r) => a + r.kos, 0)); } out = { out, len: len.reduce((a, b) => a + b) / N, min: Math.min(...len), max: Math.max(...len), kos: falls.reduce((a, b) => a + b) / N }; }
  else { out = [0.25, 0.55, 0.85].map((skill) => { let first = 0, place = 0, score = 0; for (let seed = 1; seed <= N; seed++) { const f = roster(KIND_IDS[seed % 6], makeRng(seed), arg); f[0] = { ...f[0], skill }; const m = new Match(f, { seed, aim: LEVELS[arg].aim }); for (;;) { play(m.bout); m.settle(); if (m.last) break; m.next(); } const t = m.table(), p = t.findIndex((x) => x.id === 0) + 1; first += p === 1; place += p; score += m.score[0]; } return [skill, first / N, place / N, score / N]; }); }
  parentPort.postMessage(out);
} else {
  const N = parseInt(process.argv[2]) || 60, go = (d) => new Promise((ok, no) => new Worker(new URL(import.meta.url), { workerData: { N, ...d } }).once('message', ok).once('error', no));
  const [a, b, c, ...lv] = await Promise.all([...[0, 1, 2].map((arg) => go({ job: 'kinds', arg })), ...[0, 1, 2].map((arg) => go({ job: 'level', arg }))]);
  [a, b, c].forEach((r, i) => console.log(`${ROUNDS[i].name}: 평균 ${r.len.toFixed(1)}초 (${r.min.toFixed(0)}~${r.max.toFixed(0)}), 밀어낸 수 ${r.kos.toFixed(1)} | ${ALL_IDS.map((k) => `${KINDS[k].label} ${(r.out[k].win / r.out[k].n * 100).toFixed(0)}% ${(r.out[k].place / r.out[k].n).toFixed(1)}등 밀기${(r.out[k].kos / r.out[k].n).toFixed(1)}`).join(', ')}`));
  lv.forEach((rows, i) => console.log(`${LEVELS[i].name}: ${rows.map(([s, w, p, q]) => `실력 ${s} → 1등 ${(w * 100).toFixed(0)}% 평균 ${p.toFixed(1)}등 ${q.toFixed(1)}점`).join(' | ')}`));
}
