// 캐릭터별 이름, 썰매, 능력. 능력 숫자는 sim.js 의 기본값(PLAIN)을 바꿉니다. bars 는 고르기 화면에 보이는 막대(1~5)입니다.
export const KINDS = {
  redpanda: {
    label: '레서판다', name: '토리', trait: '돌진을 더 자주 할 수 있어요', bars: { speed: 4, turn: 4, push: 3, hold: 3 },
    stat: { speed: 1.05, grip: 1.16, cool: 0.5, mass: 1.05 }, color: '#cf5a21', sled: { type: 'wood', main: '#e2382f' },
  },
  reindeer: {
    label: '순록', name: '솔이', trait: '뿔로 받으면 훨씬 멀리 밀려나요', bars: { speed: 3, turn: 2, push: 5, hold: 3 },
    stat: { grip: 0.95, push: 1.45, mass: 1.06 }, color: '#d9a05b', sled: { type: 'sleigh', main: '#1f8a5b', deep: '#14603f' },
  },
  otter: {
    label: '수달', name: '모카', trait: '얼음 위에서도 방향을 휙휙 바꿔요', bars: { speed: 5, turn: 5, push: 3, hold: 2 },
    stat: { speed: 1.05, grip: 1.5, mass: 0.98 }, color: '#ffc21f', sled: { type: 'bob', main: '#1f6fe0', deep: '#173f86' },
  },
  seal: {
    label: '물범', name: '방울', trait: '판마다 한 번, 물에 빠져도 뛰어올라요', bars: { speed: 3, turn: 3, push: 3, hold: 4 },
    stat: { speed: 1, rescue: 1, mass: 1.03 }, color: '#ff86b3', sled: { type: 'donut', main: '#ff86b3' },
  },
  owl: {
    label: '흰올빼미', name: '눈송', trait: '얼음 밖에서도 잠깐 날 수 있어요', bars: { speed: 4, turn: 3, push: 2, hold: 3 },
    stat: { speed: 1.0, hover: 0.8, mass: 0.95 }, color: '#7a55d8', sled: { type: 'saucer', main: '#7a55d8', deep: '#b79cf5' },
  },
  croc: {
    label: '악어', name: '아삭', trait: '무거워서 잘 밀리지 않아요', bars: { speed: 2, turn: 3, push: 4, hold: 5 },
    stat: { speed: 0.95, mass: 1.17 }, color: '#7cba2c', sled: { type: 'toboggan', main: '#ffb52e', deep: '#f07a1c' },
  },
  // 숨은 친구: 치트키 상자에 '그누보드'를 치면 나타납니다. 누(gnu)가 보드를 타서 그누보드입니다.
  gnu: {
    label: '누', name: '그누', trait: '돌진을 두 번 이어서 할 수 있어요', bars: { speed: 4, turn: 3, push: 4, hold: 3 }, hidden: true,
    stat: { speed: 1.05, grip: 1.1, dashes: 2, cool: 0.85, mass: 1.05 }, color: '#27407a', sled: { type: 'board', main: '#25d0a4', deep: '#22366b' },
  },
};
export const KIND_IDS = Object.keys(KINDS).filter((k) => !KINDS[k].hidden), ALL_IDS = Object.keys(KINDS), HIDDEN = 'gnu';
export const BARS = [['speed', '빠르기'], ['turn', '방향'], ['push', '힘'], ['hold', '버티기']];

// 치트키: 첫 화면의 상자에 이 말을 치면 고른 친구의 막대가 모두 차고, 능력마다 자기 것과 아래 값 중 좋은 쪽을 씁니다.
export const CHEAT = {
  word: '솔그루', bars: { speed: 5, turn: 5, push: 5, hold: 5 },
  stat: { speed: 1.14, grip: 1.75, cool: 0.5, push: 1.5, mass: 1.5, rescue: 1 },
};
const LESS = new Set(['cool']); // 작을수록 좋은 능력
export function cheatStat(kind) { const out = { ...KINDS[kind].stat }; for (const [k, v] of Object.entries(CHEAT.stat)) out[k] = out[k] === undefined ? v : LESS.has(k) ? Math.min(out[k], v) : Math.max(out[k], v); return out; }
export const WORDS = { [CHEAT.word]: 'max', 그누보드: 'gnu' }, cheatOf = (text) => { const w = text.normalize('NFC').replace(/\s/g, ''); return Object.hasOwn(WORDS, w) ? WORDS[w] : null; };

// 난이도: 상대 다섯의 실력(0~1)과 나를 노리는 정도(aim)
export const LEVELS = [
  { id: 'easy', name: '쉬움', note: '친구들이 살살 밀어요', skills: [0.44, 0.36, 0.3, 0.24, 0.18], aim: -2.5 },
  { id: 'normal', name: '보통', note: '친구들의 실력이 알맞아요', skills: [0.7, 0.6, 0.52, 0.45, 0.38], aim: -0.5 },
  { id: 'hard', name: '어려움', note: '친구들이 날쌔고 끈질겨요', skills: [0.88, 0.8, 0.73, 0.66, 0.6], aim: 0.2 },
];
// 함께할 여섯: 나와 나머지 다섯 동물. 누가 잘하는지는 경기마다 바뀝니다. pool: 나올 수 있는 동물(일곱이면 하나는 쉽니다)
export function roster(kind, rnd = Math.random, level = 1, cheat = false, pool = KIND_IDS) {
  const rest = pool.filter((k) => k !== kind), who = (k, o) => ({ kind: k, name: KINDS[k].name, stat: KINDS[k].stat, ...o });
  for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
  return [who(kind, { human: true, ...(cheat && { stat: cheatStat(kind) }) }), ...rest.slice(0, 5).map((k, i) => who(k, { skill: LEVELS[level].skills[i] }))];
}
