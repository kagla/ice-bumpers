import * as THREE from 'three';
import { ROUNDS, Arena } from './arena.js';
import { Match, DT, RULE, POINTS, makeRng } from './sim.js';
import { buildWorld, toys } from './world.js';
import { Sledder } from './racer.js';
import { THEMES } from './themes.js';
import { HELP, shootHelp } from './help.js';
import { KINDS, KIND_IDS, HIDDEN, LEVELS, CHEAT, BARS, cheatOf, roster } from './kinds.js';
import { Powder, Trails, snowfall } from './fx.js';
import { wake, play, ride, isMuted, setMuted, music, hush, isTuneOff, setTuneOff, sleep, soundState } from './sound.js';

const $ = (id) => document.getElementById(id), body = document.body, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const touch = matchMedia('(hover: none) and (pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TALL = { reindeer: 2.75, seal: 2.75, owl: 2.55, gnu: 2.95 }, BIG = 1.34; // 머리 위 화살표 높이, 경기에서 캐릭터를 키우는 배수

await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
try { await Promise.race([document.fonts.load('40px "Bagel Fat One"', '시작 얼음판을 만드는 중 쿵쾅'), new Promise((r) => setTimeout(r, 2500))]); } catch { /* 글꼴이 없으면 기본 글꼴 */ }

const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
let ratio = Math.min(devicePixelRatio || 1, touch ? 1.5 : 2);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(46, 1, 0.1, 1400); scene.add(camera);
const world = buildWorld(scene, { trees: touch ? 0.55 : 1 }), saved = (k, ok, or) => { const v = localStorage.getItem(k); return ok(v) ? v : or; };
let level = +saved('ice.level', (v) => ['0', '1', '2'].includes(v), 1);

// 고를 수 있는 친구: 여섯 동물, 그리고 찾아낸 뒤에는 숨은 친구까지. cast[0] 이 나입니다.
const friends = [...KIND_IDS, ...(localStorage.getItem('ice.found') === HIDDEN ? [HIDDEN] : [])], views = {}, K = toys();
function makeView(k) { const v = views[k] = new Sledder(k, KINDS[k].sled, { shells: touch ? 5 : 9 }); v.mitt = new THREE.Mesh(K.glove, K.gloveMat); v.mitt.castShadow = true; v.mitt.position.set(0, 0.62, 1.32); v.mitt.visible = false; v.root.add(v.mitt); v.size = 1; scene.add(v.root); }
friends.forEach(makeView);
let kind = friends.includes(localStorage.getItem('ice.kind')) ? localStorage.getItem('ice.kind') : KIND_IDS[0], field = [], cast = [], cheat = false;
// 발밑의 색 고리: 멀리서도 누가 누구인지 보입니다. 나는 굵은 주황 고리입니다.
const rings = Array.from({ length: 6 }, (_, i) => { const m = new THREE.Mesh(new THREE.RingGeometry(i ? 1.06 : 1.02, i ? 1.17 : 1.24, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: i ? 0.55 : 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.renderOrder = 2; m.visible = false; scene.add(m); return m; });
function gather(rnd) { field = roster(kind, rnd, level, cheat, friends); cast = field.map((f) => views[f.kind]); for (const v of Object.values(views)) v.root.visible = false; cast.forEach((v, i) => { v.root.visible = true; v.size = 1; v.root.scale.setScalar(1); v.mitt.visible = false; v.setShells(touch ? (i ? 3 : 5) : i ? 5 : 9); }); rings.forEach((m, i) => { m.material.color.set(i ? KINDS[field[i].kind].color : '#ff8a1f'); }); }
const powder = new Powder(scene), trails = new Trails(scene, 6), flakes = snowfall(scene, touch ? 260 : 560);
const marker = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.42, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: '#ffb020' })); scene.add(marker);

let mode = 'load', match = null, bout = null, prev = [], acc = 0, count = 0, countAt = 0, last = 0, T = 0, shake = 0, endAt = 0, hintAt = 0, songAt = 0, tipAt = 0, meOutAt = 0, settled = null, stop = 0;
const setMode = (m) => { mode = m; body.dataset.mode = m; };
const input = { keys: new Set(), x: 0, z: 0, dash: false };
const rest = new Arena(ROUNDS[0], makeRng(3)); // 첫 화면의 얼음판

function size() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); const px = h * ratio; powder.mat.uniforms.h.value = px * 0.8; flakes.h.value = px * 0.8; cam.ready = false; }
const cam = { ready: false, pos: new THREE.Vector3(), look: new THREE.Vector3(), reach: 14 }; addEventListener('resize', size); size();
const dressSky = (name) => { const bar = THEMES[name].bar; document.querySelector('meta[name=theme-color]').content = bar; body.style.setProperty('--sky', bar); };

const say = (text, small) => { const b = $('big'); b.textContent = text; b.className = small ? 'small' : ''; void b.offsetWidth; b.classList.add('show'); };
const hint = (text, sec = 3) => { $('hint').textContent = text; $('hint').classList.add('show'); hintAt = T + sec; };
const bestKey = () => `ice.best${level === 1 ? '' : `.${LEVELS[level].id}`}`, readBest = () => parseInt(localStorage.getItem(bestKey())) || 0;
const showBest = () => { const b = readBest(), w = KINDS[localStorage.getItem(`${bestKey()}.kind`)]; $('best').textContent = b ? `최고 점수 ${b}점${w ? ` (${w.name})` : ''}` : '아직 기록이 없어요'; };

