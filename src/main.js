import * as THREE from 'three';
import { buildCourse, COURSES } from './course.js';
import { Race, DT, RULE } from './sim.js';
import { buildWorld } from './world.js';
import { Sledder } from './racer.js';
import { THEMES } from './themes.js';
import { HELP, shootHelp } from './help.js';
import { KINDS, KIND_IDS, HIDDEN, LEVELS, CHEAT, cheatOf, roster } from './kinds.js';
import { Powder, Trails, snowfall, speedLines } from './fx.js';
import { wake, play, ride, isMuted, setMuted, music, hush, isTuneOff, setTuneOff, sleep, soundState } from './sound.js';

const $ = (id) => document.getElementById(id), body = document.body, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const touch = matchMedia('(hover: none) and (pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TALL = { reindeer: 2.75, seal: 2.75, owl: 2.55, gnu: 2.95 }; // 머리 위 화살표 높이
const LANE = [2, 0, 4, 1, 5, 3];
const clock = (t) => `${Math.floor(t / 60)}:${String((Math.floor(t * 10) / 10 % 60).toFixed(1)).padStart(4, '0')}`;

await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
try { await Promise.race([document.fonts.load('40px "Bagel Fat One"', '출발도착 길을 만드는 중'), new Promise((r) => setTimeout(r, 2500))]); } catch { /* 글꼴이 없으면 기본 글꼴 */ }

const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
let ratio = Math.min(devicePixelRatio || 1, touch ? 1.5 : 2);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1400); scene.add(camera);
// 맵: 처음 고를 때 만들고, 다시 고르면 만들어 둔 것을 씁니다. 휴대폰에서는 하나만 남겨 메모리를 아낍니다.
const built = {}, saved = (k, ok, or) => { const v = localStorage.getItem(k); return ok(v) ? v : or; };
let map = COURSES.find((c) => c.id === localStorage.getItem('sled.map')) ?? COURSES[0], level = +saved('sled.level', (v) => ['0', '1', '2'].includes(v), 1), course, world;
function useMap(def) {
  map = def; localStorage.setItem('sled.map', def.id); if (touch) for (const id of Object.keys(built)) if (id !== def.id) { built[id].world.dispose(); delete built[id]; }
  const fresh = !built[def.id]; if (fresh) { const c = buildCourse(def); built[def.id] = { course: c, world: buildWorld(scene, c, { trees: touch ? 0.6 : 1 }) }; }
  for (const id of Object.keys(built)) built[id].world.show(id === def.id); ({ course, world } = built[def.id]); return fresh;
}
useMap(map);
// 고를 수 있는 친구: 여섯 동물, 그리고 찾아낸 뒤에는 숨은 친구까지. 만들어 두고 경주마다 자리(cast)를 섞습니다. cast[0] 이 나입니다.
const friends = [...KIND_IDS, ...(localStorage.getItem('sled.found') === HIDDEN ? [HIDDEN] : [])], views = {}, makeView = (k) => { const v = views[k] = new Sledder(k, KINDS[k].sled, { shells: touch ? 5 : 9 }); scene.add(v.root); }; friends.forEach(makeView);
let kind = friends.includes(localStorage.getItem('sled.kind')) ? localStorage.getItem('sled.kind') : KIND_IDS[0], field = [], cast = [], cheat = false;
function gather(rnd) { field = roster(kind, rnd, level, cheat, friends); cast = field.map((f) => views[f.kind]); for (const v of Object.values(views)) v.root.visible = false; cast.forEach((v, i) => { v.root.visible = true; v.setShells(touch ? (i ? 3 : 5) : i ? 5 : 9); }); dots.forEach((b, i) => { b.style.background = KINDS[field[i].kind].color; }); }
const powder = new Powder(scene), trails = new Trails(scene, 6, course), flakes = snowfall(scene, touch ? 450 : 900), lines = speedLines(camera);
const marker = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.3, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: '#ffb020' })); scene.add(marker);

let mode = 'load', race = null, prev = [], acc = 0, count = 0, countAt = 0, last = 0, T = 0, shake = 0, endAt = 0, hintAt = 0, songAt = 0, tipAt = 0, seed = 1;
const setMode = (m) => { mode = m; body.dataset.mode = m; };
const input = { left: false, right: false, drag: 0, jump: false };

function size() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); const px = h * ratio; powder.mat.uniforms.h.value = px * 0.8; flakes.h.value = px * 0.8; }
addEventListener('resize', size); size();

// 진행 막대: 실제 언덕의 옆모습
const slopeAt = (s) => { const top = course.y[24], low = course.y[course.finish]; return 6 + 48 * clamp((top - course.baseY(s)) / (top - low), 0, 1); };
function dressMap() { let p = ''; for (let i = 0; i <= 80; i++) p += `${i ? 'L' : 'M'}${i * 5} ${slopeAt(24 + (course.finish - 24) * (i / 80)).toFixed(1)}`; $('slopeLine').setAttribute('d', p); $('slopeFill').setAttribute('d', `${p}L400 60L0 60Z`); trails.C = course; powder.dust = THEMES[map.theme].dust; const bar = THEMES[map.theme].bar; document.querySelector('meta[name=theme-color]').content = bar; body.style.setProperty('--sky', bar); }
dressMap();
const dots = Array.from({ length: 6 }, (_, i) => { const b = document.createElement('b'); if (!i) b.className = 'me'; $('dots').append(b); return b; });

