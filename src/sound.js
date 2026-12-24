// 효과음은 코드로 만들고, 배경음악은 public/music 의 반복곡을 틉니다. 첫 조작 뒤에 켜집니다.
import TRACKS from './music.json' with { type: 'json' };
let ctx, out, master, slide, wind, muted = localStorage.getItem('ice.mute') === '1';
const noiseBuf = () => { const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
let nb;
const loop = (type, freq, q) => { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = nb; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0; s.connect(f).connect(g).connect(out); s.start(); return { f, g }; };
export function wake() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; } try { ctx = new AudioContext(); } catch { return; }
  // 효과음만 눌러 주고(c), 음악은 그대로 보내 신나는 세기를 지킵니다. 마지막(cap)은 소리가 깨지지 않게 막는 역할만 합니다.
  master = ctx.createGain(); master.gain.value = muted ? 0 : 1; const c = ctx.createDynamicsCompressor(), cap = ctx.createDynamicsCompressor(); cap.threshold.value = -2; cap.knee.value = 0; cap.ratio.value = 20; cap.attack.value = 0.002; cap.release.value = 0.08; out = ctx.createGain(); out.gain.value = 0.8; out.connect(c).connect(master).connect(cap).connect(ctx.destination);
  nb = noiseBuf(); slide = loop('bandpass', 1400, 0.6); wind = loop('lowpass', 500, 0.3); startMusic(); }