function home() { match = bout = null; gather(); trails.reset(); showBest(); world.setRound(rest, ROUNDS[0]); dressSky('morning'); setMode('title'); hush(false); music('title'); ride(0, false); marker.visible = false; rings.forEach((m) => { m.visible = false; }); $('song').classList.remove('show'); }
function begin() { wake(); play.click(); gather(); hush(false); match = new Match(field, { seed: (Math.random() * 1e9) | 0, aim: LEVELS[level].aim }); match.cheat = cheat; faceRow(); startRound(match.bout); }
function startRound(b) {
  bout = b; world.setRound(b.arena, b.def); dressSky(b.def.theme); prev = b.racers.map((r) => ({ x: r.x, y: r.y, z: r.z, size: 1 })); trails.reset(); acc = 0; count = 3; countAt = T + 1.5; endAt = 0; meOutAt = 0; settled = null; shake = 0; stop = 0; cam.ready = false; input.dash = false; tipAt = T + 7; music(null, 0.4);
  cast.forEach((v) => { v.root.visible = true; v.size = 1; }); $('round').textContent = `${match.round + 1}/${ROUNDS.length}판`; setMode('race'); $('start').blur(); $('again').blur(); $('next').blur(); say(b.def.name, true); hint(match.round ? b.def.note : touch ? '밀어서 움직이고, 돌진 단추로 들이받아요' : '방향키로 움직이고, 스페이스로 돌진해요', 5);
}
// 위쪽 얼굴 줄: 점수와 남은 친구
let chips = [];
function faceRow() { chips = field.map((f, i) => { const d = document.createElement('div'), u = new Image(), b = document.createElement('b'); u.src = faces[f.kind]; u.alt = f.name; b.textContent = '0'; if (!i) d.className = 'me'; d.append(u, b); return d; }); $('who').replaceChildren(...chips); }

// 한 판이 끝나면 점수를 보여 주고, 세 판이 끝나면 순위를 보여 줍니다.
function finish() {
  const got = settled = match.settle(), me = got[0], table = match.table(), final = match.last, place = table.findIndex((d) => d.id === 0) + 1, mine = match.score[0]; ride(0, false);
  $('table').replaceChildren(...table.map((d, i) => { const li = document.createElement('li'), l = field[d.id], g = got[d.id]; if (!d.id) li.className = 'me'; const e = document.createElement('em'), u = new Image(), n = document.createElement('span'), s = document.createElement('small'), t = document.createElement('span'); e.textContent = i + 1; u.src = faces[l.kind]; u.alt = KINDS[l.kind].label; n.textContent = d.id ? l.name : `${l.name} (나)`; s.textContent = final ? `이긴 판 ${d.wins} · 밀어내기 ${d.kos}` : `이번 판 +${g.points}`; t.textContent = `${d.score}점`; li.append(e, u, n, s, t); return li; }));
  if (final) {
    const best = readBest(), record = !match.cheat && mine > best; if (record) { localStorage.setItem(bestKey(), String(mine)); localStorage.setItem(`${bestKey()}.kind`, kind); } music('title', 1.2);
    $('place').textContent = place === 1 ? '우승이에요!' : `${place}등이에요`; $('resultNote').textContent = match.cheat ? '치트키를 켜서 기록에는 남지 않아요.' : record ? `${mine}점, 새 최고 점수예요!` : `${mine}점을 모았어요. 최고 점수는 ${best}점이에요.`; play.finish(place); if (place === 1) world.cheer(3);
  } else { $('place').textContent = me.place === 1 ? '이번 판 1등!' : `이번 판 ${me.place}등`; $('resultNote').textContent = me.points ? `오래 남아서 ${POINTS[me.place - 1]}점, 밀어내서 ${me.kos}점을 얻었어요.` : '이번 판에서는 점수를 얻지 못했어요.'; $('next').textContent = `${match.round + 2}번째 판`; music('title', 1.2); play.finish(me.place); }
  body.classList.toggle('final', final); setMode('result');
}
const next = () => { if (mode !== 'result' || match.last) return; wake(); play.click(); startRound(match.next()); };
const pause = () => { if (mode === 'race' && bout) { setMode('pause'); ride(0, false); hush(true); letGo(); } }, resume = () => { if (mode === 'pause') { setMode('race'); hush(false); input.dash = false; } };