const say = (text, small) => { const b = $('big'); b.textContent = text; b.className = small ? 'small' : ''; void b.offsetWidth; b.classList.add('show'); };
const hint = (text, sec = 3) => { $('hint').textContent = text; $('hint').classList.add('show'); hintAt = T + sec; };
const bestKey = () => `sled.best.${map.id}${level === 1 ? '' : `.${LEVELS[level].id}`}`, readBest = () => parseFloat(localStorage.getItem(bestKey())) || 0, wonKey = (id) => `sled.won.${id}.${LEVELS[level].id}`;
const showBest = () => { const b = readBest(); const w = KINDS[localStorage.getItem(`${bestKey()}.kind`)]; $('best').textContent = b ? `최고 기록 ${clock(b)}${w ? ` (${w.name})` : ''}` : '아직 기록이 없어요'; cards.forEach((c, i) => c.classList.toggle('won', localStorage.getItem(wonKey(COURSES[i].id)) === '1')); };

function home() { race = null; gather(); trails.reset(); showBest(); setMode('title'); hush(false); music('title'); ride(0, false); marker.visible = false; world.placeObstacles(null, 0, level, T); world.placeSnacks(null, T); }
function begin() {
  if (busy) return;
  wake(); play.click(); seed = (Math.random() * 1e9) | 0; gather(); hush(false); music(null, 0.4); race = new Race(course, field, seed, level); race.cheat = cheat; tipAt = T + 6;
  // 출발 자리를 섞되 나는 가운데에 둡니다.
  const spots = race.racers.map((r) => ({ s: r.s, d: r.d })); race.racers.forEach((r, i) => { Object.assign(r, spots[LANE[i]]); r.y = course.ground(r.s, r.d); r.ai.lane = r.d; });
  prev = race.racers.map((r) => ({ s: r.s, d: r.d, y: r.y })); trails.reset(); acc = 0; count = 3; countAt = T + 0.7; endAt = 0; shake = 0; cam.ready = false; setMode('race'); marker.visible = true;
  [...$('snacks').children].forEach((el, i) => { el.hidden = i >= race.racers[0].k.snackNeed; });
  hint(touch ? '좌우로 밀어 움직이고, 톡 치면 점프해요' : '← → 로 움직이고, 스페이스로 점프해요', 5); input.jump = false; $('start').blur(); $('again').blur();
}
function finish() {
  const me = race.racers[0]; let place = me.place;
  const done = [...race.racers].map((r) => ({ r, t: r.done ? r.time : race.t + (course.finish - r.s) / Math.max(12, r.v) })).sort((a, b) => a.t - b.t); place = done.findIndex((d) => d.r === me) + 1;
  // 치트키로 달린 경주는 최고 기록과 1등 표시에 넣지 않습니다.
  const best = readBest(), record = !race.cheat && (!best || me.time < best); if (record) { localStorage.setItem(bestKey(), String(me.time)); localStorage.setItem(`${bestKey()}.kind`, kind); } if (place === 1 && !race.cheat) localStorage.setItem(wonKey(map.id), '1'); music('title', 1.2);
  $('place').textContent = place === 1 ? '1등이에요!' : `${place}등으로 들어왔어요`; $('resultNote').textContent = `${map.name} · ${LEVELS[level].name}. ${race.cheat ? '치트키로 달려서 기록에는 남지 않아요.' : record ? '새 최고 기록이에요.' : `최고 기록은 ${clock(best)}이에요.`}`;
  $('table').replaceChildren(...done.map((d, i) => { const li = document.createElement('li'), l = field[d.r.id]; if (d.r === me) li.className = 'me'; const e = document.createElement('em'), u = new Image(), n = document.createElement('span'), t = document.createElement('span'); e.textContent = i + 1; u.src = faces[l.kind]; u.alt = KINDS[l.kind].label; n.textContent = d.r === me ? `${l.name} (나)` : l.name; t.textContent = clock(d.t); li.append(e, u, n, t); return li; }));
  setMode('result');
}
const pause = () => { if (mode === 'race' && race) { setMode('pause'); ride(0, false); hush(true); } }, resume = () => { if (mode === 'pause') { setMode('race'); hush(false); input.jump = false; } };

