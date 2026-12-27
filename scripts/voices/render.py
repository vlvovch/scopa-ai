"""Records what the opponents say (src/table3d/director/lines.ts). See README.md.

    render.py samples <work> [persona,...]   candidates for the voice of every mood (VoiceDesign model)
    render.py choose  <work> [persona,...]   the ones that sound most like one and the same person -> samples/
    render.py lines   <work> [persona,...]   two takes of every line, spoken in the voice of the sample (Base model)
    render.py match   <work> [persona,...]   does the take still sound like the character? (voiceprint, Base model)
    render.py proof   <work> [persona,...]   a speech recogniser writes down what it hears in them (Whisper)
                                             (then again lines, match, proof: more takes where none was good)
    render.py master  <work> [persona,...]   the best take of each: trimmed, coloured, evenly loud -> <work>/master
    render.py report  <work>                 what is doubtful

<work> is a folder for everything in between; it has lines.json in it (scripts/voices/lines.ts) and
models/ with the three models. Finished takes are kept: delete one to have it made again.
CANDIDATES=12 before "samples" adds to the six candidates there usually are, MOODS=cross,sad only for these.
"""

import difflib
import hashlib
import json
import os
import pathlib
import re
import subprocess
import sys
import time
import unicodedata

import numpy as np
import soundfile as sf

import cast

RATE = 24000
HERE = pathlib.Path(__file__).parent
SAMPLES = HERE / "samples"
LANGUAGES = {"it": "Italian", "en": "English"}
MODELS = {
    "design": "Qwen3-TTS-12Hz-1.7B-VoiceDesign-8bit",
    "base": "Qwen3-TTS-12Hz-1.7B-Base-8bit",
    "whisper": "whisper-large-v3-turbo-4bit",
}
CANDIDATES = int(os.environ.get("CANDIDATES", 6))
MOODS = os.environ["MOODS"].split(",") if "MOODS" in os.environ else list(cast.MOODS)
TAKES = 2
MOST_TAKES = 6
GOOD = 0.95
# Below this, a take sounds like somebody else. Strangers are at -0.16 as a rule, the character itself at 0.6
ITSELF = 0.42
BATCH = 8


def voice_of(line) -> str:
    return f"{line['persona']}.{line['language']}"


def spoken(line) -> str:
    """The line as the model gets it: plain quotes, no shouting in capitals."""
    text = cast.SPOKEN.get(voice_of(line), {}).get(line["text"], line["text"])
    text = text.replace("’", "'").replace("…", "...")
    return re.sub(r"\b[A-ZÀ-Ù]{2,}\b", lambda m: m.group().capitalize(), text)


def number(*parts) -> int:
    return int(hashlib.sha256("|".join(map(str, parts)).encode()).hexdigest()[:8], 16)


def take_file(work, line, take) -> pathlib.Path:
    name = hashlib.sha256(line["text"].encode()).hexdigest()[:10]
    return work / "takes" / voice_of(line) / f"{name}.{take}.wav"


def note_name(line, take) -> str:
    return "/".join(take_file(pathlib.Path(), line, take).parts)


def load_notes(work, file) -> dict:
    """Notes on takes, without those that have been deleted or made again since."""
    path = work / file
    notes = json.loads(path.read_text()) if path.exists() else {}
    return {name: note for name, note in notes.items()
            if (work / name).exists() and abs((work / name).stat().st_mtime - note["at"]) < 0.01}


def load_heard(work) -> dict:
    """What the recogniser heard in the takes, and how much they sound like the character."""
    match = load_notes(work, "match.json")
    return {name: {**note, "self": match.get(name, {}).get("self", 1)} for name, note in load_notes(work, "heard.json").items()}


def load_lines(work, who):
    return [line for line in json.loads((work / "lines.json").read_text()) if line["persona"] in who]


# -- measuring ---------------------------------------------------------------


def frames(audio, size=1024, hop=256):
    if len(audio) < size:
        audio = np.pad(audio, (0, size - len(audio)))
    return np.lib.stride_tricks.sliding_window_view(audio, size)[::hop]