// 친구 고르기: 얼굴 사진은 3D 모델을 한 장씩 찍어 씁니다.
function shoot(list) {
  const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(26, 1, 0.1, 50), out = {}; s.add(new THREE.HemisphereLight('#ffffff', '#b9cfe6', 2.1)); const light = new THREE.DirectionalLight('#fff3dc', 2.4); light.position.set(-3, 5, 6); s.add(light); renderer.setPixelRatio(1); renderer.setSize(176, 176, false);
  const zoom = { redpanda: [1.46, 3.35], reindeer: [1.56, 4.0], otter: [1.36, 3.2], seal: [1.55, 4.0], owl: [1.4, 3.8], croc: [1.3, 3.6], gnu: [1.72, 3.75, -0.62] };
  for (const k of list) { const v = views[k], [y, far, turn = -0.05] = zoom[k], shown = v.root.visible; v.root.visible = true; s.background = new THREE.Color(KINDS[k].sled.main).lerp(new THREE.Color('#ffffff'), 0.66); c.position.set(-0.55, y + 0.3, far); c.lookAt(0, y, 0); v.update(0.016, 0.6, null, 0); v.root.position.set(0, 0, 0); v.root.scale.setScalar(1); v.root.rotation.y = turn; s.add(v.root); renderer.render(s, c); scene.add(v.root); v.root.visible = shown; out[k] = renderer.domElement.toDataURL('image/webp', 0.9); }
  size(); return out;
}
const faces = shoot(friends); const addPick = (k) => { const b = document.createElement('button'), i = new Image(); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', `${KINDS[k].name}, ${KINDS[k].label}`); i.src = faces[k]; i.alt = ''; b.append(i); b.onclick = (e) => { choose(k); if (e.detail) b.blur(); }; $('faces').append(b); $('faces').style.setProperty('--cols', $('faces').childElementCount); return b; }, picks = friends.map(addPick);
function choose(k, quiet) {
  if (!quiet && mode !== 'title') return;
  const changed = k !== kind; kind = k; localStorage.setItem('ice.kind', k); const p = KINDS[k], bars = cheat ? CHEAT.bars : p.bars; picks.forEach((b, i) => b.setAttribute('aria-checked', String(friends[i] === k))); $('whoName').textContent = p.name; $('whoKind').textContent = p.label; $('whoTrait').textContent = p.trait;
  $('bars').replaceChildren(...BARS.map(([key, label]) => { const d = document.createElement('div'), t = document.createElement('dt'), v = document.createElement('dd'); t.textContent = label; v.setAttribute('aria-label', `5칸 중 ${bars[key]}칸`); for (let i = 0; i < 5; i++) { const q = document.createElement('i'); q.style.setProperty('--n', i); if (i < bars[key]) q.className = 'on'; v.append(q); } d.append(t, v); return d; }));
  if (quiet) return; wake(); play.pick(friends.indexOf(k)); if (changed) { gather(); cast[0].squash(-3.4); }
}
choose(kind, true);

// 치트키 상자: 다 치면 바로 켜집니다. 한글은 글자를 만드는 중에 상자를 비우면 꼬이므로, 입력을 끝낸 다음 비웁니다.
const ask = () => { $('cheatText').placeholder = cheat ? '치트키 켜짐' : '치트키 입력'; }; let cheatAt = -9e9; // 켠 직후의 엔터는 치트키를 치던 손이므로 시작으로 받지 않습니다.
function setCheat(on) {
  if (cheat === on) return; cheat = on; $('cheat').classList.toggle('on', on); $('bars').classList.toggle('full', on); $('cheatOn').textContent = on ? '치트키 켜짐' : ''; ask(); choose(kind, true); gather(); cast[0].squash(-3.4); wake();
  if (on) { cheatAt = performance.now(); play.rush(); say('능력 최대!', true); } else play.click();
}
// 숨은 친구: 처음 부르면 일곱 번째 얼굴이 생기고, 다음부터는 새로 열어도 남아 있습니다. 다시 부르면 그 친구를 고릅니다.
function findFriend() {
  const first = !friends.includes(HIDDEN); cheatAt = performance.now(); wake();
  if (first) { localStorage.setItem('ice.found', HIDDEN); makeView(HIDDEN); friends.push(HIDDEN); Object.assign(faces, shoot([HIDDEN])); const b = addPick(HIDDEN); b.classList.add('new'); picks.push(b); }
  choose(HIDDEN, true); gather(); cast[0].squash(-4); titleScene(0.016); play.rush(); say(first ? '숨은 친구 발견!' : '그누 등장!', true); const at = cast[0].root.position; for (let i = 0; i < 2; i++) powder.burst({ x: at.x, y: at.y + 0.6 + i, z: at.z }, 34, 5, { colors: PARTY, life: 1.2, gravity: 4, size: 0.16 });
}
const tryCheat = () => { const what = mode === 'title' && cheatOf($('cheatText').value); if (!what) return false; $('cheatText').blur(); setTimeout(() => { $('cheatText').value = ''; scrollTo(0, 0); }, 0); if (what === 'max') setCheat(true); else findFriend(); return true; };
$('cheatText').oninput = () => { $('cheat').classList.remove('no'); tryCheat(); };
$('cheat').onsubmit = (e) => { e.preventDefault(); if (tryCheat() || !$('cheatText').value.trim()) return; const f = $('cheat'); f.classList.remove('no'); void f.offsetWidth; f.classList.add('no'); $('cheatText').value = ''; $('cheatText').placeholder = '없는 치트키'; play.bump(6); };
$('cheatText').onblur = () => { $('cheat').classList.remove('no'); ask(); };
$('cheatOff').onclick = (e) => { if (e.detail) $('cheatOff').blur(); setCheat(false); };
const steps = LEVELS.map((l, i) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.textContent = l.name; b.title = l.note; b.onclick = (e) => { if (e.detail) b.blur(); wake(); play.pick(i); setLevel(i); gather(); }; $('levels').append(b); return b; });
function setLevel(i) { level = i; localStorage.setItem('ice.level', i); steps.forEach((b, k) => b.setAttribute('aria-checked', String(k === i))); showBest(); }
setLevel(level);