// 달릴 친구 고르기: 얼굴 사진은 3D 모델을 한 장씩 찍어 씁니다.
function shoot(list) {
  const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(26, 1, 0.1, 50), out = {}; s.add(new THREE.HemisphereLight('#ffffff', '#b9cfe6', 2.1)); const sun = new THREE.DirectionalLight('#fff3dc', 2.4); sun.position.set(-3, 5, 6); s.add(sun); renderer.setPixelRatio(1); renderer.setSize(176, 176, false);
  const zoom = { redpanda: [1.46, 3.35], reindeer: [1.56, 4.0], otter: [1.36, 3.2], seal: [1.55, 4.0], owl: [1.4, 3.8], croc: [1.3, 3.6], gnu: [1.72, 3.75, -0.62] };
  for (const k of list) { const v = views[k], [y, far, turn = -0.05] = zoom[k], shown = v.root.visible; v.root.visible = true; s.background = new THREE.Color(KINDS[k].sled.main).lerp(new THREE.Color('#ffffff'), 0.66); c.position.set(-0.55, y + 0.3, far); c.lookAt(0, y, 0); v.update(0.016, 0.6, null, 0); v.root.position.set(0, 0, 0); v.root.rotation.y = turn; s.add(v.root); renderer.render(s, c); scene.add(v.root); v.root.visible = shown; out[k] = renderer.domElement.toDataURL('image/webp', 0.9); }
  size(); return out;
}
const faces = shoot(friends); const addPick = (k) => { const b = document.createElement('button'), i = new Image(); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', `${KINDS[k].name}, ${KINDS[k].label}`); i.src = faces[k]; i.alt = ''; b.append(i); b.onclick = (e) => { choose(k); if (e.detail) b.blur(); }; $('faces').append(b); $('faces').style.setProperty('--cols', $('faces').childElementCount); return b; }, picks = friends.map(addPick);
function choose(k, quiet) {
  if (!quiet && mode !== 'title') return;
  const changed = k !== kind; kind = k; localStorage.setItem('sled.kind', k); const o = KINDS[k], bars = cheat ? CHEAT.bars : o.bars; picks.forEach((b, i) => b.setAttribute('aria-checked', String(friends[i] === k))); $('whoName').textContent = o.name; $('whoKind').textContent = o.label; $('whoTrait').textContent = o.trait;
  $('bars').replaceChildren(...[['jump', '점프'], ['steer', '방향'], ['trick', '묘기'], ['tough', '버티기']].map(([key, label]) => { const d = document.createElement('div'), t = document.createElement('dt'), v = document.createElement('dd'); t.textContent = label; v.setAttribute('aria-label', `5칸 중 ${bars[key]}칸`); for (let i = 0; i < 5; i++) { const p = document.createElement('i'); p.style.setProperty('--n', i); if (i < bars[key]) p.className = 'on'; v.append(p); } d.append(t, v); return d; }));
  if (quiet) return; wake(); play.pick(friends.indexOf(k)); if (changed) { gather(); cast[0].squash(-3.4); }
}
choose(kind, true);

// 치트키 상자: 다 치면 바로 켜집니다. 한글은 글자를 만드는 중에 상자를 비우면 꼬이므로, 입력을 끝낸 다음 비웁니다.
const ask = () => { $('cheatText').placeholder = cheat ? '치트키 켜짐' : '치트키 입력'; }; let cheatAt = -9e9; // 켠 직후의 엔터는 치트키를 치던 손이므로 출발로 받지 않습니다.
function setCheat(on) {
  if (cheat === on) return; cheat = on; $('cheat').classList.toggle('on', on); $('bars').classList.toggle('full', on); $('cheatOn').textContent = on ? '치트키 켜짐' : ''; ask(); choose(kind, true); gather(); cast[0].squash(-3.4); wake();
  if (on) { cheatAt = performance.now(); play.rush(); say('능력 최대!', true); } else play.click();
}
// 숨은 친구: 처음 부르면 일곱 번째 얼굴이 생기고, 다음부터는 새로 열어도 남아 있습니다. 다시 부르면 그 친구를 고릅니다.
function findFriend() {
  const first = !friends.includes(HIDDEN); cheatAt = performance.now(); wake();
  if (first) { localStorage.setItem('sled.found', HIDDEN); makeView(HIDDEN); friends.push(HIDDEN); Object.assign(faces, shoot([HIDDEN])); const b = addPick(HIDDEN); b.classList.add('new'); picks.push(b); }
  choose(HIDDEN, true); gather(); cast[0].squash(-4); titleScene(0.016); play.rush(); say(first ? '숨은 친구 발견!' : '그누 등장!', true); const at = cast[0].root.position; for (let i = 0; i < 2; i++) powder.burst({ x: at.x, y: at.y + 0.6 + i, z: at.z }, 34, 5, { colors: [GOLD, RED, TEAL, [1, 1, 1]], life: 1.2, gravity: 4, size: 0.16 });
}
const tryCheat = () => { const what = mode === 'title' && !busy && cheatOf($('cheatText').value); if (!what) return false; $('cheatText').blur(); setTimeout(() => { $('cheatText').value = ''; scrollTo(0, 0); }, 0); if (what === 'max') setCheat(true); else findFriend(); return true; };
$('cheatText').oninput = () => { $('cheat').classList.remove('no'); tryCheat(); };
$('cheat').onsubmit = (e) => { e.preventDefault(); if (tryCheat() || !$('cheatText').value.trim()) return; const f = $('cheat'); f.classList.remove('no'); void f.offsetWidth; f.classList.add('no'); $('cheatText').value = ''; $('cheatText').placeholder = '없는 치트키'; play.crash?.(); };
$('cheatText').onblur = () => { $('cheat').classList.remove('no'); ask(); };
$('cheatOff').onclick = (e) => { if (e.detail) $('cheatOff').blur(); setCheat(false); };

// 맵과 난이도 고르기
let busy = false; const pickMap = (def) => { const o = def; $('mapNote').textContent = `${o.note}. ${o.good.map((k) => KINDS[k].name).join('·')}에게 유리해요.`; cards.forEach((b, i) => b.setAttribute('aria-checked', String(COURSES[i] === def))); picks.forEach((b, i) => b.classList.toggle('good', o.good.includes(friends[i]))); };
const cards = COURSES.map((def) => { const b = document.createElement('button'), i = new Image(), n = document.createElement('span'); b.type = 'button'; b.setAttribute('role', 'radio'); i.src = `${import.meta.env.BASE_URL}maps/${def.id}.webp`; i.alt = ''; n.textContent = def.name; b.append(i, n); b.onclick = (e) => { if (e.detail) b.blur(); goMap(def); }; $('maps').append(b); return b; });
async function goMap(def) {
  if (busy || mode !== 'title' || def === map) return; busy = true; wake(); play.pick(COURSES.indexOf(def)); pickMap(def);
  if (!built[def.id]) { body.dataset.busy = '1'; await new Promise((r) => setTimeout(r, 260)); }
  const fresh = useMap(def); dressMap(); home(); titleScene(0.016); world.follow(camera.position, camera.position); if (fresh) renderer.compile(scene, camera); delete body.dataset.busy; busy = false;
}
const steps = LEVELS.map((l, i) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.textContent = l.name; b.title = l.note; b.onclick = (e) => { if (e.detail) b.blur(); wake(); play.pick(i); setLevel(i); gather(); }; $('levels').append(b); return b; });
function setLevel(i) { level = i; localStorage.setItem('sled.level', i); steps.forEach((b, k) => b.setAttribute('aria-checked', String(k === i))); showBest(); }
pickMap(map); setLevel(level);

