"""음악에서 끊김 없이 반복되는 구간을 찾아 public/music 에 MP3 로 저장합니다.
사용: python tools/make_loop.py                      후보마다 점수만 보기
      python tools/make_loop.py fun-surf=race-2:"노래 제목" menu-ska=title   골라서 저장"""
import json, os, subprocess, sys, wave
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent; PUB = Path(os.environ.get("SLED_OUT", ROOT)); SR = 48000; HOP = 480

def load(path):
    with wave.open(str(path)) as w: return np.frombuffer(w.readframes(w.getnframes()), "<i2").reshape(-1, 2).astype(np.float32) / 32768

def features(x):  # 10ms 마다 소리 높이별 세기(로그)와 새 소리가 시작되는 정도
    m = x.mean(1); n = 4096; win = np.hanning(n); m = np.pad(m, n // 2); count = (len(m) - n) // HOP
    f = np.fft.rfftfreq(n, 1 / SR); edge = np.geomspace(60, 12000, 65); band = [np.flatnonzero((f >= a) & (f < b)) for a, b in zip(edge, edge[1:])]
    band = [b if len(b) else np.array([np.argmin(abs(f - a))]) for b, a in zip(band, edge)]; out = np.empty((count, 64), np.float32)
    for i in range(0, count, 256):
        s = abs(np.fft.rfft(np.stack([m[j * HOP:j * HOP + n] * win for j in range(i, min(count, i + 256))]))); out[i:i + len(s)] = np.stack([s[:, b].mean(1) for b in band], 1)
    lg = np.log1p(out * 4); return lg, np.maximum(np.diff(lg, axis=0, prepend=lg[:1]), 0).sum(1)

def tempo(on, bpm):  # 표시된 빠르기 근처에서 실제 박자 간격과 박 위치를 찾습니다.
    t = np.arange(len(on)); o = on - on.mean(); best = max(((abs(np.sum(o * np.exp(-2j * np.pi * t * b / 6000))), b) for b in np.arange(bpm * 0.96, bpm * 1.04, 0.02)))
    c = np.sum(o * np.exp(-2j * np.pi * t * best[1] / 6000)); return best[1], (-np.angle(c) / (2 * np.pi)) % 1 * 60 / best[1], best[0] / abs(o).sum()

def find(x, bpm):
    lg, on = features(x); real, phase, clear = tempo(on, bpm); beat = 60 / real; z = lg - lg.mean(0); z /= np.linalg.norm(z, axis=1, keepdims=True) + 1e-6
    end = len(x) / SR - 2.5; best = None; w = int(4 * beat * 100)
    for bars in range(16, 60, 4):
        L = bars * 4 * beat
        for k in range(int(20 / beat)):
            s = phase + k * beat
            if s + L > end: break
            a, b = round(s * 100), round((s + L) * 100); lo = max(0, min(a, w // 2)); q = float((z[a - lo:a + w] * z[b - lo:b + w][:lo + w]).sum(1).mean()); score = q + 0.0022 * bars
            if best is None or score > best[0]: best = (score, q, bars, s, L)
    return real, clear, best, on

def render(x, s, L, out):
    a, n = round(s * SR), round(L * SR); f = round(0.06 * SR); y = x[a:a + n].copy(); ref = x[a:a + 4 * f].mean(1)  # 이음매를 파형까지 맞춥니다.
    shift = max(range(-360, 361, 4), key=lambda d: float(np.dot(ref, x[a + n + d:a + n + d + 4 * f].mean(1)))); n += shift; y = x[a:a + n].copy(); r = np.linspace(0, 1, f)[:, None]
    y[:f] = y[:f] * np.sin(r * np.pi / 2) + x[a + n:a + n + f] * np.cos(r * np.pi / 2)
    pad = round(0.25 * SR); y = np.concatenate([y[-pad:], y, y[:pad]]); raw = y.astype("<f4").tobytes(); src = ["-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-"]  # 앞뒤 여유: MP3 가 앞에 붙이는 공백과 상관없이 이어집니다.
    out.parent.mkdir(parents=True, exist_ok=True)
    log = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", *src, "-af", "ebur128", "-f", "null", "-"], input=raw, capture_output=True, check=True).stderr.decode(errors="replace")
    gain = -18 - float(log.rsplit("I:", 1)[1].split()[0])  # 두 곡의 크기를 맞춥니다. 곡 안의 세기는 그대로 둡니다.
    subprocess.run(["ffmpeg", "-y", "-v", "error", *src, "-af", f"volume={gain:.2f}dB", "-b:a", "128k", str(out)], input=raw, check=True)
    return n / SR

if __name__ == "__main__":
    picks = dict(a.split("=") for a in sys.argv[1:]); info = {}
    for path in sorted((ROOT / "music").glob("*.wav")):
        if picks and path.stem not in picks: continue
        x = load(path); bpm = json.loads(path.with_suffix(".json").read_text(encoding="utf8"))["bpm"]; real, clear, (_, q, bars, s, L), on = find(x, bpm)
        rms = [float(np.sqrt((x[int(i * SR):int((i + 5) * SR)] ** 2).mean())) for i in range(0, int(len(x) / SR) - 4, 5)]
        print(f"{path.stem}: {real:.2f}bpm 박자 뚜렷함 {clear:.2f} | 이음 닮음 {q:.3f} {bars}마디 {s:.2f}~{s + L:.2f}초 | 5초별 세기 " + " ".join(f"{20 * np.log10(r + 1e-6):.0f}" for r in rms), flush=True)
        if picks: name, _, label = picks[path.stem].partition(":"); L = render(x, s, L, PUB / "public/music" / f"{name}.mp3"); info[name] = {"length": round(L, 5), "bpm": round(float(real), 2), "from": path.stem, **({"label": label} if label else {})}
    if info: f = PUB / "src/music.json"; old = json.loads(f.read_text(encoding="utf8")) if f.exists() else {}; f.write_text(json.dumps({**old, **info}, indent=2) + "\n", encoding="utf8"); print(info)
