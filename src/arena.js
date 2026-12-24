// 얼음판: 육각 얼음 조각을 벌집처럼 이어 붙인 판. 화면과 무관한 계산만 합니다. 단위는 미터입니다.
// 가운데가 (0, 0), x 는 오른쪽, z 는 화면 앞쪽(+면 가까움)입니다.
export const TILE = 1.72, INNER = TILE * Math.sqrt(3) / 2, RINGS = 4; // TILE: 가운데에서 꼭짓점까지, INNER: 가운데에서 변까지

// 한 경기는 세 판. 판마다 얼음판 모양과 하늘이 다릅니다.
export const ROUNDS = [
  { id: 'plain', name: '둥근 얼음판', note: '가장자리부터 얼음이 떨어져요', theme: 'morning', hole: 0, log: 0 },
  { id: 'hole', name: '구멍 난 얼음판', note: '가운데 구멍도 조심해요', theme: 'sunset', hole: 1, log: 0 },
  { id: 'log', name: '도는 통나무', note: '통나무에 밀리지 않게 피해요', theme: 'night', hole: 0, log: 7.6 },
];

const key = (q, r) => q * 64 + r;
// 한 점이 육각형 가운데에서 변 쪽으로 얼마나 나갔는지. INNER 보다 작으면 안쪽입니다.
export const hexDist = (x, z) => Math.max(Math.abs(x), Math.abs(x * 0.5 + z * 0.8660254), Math.abs(x * 0.5 - z * 0.8660254));

export class Arena {
  // state: 0 멀쩡함, 1 금이 가 흔들림, 2 가라앉음
  constructor(round, rng) {
    this.round = round; this.tiles = []; this.map = new Map();
    for (let q = -RINGS; q <= RINGS; q++) for (let r = -RINGS; r <= RINGS; r++) {
      const ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)); if (ring > RINGS || (round.hole && ring < round.hole)) continue;
      const t = { id: this.tiles.length, q, r, ring, x: TILE * Math.sqrt(3) * (q + r / 2), z: TILE * 1.5 * r, state: 0, at: Infinity, sink: 0 }; this.tiles.push(t); this.map.set(key(q, r), t);
    }
    for (const t of this.tiles) t.near = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]].map(([a, b]) => this.map.get(key(t.q + a, t.r + b))).filter(Boolean);
    this.plan(rng);
  }
  // 얼음이 떨어지는 차례: 바깥 고리부터, 이웃한 두세 조각씩. at 은 금이 가기 시작하는 시각입니다.
  plan(rng) {
    const from = [0, 58, 45, 30, 13], span = [0, 14, 9, 11, 13], hole = this.round.hole;
    for (let ring = RINGS; ring >= 1; ring--) {
      const list = this.tiles.filter((t) => t.ring === ring).sort((a, b) => Math.atan2(a.z, a.x) - Math.atan2(b.z, b.x)), groups = [];
      for (let i = 0; i < list.length;) { const n = Math.min(list.length - i, ring === 1 ? 1 : 2 + Math.floor(rng() * 2)); groups.push(list.slice(i, i + n)); i += n; }
      for (let i = groups.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [groups[i], groups[j]] = [groups[j], groups[i]]; }
      groups.forEach((g, i) => { for (const t of g) t.at = from[ring] + (span[ring] * i) / groups.length; });
    }
    if (!hole) this.map.get(0).at = 78; // 마지막 한 조각
  }
  // 이 점을 덮는 조각(없으면 undefined)
  at(x, z) {
    const r = z / (TILE * 1.5), q = x / (TILE * Math.sqrt(3)) - r / 2; let a = Math.round(q), b = Math.round(r); const c = Math.round(-q - r), da = Math.abs(a - q), db = Math.abs(b - r), dc = Math.abs(c + q + r);
    if (da > db && da > dc) a = -b - c; else if (db > dc) b = -a - c;
    return this.map.get(key(a, b));
  }
  // 얼음 위인가. pad 만큼은 가장자리를 봐줍니다.
  on(x, z, pad = 0) { const t = this.at(x, z); if (t && t.state < 2) return t; if (!pad) return null; for (const u of this.tiles) if (u.state < 2 && hexDist(x - u.x, z - u.z) < INNER + pad) return u; return null; }
  firm(x, z) { const t = this.at(x, z); return !!t && t.state === 0; }
  // 이 점에서 (dx, dz) 쪽으로 몇 미터까지 멀쩡한 얼음이 이어지는지
  room(x, z, dx, dz, far = 14) { for (let d = 0.5; d < far; d += 0.5) if (!this.firm(x + dx * d, z + dz * d)) return d - 0.5; return far; }
  // t 초의 얼음 상태로 맞추고, 바뀐 조각을 알려 줍니다.
  step(t, crackTime, on) {
    for (const u of this.tiles) {
      if (u.state === 0 && t >= u.at) { u.state = 1; on('crack', u); }
      if (u.state === 1 && t >= u.at + crackTime) { u.state = 2; u.sink = t; on('sink', u); }
    }
  }
  get alive() { let n = 0; for (const t of this.tiles) n += t.state < 2; return n; }
  // 남은 얼음의 크기(카메라가 씁니다)
  get reach() { let m = 0; for (const t of this.tiles) if (t.state < 2) m = Math.max(m, Math.hypot(t.x, t.z)); return m + TILE; }
}