// 도움말: 처음 열 때 그림을 찍습니다.
let helpFrom = null;
function openHelp() {
  if (mode === 'help' || mode === 'load' || busy) return; if (mode === 'race') pause(); helpFrom = mode; play.click();
  if (!$('helpList').childElementCount) { const pics = shootHelp(renderer, world.mats); size(); renderer.render(scene, camera); $('helpList').append(...HELP.map(([title, list]) => { const s = document.createElement('section'), h = document.createElement('h3'), u = document.createElement('ul'); h.textContent = title; u.append(...list.map(([id, name, text]) => { const li = document.createElement('li'), i = new Image(), d = document.createElement('p'), b = document.createElement('b'); i.src = pics[id]; i.alt = ''; b.textContent = name; d.append(b, text); li.append(i, d); return li; })); s.append(h, u); return s; })); }
  setMode('help'); $('helpBody').scrollTop = 0; $('helpClose').focus({ preventScroll: true });
}
const closeHelp = () => { if (mode === 'help') { play.click(); $('helpClose').blur(); setMode(helpFrom); } };
$('helpBtn').onclick = (e) => { if (e.detail) $('helpBtn').blur(); openHelp(); }; $('helpClose').onclick = closeHelp; $('pauseHelp').onclick = openHelp;

// 처음 만나는 길은 가까워질 때 한 번씩 알려 줍니다.
const hop = touch ? '톡' : '스페이스', seen = new Set((localStorage.getItem('sled.tips') ?? '').split(',').filter(Boolean)), TIPS = {
  snack: () => `붕어빵 ${race.racers[0].k.snackNeed}개를 모으면 질주해요`, pad: () => '노란 발판을 밟으면 빨라져요', ramp: () => '떠오르면 점프를 한 번 더! 묘기에 성공하면 빨라져요', flip: () => `그누는 떠올라서 ${hop} 두 번! 묘기를 두 번 하면 훨씬 빨라져요`, ice: () => (kind === 'otter' ? '모카는 빙판에서 더 빨라져요' : '빙판은 빠르지만 방향이 늦게 바뀌어요'), powder: () => (kind === 'seal' ? '방울은 깊은 눈에서도 느려지지 않아요' : '깊은 눈에서는 느려져요. 옆으로 비켜요'),
  wind: () => '바람에 밀려요. 반대쪽으로 버텨요', hole: () => '얼음 구멍은 점프로 넘거나 비켜요', mole: () => '눈두더지가 들어갔을 때 지나가요', stack: () => (race.cheat ? '치트키가 켜져서 통나무 더미도 뛰어넘어요' : kind === 'reindeer' ? '솔이는 통나무 더미도 뛰어넘어요' : '통나무 더미는 높아요. 옆으로 비켜요'), crystal: () => '얼음 기둥은 옆으로 비켜요',
};
function tips(me) {
  if (T < tipAt || hintAt) return; const near = (a, far = 44) => a - me.s > 14 && a - me.s < far; let id = null; const ask = (k, yes) => { if (!id && !seen.has(k) && yes()) id = k; };
  if (kind === HIDDEN) ask('flip', () => course.ramps.some((r) => near(r.s))); ask('wind', () => course.wind.some(([a]) => near(a, 36))); for (const k of ['stack', 'hole', 'mole', 'crystal']) ask(k, () => race.obstacles.some((o) => o.type === k && near(o.s))); ask('powder', () => course.powder.some(([a]) => near(a))); ask('ice', () => course.ice.some(([a]) => near(a))); ask('ramp', () => course.ramps.some((r) => near(r.s))); ask('snack', () => course.snacks.some((a) => a.h < 1.4 && near(a.s))); ask('pad', () => course.pads.some((p) => near(p.s)));
  if (id) { seen.add(id); localStorage.setItem('sled.tips', [...seen].join(',')); hint(TIPS[id](), 3.4); tipAt = T + 5; }
}

