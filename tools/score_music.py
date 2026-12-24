"""후보 곡이 얼마나 경쾌한지 숫자로 견줍니다: 장조 정도, 박자 뚜렷함, 1초에 나는 음 수, 소리 밝기, 끊김 없이 이어지는 정도.
사용: python tools/score_music.py [이름 앞부분 ...]"""
import json, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).resolve().parent))
from make_loop import ROOT, SR, load, features, find
MAJ = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88]); MIN = np.array([6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])
def one(path):
    x = load(path); m = x.mean(1); n = 16384; f = np.fft.rfftfreq(n, 1 / SR); ok = (f > 110) & (f < 2000); pc = np.round(12 * np.log2(f[ok] / 440)).astype(int) % 12; chroma = np.zeros(12)
    S = np.stack([abs(np.fft.rfft(m[i:i + n] * np.hanning(n))) for i in range(0, len(m) - n, n)]); np.add.at(chroma, pc, np.log1p(S[:, ok]).sum(0) - np.log1p(S[:, ok]).sum(0).min()); 
    fine = S[:, ok].mean(0); chroma = np.zeros(12); np.add.at(chroma, pc, fine)
    best = lambda p: max((np.corrcoef(chroma, np.roll(p, k))[0, 1], k) for k in range(12)); (a, k), (b, _) = best(MAJ), best(MIN)
    lg, on = features(x); mean = np.convolve(on, np.ones(40) / 40, "same"); hits = ((on[1:-1] > on[:-2]) & (on[1:-1] >= on[2:]) & (on[1:-1] > mean[1:-1] * 1.35)).sum() / (len(on) / 100)
    P = (S ** 2).mean(0); bright = float(np.sqrt(P[f > 2500].sum() / P.sum())); rms = [float(np.sqrt((m[i:i + SR * 4] ** 2).mean())) for i in range(0, len(m) - SR * 8, SR * 4)]
    bpm = json.loads(path.with_suffix(".json").read_text(encoding="utf8"))["bpm"]; real, clear, (_, q, bars, s, L), _ = find(x, bpm)
    return path.stem, ["A", "A#", "B", "C", "C#", "D", "D#", "E", "F", "F#", "G", "G#"][k], a, a - b, hits, bright, 20 * np.log10(min(rms) / max(rms)), real, clear, q, bars, L
if __name__ == "__main__":
    want = sys.argv[1:]; files = [p for p in sorted((ROOT / "music").glob("*.wav")) if not want or any(p.stem.startswith(w) for w in want)]
    with ProcessPoolExecutor(6) as ex:
        print(f"{'곡':<12}{'으뜸음':>5}{'장조 닮음':>8}{'장-단 차':>8}{'음/초':>7}{'밝기':>7}{'조용한 곳':>8}{'bpm':>8}{'박자':>6}{'이음':>7}{'마디':>5}{'길이':>7}")
        for r in ex.map(one, files): print(f"{r[0]:<12}{r[1]:>6}{r[2]:>10.2f}{r[3]:>10.2f}{r[4]:>9.1f}{r[5]:>9.2f}{r[6]:>10.1f}{r[7]:>9.1f}{r[8]:>8.2f}{r[9]:>8.3f}{r[10]:>6}{r[11]:>9.1f}")