def pitch(audio):
    """Median pitch in Hz of the voiced parts, and its range in semitones (10 to 90 %)."""
    cut = frames(audio.astype(np.float64))
    level = np.sqrt((cut**2).mean(1))
    found = []
    for frame in cut[level > level.max() * 0.15]:
        frame = frame - frame.mean()
        spectrum = np.abs(np.fft.rfft(frame * np.hanning(1024), 4096)) ** 2
        lags = np.fft.irfft(spectrum)
        # Only peaks: the slope that falls from zero is high as well, above all in a deep voice.
        # The first of the good ones: the later ones are its multiples
        low, high = RATE // 900, RATE // 60
        inside = lags[low:high]
        peaks = low + np.nonzero((inside > lags[low - 1 : high - 1]) & (inside >= lags[low + 1 : high + 1]))[0]
        if len(peaks) and lags[peaks].max() > 0.4 * lags[0]:
            found.append(RATE / peaks[lags[peaks] > 0.85 * lags[peaks].max()][0])
    if len(found) < 5:
        return 0.0, 0.0
    low, mid, high = np.percentile(found, [10, 50, 90])
    return float(mid), float(12 * np.log2(high / low))


def trim(audio, below=38, before=0.03, after=0.09):
    """Without the silence around it."""
    level = np.sqrt((frames(audio, 480, 120) ** 2).mean(1))
    loud = np.nonzero(level > level.max() * 10 ** (-below / 20))[0]
    start = max(0, int(loud[0] * 120 - before * RATE))
    end = min(len(audio), int(loud[-1] * 120 + 480 + after * RATE))
    cut = audio[start:end].copy()
    fade_in, fade_out = min(len(cut) // 4, int(0.008 * RATE)), min(len(cut) // 4, int(0.05 * RATE))
    cut[:fade_in] *= np.linspace(0, 1, fade_in)
    cut[-fade_out:] *= np.linspace(1, 0, fade_out)
    return cut


def plain(text: str) -> str:
    """Only the sound of it: no accents, marks or drawn-out letters."""
    text = "".join(c for c in unicodedata.normalize("NFD", text.lower()) if not unicodedata.combining(c))
    return re.sub(r"(.)\1+", r"\1", re.sub(r"[^a-z0-9]", "", text))


def likeness(said: str, heard: str) -> float:
    a, b = plain(said), plain(heard)
    return difflib.SequenceMatcher(None, a, b, autojunk=False).ratio() if a and b else 0.0


# -- the steps ----------------------------------------------------------------


def model_of(work, kind, lazy=False):
    import mlx.core as mx
    from mlx_audio.tts.utils import load_model

    # Buffers of every size would pile up otherwise, until the computer runs out of memory
    mx.set_cache_limit(512 * 1024 * 1024)
    return load_model(str(work / "models" / MODELS[kind]), lazy=lazy)


def samples(work, who):
    import mlx.core as mx

    model = model_of(work, "design")
    folder = work / "samples"
    folder.mkdir(exist_ok=True)
    for language, name in LANGUAGES.items():
        jobs = [(p, m, k) for p in who for m in MOODS for k in range(CANDIDATES)]
        jobs = [job for job in jobs if not (folder / "{}.{}.{}.{}.wav".format(job[0], language, *job[1:])).exists()]
        for i in range(0, len(jobs), BATCH):
            part, began, total = jobs[i : i + BATCH], time.time(), 0.0
            mx.random.seed(number(language, *part[0]))
            for result in model.batch_generate(
                texts=[cast.SAMPLES[language][m] for _, m, _ in part],
                instructs=[f"{cast.VOICES[p]} {cast.MOODS[m]}" for p, m, _ in part],
                lang_code=name,
                max_tokens=180,
            ):
                p, m, k = part[result.sequence_idx]
                audio = np.array(result.audio)
                total += len(audio) / RATE
                sf.write(folder / f"{p}.{language}.{m}.{k}.wav", audio, RATE)
            print(f"{language} {i + len(part)}/{len(jobs)}: {total:.0f} s in {time.time() - began:.0f} s, {mx.get_active_memory() / 1e9:.1f} GB", flush=True)


def lines(work, who):
    import mlx.core as mx

    heard = load_heard(work)
    groups: dict[tuple, list] = {}
    for line in load_lines(work, who):
        there = [take for take in range(MOST_TAKES) if take_file(work, line, take).exists()]
        notes = [heard.get(note_name(line, take)) for take in there]
        wanted = TAKES
        if len(there) >= TAKES and all(notes) and max(score(line, note) for note in notes) < GOOD:
            wanted = min(MOST_TAKES, len(there) + 2)
        for take in [take for take in range(MOST_TAKES) if take not in there][: max(0, wanted - len(there))]:
            key = (line["persona"], line["language"], cast.mood_of(line["persona"], line["cue"]))
            groups.setdefault(key, []).append((line, take))
    if not groups:
        return
    model = model_of(work, "base")
    for (persona, language, mood), jobs in groups.items():
        mood = cast.SAMPLE_INSTEAD.get((persona, language, mood), mood)
        sample = str(SAMPLES / f"{persona}.{language}.{mood}.flac")
        # Of about the same length together: a batch takes as long as its longest line
        jobs.sort(key=lambda job: len(job[0]["text"]))
        began, total = time.time(), 0.0
        for i in range(0, len(jobs), BATCH):
            part = jobs[i : i + BATCH]
            # Never the same twice: a take that was deleted should not come back
            mx.random.seed(time.time_ns() % 2**32)
            longest = max(len(line["text"]) for line, _ in part)
            for result in model.batch_generate(
                texts=[spoken(line) for line, _ in part],
                ref_audios=[sample] * len(part),
                ref_texts=[cast.SAMPLES[language][mood]] * len(part),
                lang_code=LANGUAGES[language],
                max_tokens=30 + 3 * longest,
            ):
                line, take = part[result.sequence_idx]
                audio = np.array(result.audio)
                total += len(audio) / RATE
                path = take_file(work, line, take)
                path.parent.mkdir(parents=True, exist_ok=True)
                sf.write(path, audio, RATE)
        print(f"{persona} {language} {mood}: {len(jobs)} takes, {total:.0f} s in {time.time() - began:.0f} s", flush=True)


def match(work, who):
    import mlx.core as mx

    # Lazy: only the small part that takes voiceprints is loaded
    model = model_of(work, "base", lazy=True)

    def voiceprint(audio):
        return np.array(model.extract_speaker_embedding(mx.array(audio))).reshape(-1)

    prints = {path.stem: voiceprint(sf.read(path, dtype="float32")[0]) for path in sorted(SAMPLES.glob("*.flac"))}
    # What all voices have in common says nothing about who it is
    common = np.mean(list(prints.values()), 0)
    unit = lambda vector: vector / np.linalg.norm(vector)
    notes = load_notes(work, "match.json")
    for persona in who:
        itself = unit(np.mean([unit(v - common) for name, v in prints.items() if name.startswith(f"{persona}.")], 0))
        found = []
        for line in load_lines(work, [persona]):
            for take in range(MOST_TAKES):
                path, name = take_file(work, line, take), note_name(line, take)
                if path.exists() and name not in notes:
                    alike = float(unit(voiceprint(trim(sf.read(path, dtype="float32")[0])) - common) @ itself)
                    notes[name] = {"at": round(path.stat().st_mtime, 3), "self": round(alike, 3)}
                    found.append(alike)
        (work / "match.json").write_text(json.dumps(notes, indent=1))
        if found:
            print(f"{persona}: {len(found)} takes, {np.median(found):.2f} like itself as a rule, {sum(a < ITSELF for a in found)} like somebody else", flush=True)


def proof(work, who):
    import mlx.core as mx
    from mlx_audio.stt.utils import load_model
    from scipy.signal import resample_poly

    mx.set_cache_limit(512 * 1024 * 1024)
    model = load_model(str(work / "models" / MODELS["whisper"]))
    notes = work / "heard.json"
    heard, alike = load_heard(work), load_notes(work, "match.json")
    began, count = time.time(), 0
    for line in load_lines(work, who):
        # Those that sound most like the character first
        for take in sorted(range(MOST_TAKES), key=lambda take: -min(ITSELF, alike.get(note_name(line, take), {}).get("self", 1))):
            path = take_file(work, line, take)
            key = note_name(line, take)
            # One good take is enough
            if any(score(line, heard[name]) >= GOOD for name in (note_name(line, k) for k in range(MOST_TAKES)) if name in heard):
                break
            if not path.exists() or key in heard:
                continue
            audio, _ = sf.read(path, dtype="float32")
            result = model.generate(resample_poly(audio, 2, 3).astype(np.float32), language=line["language"], temperature=0.0,
                                    condition_on_previous_text=False, return_timestamps=False)
            tone, span = pitch(audio)
            heard[key] = {"at": round(path.stat().st_mtime, 3), "text": result.text.strip(), "pitch": round(tone), "span": round(span, 1),
                          "sec": round(len(trim(audio)) / RATE, 2), "self": alike.get(key, {}).get("self", 1)}
            count += 1
            if count % 50 == 0:
                notes.write_text(json.dumps(heard, indent=1, ensure_ascii=False))
                print(f"{count} takes in {time.time() - began:.0f} s", flush=True)
    notes.write_text(json.dumps(heard, indent=1, ensure_ascii=False))


def voiceprints(work):
    """Who is heard in each candidate: {(persona, language, mood, k): (print, pitch, span, seconds)}."""
    import mlx.core as mx

    notes = work / "prints.npz"
    known = dict(np.load(notes)) if notes.exists() else {}
    paths = {path.stem: path for path in sorted((work / "samples").glob("*.wav"))}
    # With the time in it: a sample made again is another voice under the same name
    stamp = {name: f"{name}@{path.stat().st_mtime_ns}" for name, path in paths.items()}
    fresh = [name for name in paths if stamp[name] not in known]
    if fresh:
        model = model_of(work, "base")
        for name in fresh:
            audio = trim(sf.read(paths[name], dtype="float32")[0])
            vector = np.array(model.extract_speaker_embedding(mx.array(audio))).reshape(-1)
            known[stamp[name]] = np.concatenate([vector, [*pitch(audio), len(audio) / RATE]])
        np.savez(notes, **known)
    names = list(paths)
    prints = np.array([known[stamp[name]] for name in names])
    vectors = prints[:, :-3]
    # What all voices have in common says nothing about who it is
    vectors = vectors - vectors.mean(0)
    vectors /= np.linalg.norm(vectors, axis=1, keepdims=True)
    return {tuple(name.split(".")): (vector, *row[-3:]) for name, vector, row in zip(names, vectors, prints)}


def choose(work, who):
    """One candidate per mood, so that all moods and both languages sound like one person."""
    SAMPLES.mkdir(exist_ok=True)
    everybody = voiceprints(work)
    for persona in who:
        # Not the runaway ones, nor those broken off
        mine = {key[1:]: value for key, value in everybody.items() if key[0] == persona and 2 < value[3] < 11}
        low, high = cast.PITCH[persona]

        def fitness(key) -> float:
            vector, tone, _, _ = mine[key]
            astray = max(0.0, 12 * np.log2(low / max(tone, 1)), 12 * np.log2(max(tone, 1) / high))
            return float(vector @ centre) - 0.04 * astray

        # Start from the candidate that is closest to everybody, then let each slot settle
        slots = sorted({key[:2] for key in mine})
        centre = sum(value[0] for value in mine.values())
        for _ in range(12):
            centre = centre / np.linalg.norm(centre)
            picks = {slot: max((key for key in mine if key[:2] == slot), key=fitness) for slot in slots}
            centre = sum(mine[key][0] for key in picks.values())
        centre = centre / np.linalg.norm(centre)
        strangers = [value[0] @ centre for key, value in everybody.items() if key[0] != persona]
        print(f"{persona}: " + (f"a stranger is like it {np.percentile(strangers, 95):.2f} at most (95 %)" if strangers else "nobody to compare with"))
        for (language, mood), key in picks.items():
            audio, _ = sf.read(work / "samples" / "{}.{}.{}.{}.wav".format(persona, *key), dtype="float32")
            cut = trim(audio, after=0.2)
            path = SAMPLES / f"{persona}.{language}.{mood}.flac"
            before = path.read_bytes() if path.exists() else None
            sf.write(path, cut / np.abs(cut).max() * 0.8, RATE)
            takes = work / "takes" / f"{persona}.{language}"
            if before not in (None, path.read_bytes()) and takes.exists():
                aside = takes.with_name(f"{takes.name}.old-{time.time_ns()}")
                takes.rename(aside)
                print(f"   the voice has changed: its lines have to be recorded again, the old ones are in {aside.name}")
            vector, tone, span, seconds = mine[key]
            print(f"   {language} {mood:6} #{key[2]}  like the others {vector @ centre:.2f}  {tone:4.0f} Hz  {span:4.1f} st  {seconds:.1f} s")


def score(line, note) -> float:
    """How good a take is: understood, in character, and neither rushed nor dragging."""
    like = likeness(spoken(line), note["text"])
    usual = 0.35 + len(plain(line["text"])) / cast.LETTERS_PER_SECOND[line["persona"]]
    haste = abs(np.log(max(note["sec"], 0.05) / usual))
    return like - 0.25 * max(0.0, haste - 0.25) - max(0.0, ITSELF - note["self"])


def best_takes(work, who):
    heard = load_heard(work)
    for line in load_lines(work, who):
        notes = []
        for take in range(MOST_TAKES):
            path = take_file(work, line, take)
            note = heard.get(note_name(line, take))
            if note:
                notes.append((score(line, note), take, path, note))
        chosen = cast.TAKE.get(voice_of(line), {}).get(line["text"])
        if chosen is not None:
            path = take_file(work, line, chosen)
            if not path.exists():
                raise SystemExit(f'TAKE: {voice_of(line)} "{line["text"]}" has no take {chosen}')
            yield line, (1.0, chosen, path, heard.get(note_name(line, chosen))), notes
        elif notes:
            # Of two that are equally good, the one that is more in character
            yield line, max(notes, key=lambda n: n[0] + 0.1 * min(0.6, n[3]["self"])), notes


def loudness(audio) -> float:
    """Of the parts with speech in them, in dB, weighted roughly as the ear does."""
    from scipy.signal import butter, sosfilt

    weighted = sosfilt(butter(2, 140, "high", fs=RATE, output="sos"), audio)
    power = (frames(weighted, 960, 240) ** 2).mean(1)
    return float(10 * np.log10(power[power > power.max() * 0.03].mean() + 1e-12))


def through(chain, audio):
    """What an ffmpeg filter makes of it."""
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-", "-filter_complex", chain,
         "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-"],
        input=audio.astype(np.float32).tobytes(), capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32)