$('start').onclick = begin; $('again').onclick = begin; $('home').onclick = () => { play.click(); home(); }; $('quit').onclick = () => { play.click(); home(); }; $('resume').onclick = resume; $('pauseBtn').onclick = pause;
const muteIcon = () => { $('mute').innerHTML = `<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5v-13L7.500 9.500z"/>${isMuted() ? '<path d="M16 9.500l5 5M21 9.500l-5 5"/>' : '<path d="M15.500 9a4 4 0 0 1 0 6M18.300 6.500a8 8 0 0 1 0 11"/>'}</svg>`; $('mute').setAttribute('aria-label', isMuted() ? '소리 켜기' : '소리 끄기'); };
$('mute').onclick = () => { wake(); setMuted(!isMuted()); muteIcon(); $('mute').blur(); }; muteIcon();
const tuneIcon = () => { $('tune').innerHTML = `<svg viewBox="0 0 24 24"><path d="M9 17.500V5.500l10-2v12"/><circle cx="6.500" cy="17.500" r="2.500"/><circle cx="16.500" cy="15.500" r="2.500"/>${isTuneOff() ? '<path d="M3 3l18 18"/>' : ''}</svg>`; $('tune').setAttribute('aria-label', isTuneOff() ? '음악 켜기' : '음악 끄기'); };
$('tune').onclick = () => { wake(); setTuneOff(!isTuneOff()); tuneIcon(); $('tune').blur(); }; tuneIcon(); addEventListener('pointerdown', wake, { once: true }); addEventListener('keydown', wake, { once: true });

addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) { if (e.code === 'Escape') e.target.blur(); return; } // 치트키를 치는 동안에는 게임 단추로 쓰지 않습니다.
  const k = e.code; if (mode === 'title' && (k === 'ArrowLeft' || k === 'ArrowRight')) { choose(friends[(friends.indexOf(kind) + (k === 'ArrowLeft' ? friends.length - 1 : 1)) % friends.length]); e.preventDefault(); return; }
  if (k === 'ArrowLeft' || k === 'KeyA') input.left = true; else if (k === 'ArrowRight' || k === 'KeyD') input.right = true;
  else if (k === 'Space' || k === 'ArrowUp' || k === 'KeyW') { if (mode === 'race') { if (!e.repeat) input.jump = true; e.preventDefault(); } }
  else if (k === 'Escape' && mode === 'help') closeHelp(); else if (k === 'Escape' || k === 'KeyP') mode === 'race' ? pause() : resume(); else if (k === 'Enter' && performance.now() - cheatAt > 1500 && !(document.activeElement instanceof HTMLButtonElement)) { if (mode === 'title' || mode === 'result') begin(); else if (mode === 'pause') resume(); }
  if (k.startsWith('Arrow')) e.preventDefault();
});
addEventListener('keyup', (e) => { if (e.code === 'ArrowLeft' || e.code === 'KeyA') input.left = false; if (e.code === 'ArrowRight' || e.code === 'KeyD') input.right = false; });
addEventListener('blur', () => { input.left = input.right = false; pause(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); sleep(document.hidden); });
let main = null; const view = $('view');
view.addEventListener('pointerdown', (e) => { wake(); if (mode !== 'race') return; if (e.pointerType === 'mouse' && e.button) return; if (main) { input.jump = true; return; } main = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), far: 0, up: false }; view.setPointerCapture(e.pointerId); });
view.addEventListener('pointermove', (e) => { if (!main || e.pointerId !== main.id) return; const dx = e.clientX - main.x, dy = e.clientY - main.y; main.far = Math.max(main.far, Math.hypot(dx, dy)); input.drag = clamp(dx / 58, -1, 1); if (Math.abs(dx) > 78) main.x = e.clientX - Math.sign(dx) * 78; if (!main.up && dy < -46 && Math.abs(dy) > Math.abs(dx)) { main.up = true; input.jump = true; } if (dy > 0) main.y = e.clientY; });
const lift = (e) => { if (!main || e.pointerId !== main.id) return; if (main.far < 14 && performance.now() - main.t < 260 && e.type === 'pointerup') input.jump = true; main = null; input.drag = 0; }; view.addEventListener('pointerup', lift); view.addEventListener('pointercancel', lift);

const P = {}, Q = {}, cam = { ready: false, pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 62 }, want = new THREE.Vector3(), aim = new THREE.Vector3();
const RED = [1, 0.35, 0.2], GOLD = [1, 0.72, 0.15], TEAL = [0.07, 0.62, 0.58], BLUE = [0.45, 0.78, 0.95];