// 도움말: 처음 열 때 그림을 찍습니다.
let helpFrom = null;
function openHelp() {
  if (mode === 'help' || mode === 'load') return; if (mode === 'race') pause(); helpFrom = mode; play.click();
  if (!$('helpList').childElementCount) { const pics = shootHelp(renderer); size(); renderer.render(scene, camera); $('helpList').append(...HELP.map(([title, list]) => { const s = document.createElement('section'), h = document.createElement('h3'), u = document.createElement('ul'); h.textContent = title; u.append(...list.map(([id, name, text]) => { const li = document.createElement('li'), i = new Image(), d = document.createElement('p'), b = document.createElement('b'); i.src = pics[id]; i.alt = ''; b.textContent = name; d.append(b, text); li.append(i, d); return li; })); s.append(h, u); return s; })); }
  setMode('help'); $('helpBody').scrollTop = 0; $('helpClose').focus({ preventScroll: true });
}
const closeHelp = () => { if (mode === 'help') { play.click(); $('helpClose').blur(); setMode(helpFrom); } };
$('helpBtn').onclick = (e) => { if (e.detail) $('helpBtn').blur(); openHelp(); }; $('helpClose').onclick = closeHelp; $('pauseHelp').onclick = openHelp;

// 처음 겪는 일은 그때 한 번씩 알려 줍니다.
const seen = new Set((localStorage.getItem('ice.tips') ?? '').split(',').filter(Boolean)), TIPS = {
  crack: () => '금이 간 얼음은 곧 가라앉아요. 안쪽으로 가요', bread: () => '붕어빵을 먹으면 커지고 힘이 세져요', glove: () => '글러브를 끼면 다음 한 방이 아주 세요', edge: () => '등 뒤가 물이에요. 안쪽으로 돌아가요', log: () => '통나무가 돌아와요. 도는 쪽으로 달아나요', score: () => '한 명 밀어낼 때마다 1점이에요', trait: () => `${KINDS[kind].name}: ${KINDS[kind].trait}`,
};
function tips(me) {
  if (T < tipAt || hintAt || me.out) return; let id = null; const ask1 = (k, yes) => { if (!id && !seen.has(k) && yes()) id = k; };
  ask1('crack', () => bout.arena.at(me.x, me.z)?.state === 1); for (const w of ['bread', 'glove']) ask1(w, () => bout.items.some((i) => i.type === w)); ask1('log', () => bout.log && bout.t > 3); ask1('edge', () => bout.t > 5 && Math.hypot(me.x, me.z) > 9 && bout.arena.at(me.x, me.z)?.near.length < 5); ask1('trait', () => bout.t > 9); ask1('score', () => bout.t > 14);
  if (id) { seen.add(id); localStorage.setItem('ice.tips', [...seen].join(',')); hint(TIPS[id](), 3.4); tipAt = T + 5; }
}

$('start').onclick = begin; $('again').onclick = begin; $('next').onclick = next; $('home').onclick = () => { play.click(); home(); }; $('quit').onclick = () => { play.click(); home(); }; $('resume').onclick = resume; $('pauseBtn').onclick = pause;
const muteIcon = () => { $('mute').innerHTML = `<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5v-13L7.500 9.500z"/>${isMuted() ? '<path d="M16 9.500l5 5M21 9.500l-5 5"/>' : '<path d="M15.500 9a4 4 0 0 1 0 6M18.300 6.500a8 8 0 0 1 0 11"/>'}</svg>`; $('mute').setAttribute('aria-label', isMuted() ? '소리 켜기' : '소리 끄기'); };
$('mute').onclick = () => { wake(); setMuted(!isMuted()); muteIcon(); $('mute').blur(); }; muteIcon();
const tuneIcon = () => { $('tune').innerHTML = `<svg viewBox="0 0 24 24"><path d="M9 17.500V5.500l10-2v12"/><circle cx="6.500" cy="17.500" r="2.500"/><circle cx="16.500" cy="15.500" r="2.500"/>${isTuneOff() ? '<path d="M3 3l18 18"/>' : ''}</svg>`; $('tune').setAttribute('aria-label', isTuneOff() ? '음악 켜기' : '음악 끄기'); };
$('tune').onclick = () => { wake(); setTuneOff(!isTuneOff()); tuneIcon(); $('tune').blur(); }; tuneIcon(); addEventListener('pointerdown', wake, { once: true }); addEventListener('keydown', wake, { once: true });

