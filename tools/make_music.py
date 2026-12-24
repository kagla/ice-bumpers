"""배경음악 만들기: 설치된 ACE-Step 엔진을 직접 실행해 music 폴더에 WAV와 설정을 저장합니다.
사용: python tools/make_music.py [이름 ...]"""
import json, os, shutil, subprocess, sys, time
from pathlib import Path

ACE = Path(os.environ.get("ACE_STEP_DIR") or Path(__file__).resolve().parents[2] / "ACE-Step-Studio")
OUT = Path(__file__).resolve().parent.parent / "music"
# 끝말(LOOP)은 처음부터 끝까지 같은 세기로 신나게 이어지게 합니다.
LOOP = ", major key, very happy and energetic, strong catchy hook melody, full arrangement from the very first bar, constant high energy, no intro, no breakdown, no fade out, bright punchy clean mix, instrumental video game music"
MENU = ", major key, cheerful and cute, simple catchy repeating hook, constant volume and arrangement, no intro, no breakdown, no fade out, warm clean mix, instrumental video game menu music"
SONGS = {  # 이름: (설명, 빠르기, 길이(초), 번호)
    "ice-brass": ("Goofy cartoon bumper battle theme, bouncy tuba and trombone oom-pah, cheeky trumpet hook, xylophone runs, big drums with claps, sleigh bells, party game mood" + LOOP, 156, 80, 421),
    "ice-funk": ("Funky party game battle music, slap bass, wah guitar, bright brass stabs, marimba hook, tight drums with claps and cowbell, playful and mischievous, sleigh bells" + LOOP, 138, 80, 933),
    "ice-polka": ("Wild fast cartoon polka brawl, accordion and clarinet trading a silly joyful melody, tuba bass, snare rolls, woodblock, slide whistle accents, claps" + LOOP, 160, 80, 1377),
    "ice-rock": ("Happy surf rock party battle, twangy guitar playing a bouncy major melody, driving toms, organ stabs, hand claps, jingle bells" + LOOP, 164, 80, 2718),
    "ice-menu": ("Cute polar village tune, pizzicato strings and glockenspiel hook, bouncy ukulele, bassoon answers, finger snaps, light snappy drums, sleigh bells" + MENU, 124, 75, 64),
    "ice-menu-2": ("Playful penguin parade, marimba and flute hook over a walking tuba, soft brushes, triangle, claps, sleigh bells" + MENU, 120, 75, 818),
}
for name in sys.argv[1:] or SONGS:
    caption, bpm, seconds, seed = SONGS[name]
    work = OUT / f"_{name}"; shutil.rmtree(work, ignore_errors=True); work.mkdir(parents=True)
    env = {**os.environ, "TEMP": str(work), "TMP": str(work)}; t = time.time()
    req = dict(caption=caption, lyrics="[Instrumental]", duration=seconds, bpm=bpm, seed=seed, vocal_language="unknown", output_format="wav16", inference_steps=8,
               lm_model="acestep-5Hz-lm-4B-Q8_0.gguf", synth_model="acestep-v15-turbo-Q8_0.gguf")
    src = work / "song.json"; src.write_text(json.dumps(req), encoding="utf8")
    with (work / "log.txt").open("wb") as log:
        for task in ("lm", "synth"):
            cmd = [ACE / "engine" / f"ace-{task}.exe", "--device", "CUDA0", "--models", ACE / "models", "--request", src] + (["--vae-chunk", "512"] if task == "synth" else [])
            code = subprocess.run(cmd, cwd=ACE / "engine", stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.STDOUT, creationflags=subprocess.CREATE_NO_WINDOW, timeout=1200, env=env).returncode
            if code: sys.exit(f"{name}: {task} 실패 {code}\n" + (work / "log.txt").read_text(errors="replace")[-600:])
            if task == "lm":
                src = work / "song0.json"; meta = json.loads(src.read_text(encoding="utf8")); meta.update(output_format="wav16", inference_steps=8, synth_model=req["synth_model"]); src.write_text(json.dumps(meta), encoding="utf8")
    next(work.glob("*.wav")).replace(OUT / f"{name}.wav")
    meta.pop("audio_codes", None); (OUT / f"{name}.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding="utf8")
    shutil.rmtree(work); print(f"{name} 완료 {time.time() - t:.0f}초", flush=True)