function events() {
  for (const e of race.drain()) {
    const r = race.racers[e.id], me = e.id === 0, v = cast[e.id]; course.pos(r.s, r.d, r.y, P); const a = course.yawAt(r.s), vx = Math.sin(a) * r.v * 0.55, vz = -Math.cos(a) * r.v * 0.55, close = Math.abs(r.s - race.racers[0].s) < 40; if (!close) continue;
    if (e.type === 'land' || e.type === 'trickland') { powder.burst(P, me ? 26 : 10, 3.4, { vx, vz }); v.squash(e.type === 'land' ? 3.2 : 4); if (me) { shake = Math.max(shake, 0.12); e.type === 'land' ? play.land() : (play.trickland(), e.flip > 1 && play.rush(), say(e.flip > 1 ? '두 번 성공!' : '묘기 성공!', true), powder.burst(P, e.flip > 1 ? 44 : 22, e.flip > 1 ? 8 : 6, { vx, vz, colors: [GOLD, RED, TEAL], size: 0.2 })); } }
    if (e.type === 'takeoff' && me) play.jump(); if (e.type === 'takeoff') v.squash(-2.2); if (e.type === 'trick' && me) play.trick();
    if (e.type === 'crash') { powder.burst(P, me ? 44 : 20, 5.5, { vx: vx * 0.4, vz: vz * 0.4, size: 0.42 }); if (me) { play.crash(); shake = 0.5; if (e.what === 'trickfail') say('착지 실패', true); } }
    if (e.type === 'smash') { powder.burst(P, 36, 7, { vx, vz, size: 0.4 }); if (me) { play.smash(); shake = 0.22; } }
    if (e.type === 'splash') { powder.burst(P, 46, 6.5, { vx: vx * 0.5, vz: vz * 0.5, color: BLUE }); if (me) { play.splash(); shake = 0.3; hint(e.oid === undefined ? '개울은 도약대나 점프로 넘어요' : '얼음 구멍은 점프로 넘거나 비켜요', 2.5); } }
    if (e.type === 'snack' && me) { if (r.rush <= 0 || r.snacks) play.snack(r.snacks); powder.burst(P, 9, 3, { vx: vx * 1.6, vz: vz * 1.6, color: GOLD, size: 0.16, gravity: 2 }); }
    if (e.type === 'rush') { if (me) { play.rush(); say('질주!', true); } powder.burst(P, 24, 5, { vx, vz, colors: [GOLD, RED] }); }
    if (e.type === 'pad') { if (me) play.pad(); powder.burst(P, 12, 4, { vx, vz, color: GOLD, size: 0.2 }); } if (e.type === 'bump' && (me || e.other === 0)) play.bump();
    if (e.type === 'finish' && me) { music(null, 0.5); play.finish(e.place); say(e.place === 1 ? '1등!' : '도착!'); endAt = T + 2.4; for (let i = 0; i < 3; i++) powder.burst({ x: P.x, y: P.y + 1 + i, z: P.z }, 60, 9, { vx, vz, colors: [GOLD, RED, TEAL, [1, 1, 1]], life: 1.6, gravity: 5, size: 0.24 }); }
  }
}

function hud() {
  const me = race.racers[0], k = $('rank'); if (k.textContent !== String(me.place)) { k.textContent = me.place; const w = k.parentElement; w.classList.remove('pop'); void w.offsetWidth; w.classList.add('pop'); }
  $('time').textContent = clock(me.time); const full = me.rush > 0 ? Math.ceil((me.rush / me.k.rushTime) * me.k.snackNeed) : me.snacks; [...$('snacks').children].forEach((el, i) => el.classList.toggle('on', i < full));
  race.racers.forEach((r, i) => { const u = clamp((r.s - 24) / (course.finish - 24), 0, 1); dots[i].style.left = `${u * 100}%`; dots[i].style.top = `${(slopeAt(24 + (course.finish - 24) * u) / 60) * 100}%`; });
}