// ── 조작 ── 방향키나 WASD, 휴대폰은 화면 아무 데나 대고 밀기. 돌진은 스페이스나 돌진 단추.
const DIR = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) { if (e.code === 'Escape') e.target.blur(); return; } // 치트키를 치는 동안에는 게임 단추로 쓰지 않습니다.
  const k = e.code; if (mode === 'title' && (k === 'ArrowLeft' || k === 'ArrowRight')) { choose(friends[(friends.indexOf(kind) + (k === 'ArrowLeft' ? friends.length - 1 : 1)) % friends.length]); e.preventDefault(); return; }
  if (DIR[k] && mode === 'race') { input.keys.add(k); e.preventDefault(); } else if (k === 'Space' && mode === 'race') { if (!e.repeat) input.dash = true; e.preventDefault(); }
  else if (k === 'Escape' && mode === 'help') closeHelp(); else if (k === 'Escape' || k === 'KeyP') mode === 'race' ? pause() : resume(); else if (k === 'Enter' && performance.now() - cheatAt > 1500 && !(document.activeElement instanceof HTMLButtonElement)) { if (mode === 'title') begin(); else if (mode === 'result') match.last ? begin() : next(); else if (mode === 'pause') resume(); }
});
addEventListener('keyup', (e) => { input.keys.delete(e.code); });
let main = null; const view = $('view'), stick = $('stick'), letGo = () => { input.keys.clear(); main = null; input.x = input.z = 0; stick.classList.remove('show'); };
addEventListener('blur', () => { letGo(); pause(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); sleep(document.hidden); });
const REACH = 46; // 손잡이를 끝까지 민 거리
view.addEventListener('pointerdown', (e) => { wake(); if (mode !== 'race' || (e.pointerType === 'mouse' && e.button)) return; if (main) { input.dash = true; return; } main = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), far: 0 }; view.setPointerCapture(e.pointerId); stick.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`; stick.firstElementChild.style.transform = ''; stick.classList.add('show'); });
view.addEventListener('pointermove', (e) => { if (!main || e.pointerId !== main.id) return; let dx = e.clientX - main.x, dy = e.clientY - main.y; const d = Math.hypot(dx, dy); main.far = Math.max(main.far, d); if (d > REACH * 1.5) { const k = 1 - (REACH * 1.5) / d; main.x += dx * k; main.y += dy * k; dx = e.clientX - main.x; dy = e.clientY - main.y; stick.style.transform = `translate(${main.x}px, ${main.y}px)`; } const m = Math.max(1, Math.hypot(dx, dy) / REACH); input.x = dx / REACH / m; input.z = dy / REACH / m; if (Math.hypot(dx, dy) < 7) input.x = input.z = 0; stick.firstElementChild.style.transform = `translate(${input.x * 30}px, ${input.z * 30}px)`; });
const lift = (e) => { if (!main || e.pointerId !== main.id) return; if (main.far < 12 && performance.now() - main.t < 240 && e.type === 'pointerup') input.dash = true; main = null; input.x = input.z = 0; stick.classList.remove('show'); }; view.addEventListener('pointerup', lift); view.addEventListener('pointercancel', lift);
$('dash').addEventListener('pointerdown', (e) => { e.preventDefault(); if (mode === 'race') input.dash = true; }); $('dash').addEventListener('contextmenu', (e) => e.preventDefault());
const steer = () => { let x = input.x, z = input.z; for (const k of input.keys) { x += DIR[k][0]; z += DIR[k][1]; } return { x: clamp(x, -1, 1), z: clamp(z, -1, 1) }; };

const RED = [1, 0.35, 0.2], GOLD = [1, 0.72, 0.15], TEAL = [0.07, 0.62, 0.58], BLUE = [0.45, 0.78, 0.95], WHITE = [1, 1, 1], PARTY = [GOLD, RED, TEAL, WHITE], want = new THREE.Vector3(), aim = new THREE.Vector3();
const nick = (id) => (id === 0 ? '나' : field[id].name);
function feed(text, mine) { const d = document.createElement('p'); d.textContent = text; if (mine) d.className = 'mine'; d.onanimationend = () => d.remove(); $('feed').append(d); while ($('feed').childElementCount > 3) $('feed').firstElementChild.remove(); }

function events() {
  for (const e of bout.drain()) {
    const r = bout.racers[e.id], me = e.id === 0, v = cast[e.id], at = r && { x: r.x, y: Math.max(r.y, -0.8), z: r.z };
    if (e.type === 'dash') { v.squash(-2.4); powder.burst(at, me ? 20 : 10, 3.4, { vx: -Math.sin(r.yaw) * 4, vz: -Math.cos(r.yaw) * 4, size: 0.3 }); if (me) play.dash(); }
    if (e.type === 'bump') { const p = clamp(e.power / 14, 0, 1.2), mine = me || e.other === 0; powder.burst({ x: e.x, y: 0.7, z: e.z }, 8 + Math.round(p * 34), 3 + p * 6, { colors: e.glove ? PARTY : p > 0.55 ? [WHITE, GOLD, WHITE] : null, size: 0.2 + p * 0.25 }); v.squash(3 * p); cast[e.other].squash(3 * p); if (mine) { play.bump(e.power, e.glove); shake = Math.max(shake, p * 0.55); if (p > 0.6) stop = 0.05; } else if (p > 0.6) play.bump(e.power * 0.4); if (e.glove) say('펑!', true); }
    if (e.type === 'log') { powder.burst(at, 16, 4); v.squash(2.6); if (me) { play.bump(9); shake = 0.35; } }
    if (e.type === 'slip' && me) play.slip(); if (e.type === 'hover' && me) { play.trick(); hint('날갯짓하는 동안 얼음으로 돌아가요', 1.4); }
    if (e.type === 'splash') { powder.burst({ x: r.x, y: -0.7, z: r.z }, 60, 7.5, { colors: [BLUE, WHITE, BLUE], size: 0.4, life: 0.9 }); play.splash(me ? 1 : 0.5); }
    if (e.type === 'rescue') { if (me) { say('살았다!', true); play.rush(); } } if (e.type === 'land') { v.squash(4); powder.burst(at, 24, 4); if (me) play.land(); }
    if (e.type === 'out') { world.cheer(1.2); const by = e.by; feed(by < 0 ? `${nick(e.id)} 풍덩!` : by === 0 ? `${nick(e.id)}, 내가 밀어냈어요!` : me ? `${nick(by)}에게 밀려났어요` : `${nick(by)} → ${nick(e.id)} 풍덩!`, by === 0 || me); if (by === 0) play.score(); if (me) { meOutAt = T; shake = 0.4; if (bout.living.length > 1) say('풍덩!', true); } }
    if (e.type === 'crack') { const u = bout.arena.tiles[e.tile]; powder.burst({ x: u.x, y: 0, z: u.z }, 5, 1.8, { size: 0.16, life: 0.4 }); play.crack(); } if (e.type === 'sink') { const u = bout.arena.tiles[e.tile]; powder.burst({ x: u.x, y: -0.6, z: u.z }, 14, 3.6, { colors: [BLUE, WHITE], size: 0.3 }); play.sink(); }
    if (e.type === 'take') { powder.burst({ x: e.x, y: 0.8, z: e.z }, 26, 4.5, { colors: e.what === 'bread' ? [GOLD, [1, 0.55, 0.2]] : [RED, WHITE], size: 0.2, gravity: 3 }); if (me) { play.rush(); say(e.what === 'bread' ? '커져라!' : '글러브!', true); } else play.snack(0); } if (e.type === 'small' && me) play.shrink(); if (e.type === 'drop') play.drop();
    if (e.type === 'win') { music(null, 0.5); say(me ? '끝까지 남았다!' : `${r.name} 승리!`, true); play.finish(me ? 1 : 4); world.cheer(2.5); for (let i = 0; i < 3; i++) powder.burst({ x: r.x, y: 1 + i, z: r.z }, 60, 9, { colors: PARTY, life: 1.6, gravity: 5, size: 0.24 }); }
  }
}

function hud() {
  const me = bout.racers[0], k = me.k; bout.racers.forEach((r, i) => { chips[i].classList.toggle('out', r.out); const n = String(match.score[i] + (settled ? 0 : r.kos)); if (chips[i].lastChild.textContent !== n) { chips[i].lastChild.textContent = n; chips[i].classList.remove('pop'); void chips[i].offsetWidth; chips[i].classList.add('pop'); } });
  const d = $('dash'); d.style.setProperty('--p', me.left >= k.dashes ? 1 : me.charge); d.classList.toggle('ready', me.left > 0); d.classList.toggle('gone', me.out || bout.over); $('dashN').textContent = k.dashes > 1 ? me.left : '';
}

// 캐릭터 코드가 읽는 모습: 경주용 이름으로 바꿔 넘깁니다.
const poses = Array.from({ length: 6 }, () => ({ steer: 0, vd: 0, v: 0, air: false, airT: 0, stun: 0, trick: 0, trickLen: 1, flip: 0, rush: 0, boost: 0 }));
function placeViews(alpha, dt) {
  bout.racers.forEach((r, i) => {
    const p = prev[i], v = cast[i], s = poses[i], x = lerp(p.x, r.x, alpha), z = lerp(p.z, r.z, alpha), y = lerp(p.y, r.y, alpha), sn = Math.sin(r.yaw), cs = Math.cos(r.yaw), side = r.vx * cs - r.vz * sn, on = Math.hypot(r.vx, r.vz);
    v.root.position.set(x, y, z); let turn = (bout.over && !r.out ? 0.22 : r.yaw) - v.root.rotation.y; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); v.root.rotation.y += turn * Math.min(1, dt * (bout.over ? 5 : 20)); v.size += (r.size / RULE.size - v.size) * Math.min(1, dt * 12); v.root.scale.setScalar(BIG * v.size);
    s.steer = bout.over ? 0 : clamp(-turn * 2, -1, 1); s.vd = clamp(-side, -7, 7); s.v = r.out ? 0 : on * 2.1; s.air = r.air || r.y < -0.05; s.airT = s.air ? s.airT + dt : 0; s.stun = r.hurt; s.rush = r.big > 0 ? 1 : 0; s.boost = r.dash > 0 ? 1 : 0; const won = bout.over && !r.out;
    if (won) { s.air = true; s.airT = 1; v.root.position.y = Math.abs(Math.sin(T * 7)) * 0.7; s.vd = 0; s.v = 0; s.stun = 0; }
    v.update(dt, T + i * 1.7, count >= 0 && !bout.t ? null : s, r.y < -0.05 ? 0.5 : 0); v.root.visible = !r.out || r.y > RULE.water - 1; if (r.out) v.root.position.y = RULE.water - 0.5 - (bout.t - r.outAt) * 5;
    v.mitt.visible = r.glove > 0; if (r.glove > 0) { v.mitt.scale.setScalar(1.15 + Math.sin(T * 9) * 0.06); v.mitt.position.z = 1.32 + (r.dash > 0 ? 0.35 : 0); }
    const g = rings[i]; g.visible = !r.out && !s.air; g.position.set(x, 0.03, z); g.scale.setScalar(v.size * RULE.size); if (mode !== 'race') return; trails.push(i, x, z, r.yaw, !s.air && !r.out);
    // 미끄러질 때 튀는 얼음 가루
    if (!s.air && !r.out && on > 3) { const slip = Math.abs(side), n = (slip * 0.1 + (r.dash > 0 ? 1.4 : 0.05) + (r.stun > 0 ? 0.8 : 0)) * (i ? 0.5 : 1) * dt * 60; for (let q = n; q > 0; q--) if (q >= 1 || Math.random() < q) powder.add(x - (r.vx / on) * 0.8 + (Math.random() - 0.5), 0.08, z - (r.vz / on) * 0.8 + (Math.random() - 0.5), -r.vx * 0.15 + (Math.random() - 0.5) * 2, 0.8 + Math.random() * 1.8, -r.vz * 0.15 + (Math.random() - 0.5) * 2, { size: 0.12 + Math.random() * 0.24, life: 0.3 + Math.random() * 0.35 }); }
    if ((r.big > 0 || r.glove > 0) && Math.random() < 0.5) powder.add(x + (Math.random() - 0.5) * 1.6, 0.3 + Math.random() * 1.6, z + (Math.random() - 0.5) * 1.6, 0, 0.8, 0, { size: 0.16, life: 0.5, gravity: 0, color: r.big > 0 ? GOLD : RED });
  });
  const h = cast[0].root.position, me = bout.racers[0]; marker.visible = mode === 'race' && !me.out; marker.position.set(h.x, h.y + (TALL[kind] ?? 2.35) * BIG * cast[0].size + 0.1 + Math.sin(T * 5) * 0.08, h.z); marker.rotation.y = T * 2;
}

// 위에서 비스듬히 내려다봅니다. 얼음판이 작아지면 다가가고, 세로 화면에서는 나를 따라갑니다.
function watch(dt) {
  const me = bout.racers[0], tall = camera.aspect < 0.8, lead = bout.over ? bout.living[0] : me.out ? null : me, H = Math.tan((camera.fov / 2) * Math.PI / 180); cam.reach += (clamp(bout.arena.reach, 6.5, 14.5) - cam.reach) * Math.min(1, dt * 0.9); if (!cam.ready) cam.reach = 14.5;
  if (bout.over && lead && T > endAt - 1.7 && endAt || mode === 'result') { const w = bout.living[0] ?? bout.racers.reduce((a, b) => (a.outAt > b.outAt ? a : b)), side = mode === 'result' && !tall ? 1.7 : 0, x = w.out ? 0 : w.x, z = w.out ? 0 : w.z; want.set(x + side * 0.6, tall ? 3.4 : 3.0, z + (tall ? 9.6 : 7.6)); aim.set(x + side, tall ? (mode === 'result' ? -0.6 : 1.3) : 1.35, z); }
  else {
    const wide = camera.aspect > 1.2, view = tall ? 7.4 + cam.reach * 0.17 : cam.reach * (wide ? 0.94 : 1.0) + 1.6, d = tall ? view / (H * camera.aspect) : Math.max(view * 0.8 / H, view / (H * camera.aspect)), k = tall ? 0.86 : 0.24, a = tall ? 0.92 : 0.8; const x = lead ? lead.x : 0, z = lead ? lead.z : 0;
    aim.set(x * k, 0, z * k + (tall ? 0.6 : 1.1)); want.set(aim.x, Math.sin(a) * d, aim.z + Math.cos(a) * d);
  }
  if (!cam.ready) { cam.pos.copy(want); cam.look.copy(aim); if (bout.t < 0.1 && count >= 2) { cam.pos.set(want.x + 7, want.y * 0.5, want.z * 1.15); } cam.ready = true; }
  const k = 1 - Math.exp(-dt * (mode === 'result' || bout.over ? 3.2 : 4.2)); cam.pos.lerp(want, k); cam.look.lerp(aim, k); camera.position.copy(cam.pos); shake = Math.max(0, shake - dt * 1.5); if (!calm && shake > 0) { camera.position.x += Math.sin(T * 71) * shake * 0.5; camera.position.y += Math.sin(T * 93) * shake * 0.5; } camera.lookAt(cam.look);
  const f = tall ? 50 : 40; if (camera.fov !== f) { camera.fov = f; camera.updateProjectionMatrix(); cam.ready = false; }
}

// 첫 화면: 얼음판 위에 모여 있는 친구들. [x, z, 몸을 돌린 각도]
const lineup = [[1.85, 6.2, -0.42], [-3.4, 0.2, 0.75], [0.1, -3.6, 0.2], [5.9, -0.4, -0.7], [3.1, -6.2, -0.35], [-5.2, -6.6, 0.6]];
function titleScene(dt) {
  const tall = camera.aspect < 0.8; cast.forEach((v, i) => { const [x0, z, a] = lineup[i], x = tall && !i ? 0.1 : x0; v.root.position.set(x, 0, z); v.root.rotation.y = a; v.root.scale.setScalar(1); v.update(dt, T + i * 1.7, null, 0); });
  // 세로 화면에서는 위아래 단추 사이의 빈 자리에 친구가 들어오게 맞춥니다.
  let dist = 5.9, look = innerHeight < 480 ? 0.72 : 1.0;
  if (tall) { const h = innerHeight, top = $('levels').getBoundingClientRect().bottom, low = $('picker').getBoundingClientRect().top - 30, room = clamp((low - top) / h, 0.16, 0.6), big = (TALL[kind] ?? 2.35) / 2.35, see = clamp((2.6 * big) / room, 6.6, 10.5 * big); dist = see / (2 * Math.tan(28 * Math.PI / 180)); look = 0.95 * big + ((top + low) / 2 / h - 0.5) * see; }
  const sway = Math.sin(T * 0.25) * 0.3; camera.position.set((tall ? 0.1 : 0.2) + sway, tall ? 2.3 : 2.05, 6.2 + dist); camera.lookAt(0.1, look, 6.2); const f = tall ? 56 : 46; if (camera.fov !== f) { camera.fov = f; camera.updateProjectionMatrix(); }
}

let slow = 0, frames = 0;
function frame(ms) {
  const now = ms / 1000, raw = now - last; last = now; const dt = Math.min(0.05, Math.max(0.0001, raw)); if (mode !== 'pause') T += dt;
  if (mode === 'pause' || (mode === 'help' && helpFrom !== 'title')) { renderer.render(scene, camera); return; }
  if (bout) {
    if (count >= 0 && T > countAt) { if (count > 0) { say(String(count)); play.count(); } else { say('시작!'); play.go(); const song = music('race'); if (song) { $('song').textContent = `♪ ${song}`; $('song').classList.add('show'); songAt = T + 4.5; } } count--; countAt = T + 0.8; }
    const go = count < 0; stop = Math.max(0, stop - dt); // 크게 부딪히면 아주 잠깐 멈칫합니다.
    if (go && mode === 'race') { acc += stop > 0 ? 0 : dt * (meOutAt && T > meOutAt + 1.3 && !bout.over ? 2 : 1); let n = 0; while (acc >= DT && n++ < 10) { bout.racers.forEach((r, i) => { const p = prev[i]; p.x = r.x; p.y = r.y; p.z = r.z; }); const s = steer(); bout.step({ x: s.x, z: s.z, dash: input.dash }); input.dash = false; acc -= DT; } if (n >= 10) acc = 0; events(); }
    body.classList.toggle('fast', mode === 'race' && meOutAt > 0 && T > meOutAt + 1.3 && !bout.over); placeViews(go ? clamp(acc / DT, 0, 1) : 1, dt); watch(dt); hud(); const me = bout.racers[0]; ride(mode === 'race' && !me.out ? Math.hypot(me.vx, me.vz) * 2 : 0, !me.air, 'ice', 0); world.placeFloe(bout, T); world.placeItems(bout, T); if (go && mode === 'race') tips(me);
    if (bout.over && !endAt) endAt = T + RULE.end + 0.6; if (endAt && T > endAt && mode === 'race') finish();
  } else { titleScene(dt); world.placeFloe(null, T); world.placeItems(null, T); }
  if (hintAt && T > hintAt) { $('hint').classList.remove('show'); hintAt = 0; }
  if (songAt && T > songAt) { $('song').classList.remove('show'); songAt = 0; }
  powder.update(dt); world.tick(T); world.follow(camera.position); flakes.t.value = T; flakes.eye.value.copy(camera.position);
  renderer.render(scene, camera);
  // 버거운 기기에서는 해상도를 낮춥니다.
  frames++; slow = lerp(slow, raw > 0.024 && raw < 0.2 ? 1 : 0, 0.02); if (frames > 240 && slow > 0.6 && ratio > 0.8) { ratio = Math.max(0.75, ratio - 0.25); size(); frames = 120; slow = 0; }
}
home(); wake(); titleScene(0.016); world.placeFloe(null, 0); world.follow(camera.position); renderer.compile(scene, camera); renderer.render(scene, camera); renderer.setAnimationLoop(frame);
if (import.meta.env.DEV) window.game = { get bout() { return bout; }, get match() { return match; }, get mode() { return mode; }, get level() { return level; }, world, setLevel, openHelp, scene, renderer, camera, begin, next, finish, input, jump(n) { while (match.round < n) match.next(); startRound(match.bout); }, step(n) { for (let i = 0; i < n; i++) frame((last + 1 / 60) * 1000); }, cam, views, get cast() { return cast; }, choose, sound: soundState };