export const isMuted = () => muted;
export function setMuted(v) { muted = v; localStorage.setItem('ice.mute', v ? '1' : '0'); if (master) master.gain.setTargetAtTime(v ? 0 : 1, ctx.currentTime, 0.03); }
// 배경음악: 곡마다 앞뒤에 0.25초씩 이어지는 소리를 더 붙여 두어, 안쪽 한 바퀴를 끊김 없이 돌립니다.
let turn = Math.floor(Math.random() * 9), bus, dull, tuneOff = localStorage.getItem('ice.music') === '0', wanted = null, playing = null, low = false; const files = {}, songs = {};
const LEVEL = 0.95, RACE = Object.keys(TRACKS).filter((n) => n !== 'title'), busLevel = () => (tuneOff ? 0 : low ? 0.4 : 1);
for (const name of Object.keys(TRACKS)) if (typeof window !== 'undefined') { files[name] = fetch(`${import.meta.env.BASE_URL}music/${name}.mp3`).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }); files[name].catch(() => {}); }
function startMusic() {
  bus = ctx.createGain(); bus.gain.value = busLevel(); dull = ctx.createBiquadFilter(); dull.type = 'lowpass'; dull.frequency.value = 18000; bus.connect(dull).connect(master);
  for (const name of Object.keys(TRACKS)) files[name].then((b) => ctx.decodeAudioData(b)).then((b) => { songs[name] = b; if (wanted === name) play_(name, false, 0.3); }).catch(() => { /* 음악이 없어도 놀이는 됩니다. */ });
}
// 'title', 'race'(경주마다 다음 곡), null(끄기). 틀게 된 곡의 제목을 돌려줍니다.
export function music(name, fade = 0.5) {
  const hit = name === 'race'; if (hit) name = RACE[turn++ % RACE.length]; wanted = name; const label = TRACKS[name]?.label; play_(name, hit, fade); return tuneOff || muted ? null : label;
}
function play_(name, hit, fade) {
  if (!ctx || playing?.name === name) return; const t = ctx.currentTime; if (name && !songs[name]) { name = null; }
  if (playing) { playing.g.gain.setTargetAtTime(0, t, fade / 3); playing.s.stop(t + fade * 2); playing = null; } if (!name) return;
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = songs[name]; s.loop = true; s.loopStart = 0.12; s.loopEnd = 0.12 + TRACKS[name].length; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(LEVEL, t + (hit ? 0.02 : fade)); s.connect(g).connect(bus); s.start(t, 0.12 + (hit ? 0.13 : 0)); playing = { name, s, g };
}
// 멈춤 화면에서는 음악을 작고 둔하게
export function hush(v) { low = v; if (!ctx) return; bus.gain.setTargetAtTime(busLevel(), ctx.currentTime, 0.08); dull.frequency.setTargetAtTime(v ? 700 : 18000, ctx.currentTime, 0.08); }
export const isTuneOff = () => tuneOff;
export function setTuneOff(v) { tuneOff = v; localStorage.setItem('ice.music', v ? '0' : '1'); if (bus) bus.gain.setTargetAtTime(busLevel(), ctx.currentTime, 0.05); }
export function sleep(v) { if (ctx) v ? ctx.suspend() : ctx.resume(); }
export const soundState = () => ({ ctx: ctx?.state, wanted, playing: playing?.name, songs: Object.keys(songs), bus: bus?.gain.value });
export function ride(speed, ground, surface, gust = 0) { if (!ctx) return; const t = ctx.currentTime, k = Math.min(1.5, speed / 24); slide.g.gain.setTargetAtTime(ground ? (surface === 'ice' ? 0.025 : surface === 'powder' ? 0.12 : 0.07) * k : 0, t, 0.05); slide.f.frequency.setTargetAtTime((surface === 'ice' ? 3400 : surface === 'powder' ? 600 : 1300) * (0.6 + k * 0.5), t, 0.08); wind.g.gain.setTargetAtTime(0.1 * k * k + 0.2 * gust, t, 0.15); wind.f.frequency.setTargetAtTime(300 + 500 * k, t, 0.15); }
const tone = (f0, f1, dur, vol, type = 'triangle', at = 0) => { if (!ctx) return; const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02); };
const hiss = (f0, f1, dur, vol, type = 'bandpass', q = 0.8) => { if (!ctx) return; const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = nb; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + dur); };
export const play = {
  count: () => tone(520, 520, 0.18, 0.25, 'square'), go: () => { tone(1040, 1040, 0.5, 0.22, 'square'); tone(1560, 1560, 0.5, 0.1, 'triangle'); },
  jump: () => { tone(260, 620, 0.2, 0.22, 'sine'); hiss(900, 2600, 0.18, 0.12); }, land: () => { tone(150, 60, 0.16, 0.4, 'sine'); hiss(1600, 300, 0.25, 0.25, 'lowpass'); }, trick: () => { tone(420, 1100, 0.32, 0.14, 'triangle'); hiss(600, 3000, 0.35, 0.1); }, trickland: () => { [784, 988, 1319].forEach((f, i) => tone(f, f, 0.18, 0.18, 'triangle', i * 0.05)); play.land(); },
  snack: (n) => { const f = [660, 784, 988][n % 3]; tone(f, f * 1.5, 0.14, 0.25, 'triangle'); tone(f * 2, f * 2, 0.1, 0.08, 'sine', 0.05); }, rush: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, 0.26, 0.17, 'sawtooth', i * 0.055)), pad: () => { tone(300, 1300, 0.36, 0.2, 'sawtooth'); hiss(500, 4000, 0.4, 0.18); },
  dash: () => { tone(220, 760, 0.22, 0.24, 'sawtooth'); hiss(700, 3600, 0.3, 0.22); }, slip: () => tone(900, 180, 0.6, 0.2, 'sine'), shrink: () => tone(700, 300, 0.25, 0.18, 'triangle'),
  // 부딪히는 소리: 세게 부딪힐수록 낮고 크게 납니다.
  bump: (power = 5, glove) => { const k = Math.min(1.3, power / 11); tone(300 - 130 * k, 60, 0.12 + 0.16 * k, 0.25 + 0.4 * k, 'triangle'); hiss(2600, 400, 0.1 + 0.18 * k, 0.12 + 0.3 * k, 'lowpass'); if (k > 0.55) tone(1250, 640, 0.07, 0.13 * k, 'square'); if (glove) { tone(130, 900, 0.3, 0.35, 'square'); tone(1400, 500, 0.35, 0.16, 'triangle', 0.05); } },
  splash: (v = 1) => { hiss(500, 2600, 0.55, 0.5 * v, 'bandpass', 0.5); tone(500, 120, 0.3, 0.2 * v, 'sine'); }, crack: () => { hiss(5200, 1600, 0.09, 0.09); tone(1900, 700, 0.05, 0.05, 'square'); }, sink: () => { hiss(900, 200, 0.4, 0.14, 'lowpass'); tone(160, 60, 0.3, 0.12, 'sine'); }, drop: () => [880, 1175].forEach((f, i) => tone(f, f, 0.12, 0.09, 'sine', i * 0.09)), score: () => [784, 1047, 1319].forEach((f, i) => tone(f, f, 0.14, 0.2, 'triangle', i * 0.06)),
  click: () => tone(700, 900, 0.07, 0.15, 'triangle'), pick: (i) => { const f = [660, 784, 523, 392, 880, 330, 587][i] ?? 660; tone(f, f * 1.5, 0.12, 0.2, 'triangle'); tone(f * 1.5, f * 2, 0.12, 0.16, 'triangle', 0.09); },
  finish: (place) => (place <= 3 ? [523, 659, 784, 1047, 784, 1047] : [523, 494, 440]).forEach((f, i) => { tone(f, f, 0.34, 0.2, 'triangle', i * 0.13); tone(f / 2, f / 2, 0.34, 0.12, 'square', i * 0.13); }),
};