function placeViews(alpha, dt) {
  race.racers.forEach((r, i) => {
    const o = prev[i], s = lerp(o.s, r.s, alpha), d = lerp(o.d, r.d, alpha), y = lerp(o.y, r.y, alpha), v = cast[i]; course.pos(s, d, y, P); v.root.position.set(P.x, P.y, P.z);
    const head = Math.atan2(r.vd, Math.max(7, r.v)) * 0.85; v.root.rotation.y = Math.PI - course.yawAt(s) - head;
    v.update(dt, T + i * 1.7, race.t > 0 ? r : null, r.air ? Math.atan2(-r.vy, Math.max(6, r.v)) * 0.75 : Math.atan(-r.slope || -course.slopeAt(s, d)));
    // 카메라 바로 앞을 막는 선수는 잠깐 감춥니다.
    v.root.visible = !i || mode === 'result' || race.racers[0].done || v.root.position.distanceTo(camera.position) > 4.3;
    const near = Math.abs(r.s - race.racers[0].s) < 45; if (mode !== 'race' || !near) return; trails.push(i, r);
    // 달릴 때 날 옆으로 튀는 눈가루
    if (!r.air && r.v > 6) { const a = course.yawAt(s), rx = Math.cos(a), rz = Math.sin(a), fx = rx === 0 ? 0 : Math.sin(a), fz = -Math.cos(a), hard = Math.abs(r.vd) * 0.12 + (r.surface === 'powder' ? 1.6 : 0) + (r.surface === 'ice' ? -0.4 : 0.35), n = (i ? 0.35 : 1) * hard * (r.v / 20) * dt * 60; for (let q = n; q > 0; q--) if (q >= 1 || Math.random() < q) { const e = Math.abs(r.vd) > 2 ? -Math.sign(r.vd) : Math.random() < 0.5 ? -1 : 1, w = 1.2 + Math.random() * 2.4 + Math.abs(r.vd) * 0.25; powder.add(P.x + rx * e * 0.45 - fx * 0.5, P.y + 0.08, P.z + rz * e * 0.45 - fz * 0.5, rx * e * w + fx * r.v * 0.45, 1 + Math.random() * 2.2, rz * e * w + fz * r.v * 0.45, { size: 0.12 + Math.random() * 0.3, life: 0.3 + Math.random() * 0.45 }); } }
    if (r.rush > 0 && Math.random() < 0.7) powder.add(P.x + (Math.random() - 0.5), P.y + 0.3 + Math.random(), P.z + (Math.random() - 0.5), 0, 0.6, 0, { size: 0.18, life: 0.5, gravity: 0, color: Math.random() < 0.5 ? GOLD : RED });
  });
  const h = cast[0].root.position; marker.position.set(h.x, h.y + (TALL[kind] ?? 2.35) + Math.sin(T * 5) * 0.07, h.z); marker.rotation.y = T * 2; marker.visible = mode !== 'result';
}

function chase(alpha, dt) {
  const r = race.racers[0], o = prev[0], s = lerp(o.s, r.s, alpha), d = lerp(o.d, r.d, alpha), y = lerp(o.y, r.y, alpha), tall = camera.aspect < 0.8, back = (tall ? 8.6 : 6.6) + (r.rush > 0 || r.boost > 0 ? 0.7 : 0);
  if (mode === 'result' || r.done) { // 결승선을 지나면 앞으로 돌아가 얼굴을 봅니다.
    const u = clamp((T - (endAt - 2.4)) / 2.2, 0, 1), e = u * u * (3 - 2 * u), a = course.yawAt(s) + Math.PI * 0.86 * e, side = innerWidth > 700 ? 1.5 * e : 0; course.pos(s, d, y, P); const R = lerp(back, 5.2, e); want.set(P.x - Math.sin(a) * R, P.y + lerp(2.9, 1.7, e), P.z + Math.cos(a) * R); aim.set(P.x - Math.cos(a) * -side, P.y + lerp(1.4, camera.aspect < 0.8 ? 0.2 : 0.95, e), P.z + Math.sin(a) * side);
  } else { course.pos(s - back, d * 0.86, null, P); const g = course.baseY(s), gb = course.baseY(s - back); want.set(P.x, Math.max(gb + 1.6, lerp(gb, g, 0.45) + (y - g) * 0.55 + (tall ? 3.7 : 3.0) + 0.35), P.z); course.pos(s + 9, d * 0.7, course.baseY(s + 9) * 0.6 + g * 0.4 + (y - g) * 0.4 + 0.75, Q); aim.set(Q.x, Q.y, Q.z); }
  if (!cam.ready) { cam.pos.copy(want); cam.look.copy(aim); cam.ready = true; }
  const k = 1 - Math.exp(-dt * 16), ky = 1 - Math.exp(-dt * 9); cam.pos.x += (want.x - cam.pos.x) * k; cam.pos.z += (want.z - cam.pos.z) * k; cam.pos.y += (want.y - cam.pos.y) * ky; cam.look.lerp(aim, 1 - Math.exp(-dt * 13));
  // 뒤처짐을 되돌려 빠를 때도 썰매와의 거리를 지킵니다.
  camera.position.copy(cam.pos); shake = Math.max(0, shake - dt * 1.3); if (!calm && shake > 0) { camera.position.x += Math.sin(T * 71) * shake * 0.3; camera.position.y += Math.sin(T * 93) * shake * 0.3; } camera.lookAt(cam.look); if (!calm && !r.done) camera.rotateZ(clamp(-r.vd * 0.0042, -0.05, 0.05));
  const fast = r.done ? 0 : clamp((r.v - 19) / 14, 0, 1.2), f = (tall ? 74 : 60) + (calm ? 0 : fast * 15); cam.fov += (f - cam.fov) * Math.min(1, dt * 4); if (Math.abs(camera.fov - cam.fov) > 0.02) { camera.fov = cam.fov; camera.updateProjectionMatrix(); } lines(dt, calm ? 0 : r.boost > 0 || r.rush > 0 ? 1 : 0);
}

