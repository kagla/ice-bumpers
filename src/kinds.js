// 캐릭터별 이름, 썰매, 능력. 능력 숫자는 sim.js 의 기본값에 곱하거나 더합니다. bars 는 고르기 화면에 보이는 막대(1~5)입니다.
// base(기본 속도)는 tests/balance.mjs --tune 으로 여섯 동물의 평균 시간이 비슷해지게 맞춘 값입니다.
export const KINDS = {
  redpanda: {
    label: '레서판다', name: '토리', trait: '묘기에 성공하면 더 오래 빨라져요', bars: { jump: 3, steer: 4, trick: 5, tough: 3 },
    stat: { base: 0.25, steer: 1.06, trickBoost: 1.75 }, color: '#cf5a21', sled: { type: 'wood', main: '#e2382f' },
  },
  reindeer: {
    label: '순록', name: '솔이', trait: '가장 높이 뛰어요. 방향은 천천히 바꿔요', bars: { jump: 5, steer: 2, trick: 3, tough: 3 },
    stat: { base: 0.17, steer: 0.84, jump: 1.14 }, color: '#d9a05b', sled: { type: 'sleigh', main: '#1f8a5b', deep: '#14603f' },
  },
  otter: {
    label: '수달', name: '모카', trait: '빙판에서 미끄러지지 않고 더 빨라져요', bars: { jump: 2, steer: 5, trick: 3, tough: 2 },
    stat: { base: 0.29, steer: 1.16, jump: 0.95, iceGrip: 8, iceGain: 5.2, stun: 1.15 }, color: '#ffc21f', sled: { type: 'bob', main: '#1f6fe0', deep: '#173f86' },
  },
  seal: {
    label: '물범', name: '방울', trait: '깊은 눈도 쑥쑥, 부딪혀도 금방 일어나요', bars: { jump: 2, steer: 3, trick: 3, tough: 5 },
    stat: { base: 0.14, steer: 0.97, jump: 0.96, powderMul: 1.02, stun: 0.5, hitKeep: 0.58 }, color: '#ff86b3', sled: { type: 'donut', main: '#ff86b3' },
  },
  owl: {
    label: '흰올빼미', name: '눈송', trait: '날개를 펴고 오래 날아요. 공중에서도 방향을 바꿔요', bars: { jump: 4, steer: 3, trick: 4, tough: 2 },
    stat: { base: 0.2, steer: 0.98, glide: 0.6, airGrip: 6, stun: 1.15 }, color: '#7a55d8', sled: { type: 'saucer', main: '#7a55d8', deep: '#b79cf5' },
  },
  croc: {
    label: '악어', name: '아삭', trait: '붕어빵을 2개만 먹어도 질주해요', bars: { jump: 2, steer: 3, trick: 2, tough: 4 },
    stat: { base: 0.08, steer: 0.95, jump: 0.95, snackNeed: 2, trickBoost: 0.8, stun: 0.8, mass: 2 }, color: '#7cba2c', sled: { type: 'toboggan', main: '#ffb52e', deep: '#f07a1c' },
  },
  // 숨은 친구: 치트키 상자에 '그누보드'를 치면 나타납니다. 누(gnu)가 보드를 타서 그누보드입니다.
  gnu: {
    label: '누', name: '그누', trait: '한 번 뛰어 묘기를 두 번까지 할 수 있어요', bars: { jump: 4, steer: 3, trick: 5, tough: 2 }, hidden: true,
    stat: { base: 0.1, steer: 0.98, jump: 1.04, flips: 2, stun: 1.1 }, color: '#27407a', sled: { type: 'board', main: '#25d0a4', deep: '#22366b' },
  },
};
export const KIND_IDS = Object.keys(KINDS).filter((k) => !KINDS[k].hidden), ALL_IDS = Object.keys(KINDS), HIDDEN = 'gnu';

// 치트키: 첫 화면의 상자에 이 말을 치면 고른 친구의 막대가 모두 차고, 능력마다 자기 것과 아래 값 중 좋은 쪽을 씁니다.
export const CHEAT = {
  word: '솔그루', bars: { jump: 5, steer: 5, trick: 5, tough: 5 },
  stat: { base: 2.4, steer: 1.2, jump: 1.2, trickBoost: 2.6, iceGrip: 8, iceGain: 5.2, powderMul: 1.02, airGrip: 6, stun: 0.4, hitKeep: 0.72, snackNeed: 2, mass: 2 },
};
const LESS = new Set(['stun', 'snackNeed', 'glide']); // 작을수록 좋은 능력
export function cheatStat(kind) { const out = { ...KINDS[kind].stat }; for (const [k, v] of Object.entries(CHEAT.stat)) out[k] = out[k] === undefined ? v : LESS.has(k) ? Math.min(out[k], v) : Math.max(out[k], v); return out; }
export const WORDS = { [CHEAT.word]: 'max', 그누보드: 'gnu' }, cheatOf = (text) => { const w = text.normalize('NFC').replace(/\s/g, ''); return Object.hasOwn(WORDS, w) ? WORDS[w] : null; };

// 난이도: 함께 달리는 친구들의 실력(skill)과 빠르기(pace). 장애물 수는 course.js 의 lv 로 달라집니다.
export const LEVELS = [
  { id: 'easy', name: '쉬움', note: '장애물이 적고 친구들이 천천히 달려요', rivals: [[0.75, 0.965], [0.65, 0.955], [0.55, 0.945], [0.45, 0.935], [0.35, 0.92]] },
  { id: 'normal', name: '보통', note: '장애물과 친구들의 빠르기가 알맞아요', rivals: [[0.95, 1], [0.88, 0.99], [0.8, 0.985], [0.7, 0.98], [0.6, 0.97]] },
  { id: 'hard', name: '어려움', note: '장애물이 많고 친구들이 빨라요', rivals: [[1, 1.03], [0.98, 1.02], [0.95, 1.01], [0.9, 1], [0.85, 0.99]] },
];
// 함께 달릴 여섯: 나와 나머지 다섯 동물. 누가 잘 달리는지는 경주마다 바뀝니다. pool: 나올 수 있는 동물(일곱이면 하나는 쉽니다)
export function roster(kind, rnd = Math.random, level = 1, cheat = false, pool = KIND_IDS) {
  const rest = pool.filter((k) => k !== kind), who = (k, o) => ({ kind: k, name: KINDS[k].name, stat: KINDS[k].stat, ...o });
  for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
  return [who(kind, { human: true, ...(cheat && { stat: cheatStat(kind) }) }), ...rest.slice(0, 5).map((k, i) => { const [skill, basePace] = LEVELS[level].rivals[i]; return who(k, { skill, basePace }); })];
}
