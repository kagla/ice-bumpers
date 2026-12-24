"""배경음악 만들기: 설치된 ACE-Step 엔진을 직접 실행해 music 폴더에 WAV와 설정을 저장합니다.
사용: python tools/make_music.py [이름 ...]"""
import json, os, shutil, subprocess, sys, time
from pathlib import Path

ACE = Path(os.environ.get("ACE_STEP_DIR") or Path(__file__).resolve().parents[2] / "ACE-Step-Studio")
OUT = Path(__file__).resolve().parent.parent / "music"
RACE = ("Playful, high-energy winter sled race theme for a cartoon racing video game. Bouncy ukulele and accordion riff, bright glockenspiel and marimba lead melody, "
        "sleigh bells on every beat, slap bass, punchy brass stabs, tight driving drums with claps, joyful and catchy, steady tempo from the first bar, no intro, no fade out, clean mix, instrumental")
TITLE = ("Cozy cheerful winter lodge theme for a cartoon video game menu. Pizzicato strings, soft glockenspiel melody, warm clarinet, gentle ukulele strumming, light sleigh bells, "
         "brushed drums, upright bass, relaxed and cute, steady tempo from the first bar, no intro, no fade out, clean mix, instrumental")
LOUNGE = ("Looping background music for a cute snowy video game menu screen. The same simple catchy 8-bar glockenspiel and pizzicato melody repeats over and over, bouncy ukulele chords, "
          "soft sleigh bells, light shaker and upright bass groove, constant volume, constant arrangement, warm, cheerful, relaxed, metronomic tempo, no intro, no build-up, no breakdown, no fade out, instrumental")
# 경쾌한 곡 후보. 끝말(LOOP)은 처음부터 끝까지 같은 세기로 신나게 이어지게 합니다.
LOOP = ", major key, very happy and energetic, strong catchy hook melody, full arrangement from the very first bar, constant high energy, no intro, no breakdown, no fade out, bright punchy clean mix, instrumental video game music"
HAPPY = {
    "fun-ska": ("Super upbeat ska race theme, bouncy offbeat guitar skanks, bright trumpet and trombone section playing a joyful hook, walking bass, fast tight drums, hand claps, sleigh bells", 164),
    "fun-kart": ("Exciting cartoon kart racing theme, funky slap bass, bright brass stabs, playful synth lead and xylophone doubling a cheerful hook, driving four on the floor drums with claps, sleigh bells", 158),
    "fun-boogie": ("Joyful 1950s rock and roll boogie, pounding boogie-woogie piano, twangy guitar, honking saxophone hook, slapping upright bass, swinging fast drums, hand claps, jingle bells", 172),
    "fun-polka": ("Hilarious fast cartoon polka, accordion and clarinet playing a silly joyful melody, oom-pah tuba, snare brushes, xylophone runs, woodblock, slide whistle, sleigh bells", 150),
    "fun-pop": ("Sunny happy clap-along pop, cheerful whistling melody, strummed ukulele, bright piano chords, stomps and hand claps on every beat, glockenspiel, bouncy bass, tambourine", 140),
    "fun-chip": ("Bright cheerful arcade racing tune, sparkling synth lead melody, bouncy octave bass, crisp dance drums with claps, bells and marimba, happy J-pop chords", 168),
    "fun-surf": ("Playful surf rock sled chase, twangy reverb guitar playing a happy major melody, driving tom drums, organ stabs, hand claps, jingle bells, party mood", 166),
    "fun-swing": ("Hot electro swing party, muted trumpet and clarinet playing a cheeky happy riff, gypsy jazz guitar, slap bass, four on the floor kick with claps, piano stabs", 132),
    "menu-uke": ("Bouncy cheerful menu theme, happy whistling and glockenspiel melody, strummed ukulele, finger snaps and claps, light snappy drums, playful bass, sleigh bells", 128),
    "menu-toy": ("Playful toy orchestra march, xylophone and pizzicato strings bouncing on a merry melody, piccolo, light snare, tuba, sleigh bells, cheerful snowy village festival", 126),
    "menu-funk": ("Light happy funk for a cute game menu, clean guitar chops, marimba and flute hook, claps, groovy bass, tambourine, smiling mood", 118),
    "menu-ska": ("Easygoing cheerful ska for a cute game menu, offbeat ukulele, warm trumpet hook, melodica, bouncy bass, snappy drums, sleigh bells", 134),
}
SONGS = {
    **{n: (c + LOOP, bpm, 80, 1000 + i * 37) for i, (n, (c, bpm)) in enumerate(HAPPY.items())},
    # 점수가 좋았던 스타일을 다른 번호로 더 뽑은 것
    **{f"{n}-{k}": (HAPPY[n][0] + LOOP, HAPPY[n][1], 80, 5000 + k * 911) for n in ("fun-boogie", "fun-surf", "fun-pop", "menu-ska") for k in (2, 3)},
    **{f"fun-ska-{k}": (HAPPY["fun-ska"][0] + LOOP, 160, 80, 7000 + k) for k in (2, 3)},
    "race-a": (RACE, 150, 80, 1201), "race-b": (RACE, 150, 80, 7788), "race-c": (RACE, 156, 80, 4242),
    "title-a": (TITLE, 104, 60, 311), "title-b": (TITLE, 104, 60, 9091),
    **{f"title-{n}": (LOUNGE, bpm, 75, seed) for n, bpm, seed in [("c", 110, 51), ("d", 110, 2024), ("e", 116, 777), ("f", 100, 6)]},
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