// 첫 화면: 언덕 위에 썰매를 세워 두고 아래 풍경을 함께 보여 줍니다. [s, d, 몸을 돌린 각도]
const lineup = [[53, 1.9, 2.72], [65, -3.7, 2.3], [71, -0.6, 3.5], [66, 5.7, 3.7], [78, 2.2, 2.6], [76, -5.4, 3.3]];
function titleScene(dt) {
  const tall = camera.aspect < 0.8;
  cast.forEach((v, i) => { const [s, d0, a] = lineup[i], d = tall && !i ? 0.1 : d0; course.pos(s, d, null, P); v.root.position.set(P.x, P.y, P.z); v.root.rotation.y = -course.yawAt(s) + Math.PI + a; v.update(dt, T + i * 1.7, null, Math.atan(-course.slopeAt(s, d)) * Math.cos(a)); });
  // 세로 화면에서는 위아래 단추 사이의 빈 자리에 친구가 들어오게 맞춥니다.
  let dist = 5.7, look = innerHeight < 480 ? 0.72 : 0.98;
  if (tall) { const h = innerHeight, top = $('levels').getBoundingClientRect().bottom, low = $('picker').getBoundingClientRect().top - 30, room = clamp((low - top) / h, 0.16, 0.6), big = (TALL[kind] ?? 2.35) / 2.35, view = clamp((2.5 * big) / room, 6.6, 10.5 * big); dist = view / (2 * Math.tan(28 * Math.PI / 180)); look = 0.95 * big + ((top + low) / 2 / h - 0.5) * view; }
  const sway = Math.sin(T * 0.25) * 0.3; course.pos(53 - dist, (tall ? 0.1 : 0.2) + sway, course.baseY(53), P); camera.position.set(P.x, P.y + (tall ? 2.0 : 1.75), P.z); course.pos(53, tall ? 0.1 : 0.1, course.baseY(53), Q); camera.lookAt(Q.x, Q.y + look, Q.z); const f = tall ? 56 : 46; if (camera.fov !== f) { camera.fov = cam.fov = f; camera.updateProjectionMatrix(); } lines(dt, 0);
}

let slow = 0, frames = 0;
function frame(ms) {
  const now = ms / 1000, raw = now - last; last = now; const dt = Math.min(0.05, Math.max(0.0001, raw)); if (mode !== 'pause') T += dt;
  if (mode === 'pause' || (mode === 'help' && helpFrom !== 'title')) { renderer.render(scene, camera); return; }
  if (race) {
    if (count >= 0 && T > countAt) { if (count > 0) { say(String(count)); play.count(); } else { say('출발!'); play.go(); const song = music('race'); if (song) { $('song').textContent = `♪ ${song}`; $('song').classList.add('show'); songAt = T + 4.5; } } count--; countAt = T + 0.85; }
    const go = count < 0; if (go) { acc += dt; let n = 0; while (acc >= DT && n++ < 5) { race.racers.forEach((r, i) => { const o = prev[i]; o.s = r.s; o.d = r.d; o.y = r.y; }); race.step({ x: clamp((input.right ? 1 : 0) - (input.left ? 1 : 0) + input.drag, -1, 1), jump: input.jump }); input.jump = false; acc -= DT; } if (n >= 5) acc = 0; events(); }
    placeViews(go ? acc / DT : 1, dt); chase(go ? acc / DT : 1, dt); hud(); const me = race.racers[0]; ride(mode === 'race' ? me.v : 0, !me.air, me.surface, Math.abs(course.windAt(me.s, race.t)) / 4); world.placeObstacles(race, dt, level, T); world.placeSnacks(race, T); if (go && mode === 'race') tips(me);
    if (endAt && T > endAt && mode === 'race') finish();
  } else { titleScene(dt); world.placeObstacles(null, dt, level, T); world.placeSnacks(null, T); marker.visible = false; }
  if (hintAt && T > hintAt) { $('hint').classList.remove('show'); hintAt = 0; }
  if (songAt && T > songAt) { $('song').classList.remove('show'); songAt = 0; }
  powder.update(dt); world.tick(T); world.follow(race ? cast[0].root.position : camera.position, camera.position); flakes.t.value = T; flakes.eye.value.copy(camera.position);
  renderer.render(scene, camera);
  // 버거운 기기에서는 해상도를 낮춥니다.
  frames++; slow = lerp(slow, raw > 0.024 && raw < 0.2 ? 1 : 0, 0.02); if (frames > 240 && slow > 0.6 && ratio > 0.8) { ratio = Math.max(0.75, ratio - 0.25); size(); frames = 120; slow = 0; }
}
home(); wake(); titleScene(0.016); world.follow(camera.position, camera.position); renderer.compile(scene, camera); renderer.render(scene, camera); renderer.setAnimationLoop(frame);
if (import.meta.env.DEV) window.game = { get race() { return race; }, get mode() { return mode; }, get course() { return course; }, get world() { return world; }, get map() { return map; }, get level() { return level; }, goMap: (i) => goMap(COURSES[i]), setLevel, openHelp, built, scene, renderer, camera, begin, input, step(n) { for (let i = 0; i < n; i++) frame((last + 1 / 60) * 1000); }, cam, views, get cast() { return cast; }, choose, sound: soundState };