def finish(audio, persona, louder=0.0):
    """The character's own colour, the same loudness for all (`louder`: dB more than that), and no peaks."""
    audio = trim(audio)
    if cast.COLOUR.get(persona):
        audio = through(cast.COLOUR[persona], np.pad(audio / np.abs(audio).max() * 0.7, (0, int(0.12 * RATE))))
        audio = trim(audio, below=44, after=0.12)
    audio = audio * 10 ** ((-20 + louder - loudness(audio)) / 20)
    return through("alimiter=limit=0.84:attack=2:release=40:level=false:latency=true", audio)


def master(work, who):
    folders = {}
    for line, (_, _, path, _), _ in best_takes(work, who):
        folder = work / "master" / f"{line['persona']}.{line['language']}"
        folder.mkdir(parents=True, exist_ok=True)
        clips = folders.setdefault(folder, [])
        audio, _ = sf.read(path, dtype="float32")
        name = f"{len(clips):03}.wav"
        sf.write(folder / name, finish(audio, line["persona"], cast.LOUDER.get(cast.mood_of(line["persona"], line["cue"]), 0)), RATE, subtype="PCM_16")
        clips.append({"file": name, "text": line["text"]})
    for folder, clips in folders.items():
        (folder / "index.json").write_text(json.dumps({"made": "Qwen3-TTS 1.7B", "clips": clips}, indent=1, ensure_ascii=False))
        print(folder.name, len(clips))


def report(work, who):
    doubtful, scores = [], {}
    for line, (points, take, _, note), notes in best_takes(work, who):
        if not note:
            continue
        scores.setdefault((line["persona"], line["language"]), []).append((points, note["sec"], note["pitch"]))
        if points < 0.8:
            doubtful.append((points, line, take, note, [n[3]["text"] for n in notes]))
    for (persona, language), values in scores.items():
        points, seconds, tone = np.array(values).T
        print(f"{persona:11} {language}  {len(values)} lines  {points.mean():.2f} on average  {(points < 0.8).sum():2} doubtful  "
              f"{seconds.sum():.0f} s  {np.median(tone[tone > 0]):.0f} Hz")
    for points, line, take, note, others in sorted(doubtful, key=lambda d: d[0]):
        print(f"{points:.2f} {line['persona']} {line['language']} {line['cue']}: \"{line['text']}\" #{take} {note['sec']} s, heard {others}")


if __name__ == "__main__":
    step, folder = sys.argv[1], pathlib.Path(sys.argv[2])
    chosen = sys.argv[3].split(",") if len(sys.argv) > 3 else list(cast.VOICES)
    globals()[step](folder, chosen)
