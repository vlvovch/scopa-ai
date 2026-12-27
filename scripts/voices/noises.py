"""Records the sounds without words (src/table3d/director/noises.ts): laughs, groans, hums. See README.md.

    noises.py takes  <work> [persona,...]   a dozen takes of every sound in the voice of the samples (Base model)
    noises.py design <work> [persona,...]   a few more, made up from the description of the voice (VoiceDesign model)
    noises.py rank   <work> [persona,...]   measures them and prints the best, and draws them if Pillow is there
    noises.py master <work> [persona,...]   the chosen ones: cut, coloured, evenly loud -> <work>/noises/master

A speech model reads aloud. Asked for "Ha ha ha!" it laughs in one take, reads three syllables in
the next, and in a third it says a name: hence the many takes, and `rank`, which knows what a laugh
or a groan has to look like. The best is taken unless <work>/noises/chosen.json names another one:
{"furbo": {"heh": ["design0.en.0", 0.3, 1.5], "argh": "base1.it.2"}}, with the seconds to cut out of it,
or just the name; {"en": ..., "it": ...} where the languages do not make the same sound (ow, ahi).
"""

import json
import pathlib
import sys
import time

import numpy as np
import soundfile as sf

import cast
from render import RATE, SAMPLES, finish, frames, loudness, model_of, through

HOP = RATE // 100
LANGUAGES = {"en": "English", "it": "Italian"}
TAKES = 3
BATCH = 10
SHOWN = 6
# Seconds: 0.02 and 0.04
FADE_IN, FADE_OUT = np.linspace(0, 1, RATE // 50), np.linspace(1, 0, RATE // 25)

# dB against a line. A sigh as loud as a sentence is no sigh
LOUDNESS = {"laugh": 1, "chuckle": -0.5, "groan": 1.5, "sigh": -3, "relief": -1, "hum": -2, "snort": -1, "yelp": 0.5, "ooh": 0, "cough": -2.5, "hiss": -5}


# -- recording -----------------------------------------------------------------


def takes(work, who, how="base"):
    import mlx.core as mx

    model = model_of(work, how)
    for persona in who:
        folder = work / "noises" / persona
        folder.mkdir(parents=True, exist_ok=True)
        groups: dict[tuple, list] = {}
        for noise, (_, spellings, moods, manner) in cast.NOISES[persona].items():
            for l, language in enumerate(LANGUAGES):
                for s, spelling in enumerate(spellings):
                    # Both spellings with both samples
                    mood = moods[(s + l) % len(moods)] if how == "base" else None
                    groups.setdefault((language, mood), []).extend([(noise, f"{how}{s}.{language}", spelling, manner)] * (TAKES if how == "base" else 1))
        began, made = time.time(), 0
        for (language, mood), jobs in groups.items():
            sample = cast.SAMPLE_INSTEAD.get((persona, language, mood), mood)
            for at in range(0, len(jobs), BATCH):
                part = jobs[at : at + BATCH]
                voice = (
                    {"instructs": [f"{cast.VOICES[persona]} {manner}" for *_, manner in part]} if how == "design" else
                    {"ref_audios": [str(SAMPLES / f"{persona}.{language}.{sample}.flac")] * len(part), "ref_texts": [cast.SAMPLES[language][sample]] * len(part)}
                )
                mx.random.seed(time.time_ns() % 2**32)
                # 42 tokens are 3.4 seconds: some never find an end
                for result in model.batch_generate(texts=[spelling for _, _, spelling, _ in part], lang_code=LANGUAGES[language], max_tokens=42, **voice):
                    noise, name, *_ = part[result.sequence_idx]
                    n = next(n for n in range(999) if not (folder / f"{noise}.{name}.{n}.wav").exists())
                    sf.write(folder / f"{noise}.{name}.{n}.wav", np.array(result.audio), RATE)
                    made += 1
        print(f"{persona}: {made} takes in {time.time() - began:.0f} s", flush=True)


# -- measuring -----------------------------------------------------------------


def level(audio):
    """dB, for every hundredth of a second."""
    return 10 * np.log10((frames(np.pad(audio, HOP), 2 * HOP, HOP) ** 2).mean(1) + 1e-10)


def ends(audio, below=38):
    """Where the sound begins and ends."""
    loud = np.nonzero(level(audio) > level(audio).max() - below)[0]
    return max(0, loud[0] * HOP - 3 * HOP), min(len(audio), (loud[-1] + 1) * HOP + 6 * HOP)


def tones(audio):
    """Hz for every hundredth of a second, 0 where there is no voice; and how clear it is, 0..1."""
    size = 1200
    cut = frames(np.pad(audio.astype(np.float64), size // 2), size, HOP)
    loud = np.sqrt((cut**2).mean(1))
    window = np.hanning(size)
    low, high = RATE // 700, RATE // 60
    lags_of = lambda frame: np.fft.irfft(np.abs(np.fft.rfft(frame, 4096)) ** 2)[: high + 2]
    fade = lags_of(window)
    hz, clear = np.zeros(len(cut)), np.zeros(len(cut))
    for i, frame in enumerate(cut):
        if loud[i] < loud.max() * 0.05:
            continue
        lags = lags_of((frame - frame.mean()) * window)
        lags = lags / lags[0] / np.maximum(fade / fade[0], 0.15)
        inside = lags[low:high]
        peaks = low + np.nonzero((inside > lags[low - 1 : high - 1]) & (inside >= lags[low + 1 : high + 1]))[0]
        if len(peaks) and lags[peaks].max() > 0.45:
            best = peaks[lags[peaks] > 0.88 * lags[peaks].max()][0]
            hz[i], clear[i] = RATE / best, min(1, lags[best])
    return hz, clear


def measure(audio) -> dict:
    from scipy.signal import butter, find_peaks, sosfiltfilt

    start, end = ends(audio)
    cut = audio[start:end]
    db, (hz, clear) = level(cut), tones(cut)
    count = min(len(db), len(hz))
    db, hz, clear = db[:count], hz[:count], clear[:count]
    top = db.max()
    voiced = (hz > 0) & (db > top - 25)
    tone = hz[voiced]
    semitones = lambda a, b: float(12 * np.log2(a / b))
    third = len(tone) // 3

    # Bursts: humps of loudness that stand out of the valleys beside them
    smooth = np.concatenate([[top - 60], np.convolve(np.pad(db, 2, mode="edge"), np.ones(5) / 5, "valid"), [top - 60]])
    peaks = [p for p in find_peaks(np.maximum(smooth, top - 40), prominence=5, distance=7)[0] if smooth[p] > top - 22]
    gaps = np.diff(peaks) / 100
    # A rough voice trembles 25 to 110 times a second
    band = lambda kind, cut_off, data: sosfiltfilt(butter(2, cut_off, kind, fs=RATE, output="sos"), data)
    envelope = band("low", 160, np.abs(cut.astype(np.float64)))
    slow, fast = band("low", 20, envelope), band("band", [25, 110], envelope)
    loud = slow > slow.max() * 0.25
    power = (np.abs(np.fft.rfft(frames(cut) * np.hanning(1024))) ** 2).sum(0)
    at = np.fft.rfftfreq(1024, 1 / RATE)
    jumps = np.abs(np.diff(cut, 2))
    return {
        "sec": len(cut) / RATE,
        "bursts": len(peaks),
        "rate": float(1 / np.median(gaps)) if len(gaps) else 0.0,
        "voiced": float(voiced.sum() / max(1, (db > top - 25).sum())),
        "hz": float(np.median(tone)) if len(tone) > 4 else 0.0,
        "fall": semitones(np.median(tone[-third:]), np.median(tone[:third])) if third > 2 else 0.0,
        "span": semitones(*np.percentile(tone, [90, 10])) if third > 2 else 0.0,
        "clear": float(np.median(clear[voiced])) if voiced.any() else 0.0,
        "rough": float(np.sqrt((fast[loud] ** 2).mean()) / slow[loud].mean()),
        "centre": float((power * at).sum() / power.sum()),
        "hiss": float(10 * np.log10(power[at > 3000].sum() / power[at < 1500].sum())),
        # Stopped in the middle of the sound?
        "end": float(level(audio)[-2] - level(audio).max()),
        "click": float(jumps.max() / (np.percentile(jumps, 99) + 1e-9)),
    }


# What makes a laugh a laugh: (from, to, how quickly it stops being one beyond that)
KINDS = {
    "laugh": {"bursts": (3, 7, 1.2), "rate": (3.6, 6.2, 0.9), "sec": (0.6, 1.5, 0.45), "fall": (-14, 1, 5)},
    "groan": {"bursts": (1, 1, 1), "sec": (0.55, 1.4, 0.3), "fall": (-20, -2, 4), "rough": (0.05, 0.6, 0.06)},
    "sigh": {"bursts": (1, 1, 1.2), "sec": (0.5, 1.4, 0.3), "fall": (-20, -2, 4), "voiced": (0, 0.9, 0.3)},
    "relief": {"bursts": (1, 1, 1.2), "sec": (0.5, 1.4, 0.3), "fall": (-20, -2, 4), "voiced": (0, 0.85, 0.3)},
    "hum": {"sec": (0.4, 1.4, 0.3), "centre": (0, 480, 250), "clear": (0.85, 1, 0.1)},
    "snort": {"bursts": (1, 1, 1.2), "sec": (0.25, 0.8, 0.25)},
    "yelp": {"bursts": (1, 1, 1.2), "sec": (0.25, 0.8, 0.25)},
    "ooh": {"sec": (0.4, 1.4, 0.3), "span": (3, 14, 5)},
    "cough": {"bursts": (2, 3, 1), "sec": (0.3, 1.1, 0.3)},
    "hiss": {"sec": (0.5, 1.4, 0.3), "voiced": (0, 0.1, 0.2), "hiss": (5, 90, 8)},
}
KINDS["chuckle"] = KINDS["laugh"]
# Laughing and shrieking, a voice goes up
HIGHER = {"laugh": 0.6, "yelp": 0.6, "ooh": 0.6}


def rate(kind, persona, found) -> float:
    """0..1: how good a take is."""
    def within(x, low, high, soft):
        return float(np.exp(-((max(low - x, 0, x - high) / soft) ** 2)))

    marks = [within(found[what], *limits) for what, limits in KINDS[kind].items()]
    marks += [1 if found["end"] < -30 else 0.4, within(found["click"], 0, 4.5, 2)]
    if found["hz"] and kind != "hiss":
        low, high = np.log2(cast.PITCH[persona])
        marks.append(0.4 + 0.6 * within(np.log2(found["hz"]), low - 0.15, high + HIGHER.get(kind, 0.25), 0.35))
    return float(np.prod(marks))


def ranked(work, persona, noise):
    kind = cast.NOISES[persona][noise][0]
    rows = []
    for path in sorted((work / "noises" / persona).glob(f"{noise}.*.wav")):
        audio, _ = sf.read(path, dtype="float32")
        if len(audio) > RATE // 10 and np.abs(audio).max() > 1e-3:
            found = measure(audio)
            rows.append((rate(kind, persona, found), path, found))
    return sorted(rows, key=lambda row: -row[0])


def rank(work, who):
    for persona in who:
        best = []
        for noise in cast.NOISES[persona]:
            rows = ranked(work, persona, noise)
            print(f"{persona} {noise}: {len(rows)} takes, {sum(mark > 0.5 for mark, *_ in rows)} of them good")
            for mark, path, found in rows[:SHOWN]:
                print(f"  {mark:.2f} {path.stem[len(noise) + 1:]:15}", " ".join(f"{key}={value:.2f}" for key, value in found.items()))
            best += [(path, f"{mark:.2f}") for mark, path, _ in rows[:SHOWN]]
        draw(best, work / "noises" / f"{persona}.png")


def draw(rows, file):
    """Spectrograms up to 5 kHz: the bursts of a laugh, the fall of a groan and a word that slipped in are easy to see."""
    try:
        from PIL import Image, ImageDraw
    except ImportError:
        return
    wide, high = 260, 150
    page = Image.new("RGB", (SHOWN * wide, -(-len(rows) // SHOWN) * high))
    pen = ImageDraw.Draw(page)
    for i, (path, note) in enumerate(rows):
        audio, _ = sf.read(path, dtype="float32")
        start, end = ends(audio)
        cut = audio[start : min(end, start + 2 * RATE)]
        spectrum = 20 * np.log10(np.abs(np.fft.rfft(frames(cut, 1024, 192) * np.hanning(1024)))[:, 1:215] + 1e-4)
        picture = np.clip((spectrum - spectrum.max() + 60) / 60 * 255, 0, 255).astype(np.uint8).T[::-1]
        x, y = i % SHOWN * wide, i // SHOWN * high
        page.paste(Image.fromarray(picture).resize((max(2, int(len(cut) / RATE / 2 * (wide - 6))), high - 20)), (x, y + 16))
        pen.text((x, y + 2), f"{path.stem} {note}", fill=(255, 230, 140))
    page.save(file)
    print(file)


# -- finishing -----------------------------------------------------------------


def part(audio, start, end):
    """Cut out of a take: whatever went on there must not begin or end with a tick."""
    audio = audio[int(start * RATE) : int(end * RATE)].copy()
    audio[: len(FADE_IN)] *= FADE_IN
    audio[-len(FADE_OUT) :] *= FADE_OUT
    return audio


def for_phones(audio):
    """The loudspeaker of a phone has next to nothing below 500 Hz, and a hum has next to nothing above it: it gets more of that."""
    from scipy.signal import butter, sosfilt

    lost = loudness(audio) - loudness(sosfilt(butter(2, 550, "high", fs=RATE, output="sos"), audio))
    return through(f"highshelf=f=500:t=q:w=0.7:g={min(9, max(0, lost - 5)):.1f}", audio)


def master(work, who):
    as_list = lambda choice: [choice] if isinstance(choice, str) else choice
    choices = work / "noises" / "chosen.json"
    chosen = json.loads(choices.read_text()) if choices.exists() else {}
    out = work / "noises" / "master"
    texts = json.loads((work / "noises.json").read_text())
    for persona in who:
        audio_of = {}
        for noise, (kind, *_) in cast.NOISES[persona].items():
            choice = chosen.get(persona, {}).get(noise) or ranked(work, persona, noise)[0][1].stem[len(noise) + 1 :]
            for language in LANGUAGES:
                name, *cut = as_list(choice[language] if isinstance(choice, dict) else choice)
                audio, _ = sf.read(work / "noises" / persona / f"{noise}.{name}.wav", dtype="float32")
                audio_of[noise, language] = finish(for_phones(part(audio, *cut) if cut else audio), persona, LOUDNESS[kind])
        for language in LANGUAGES:
            folder = out / f"{persona}.{language}"
            folder.mkdir(parents=True, exist_ok=True)
            clips = []
            for noise in [noise for noise in texts if noise["persona"] == persona]:
                sf.write(folder / f"{noise['id']}.wav", audio_of[noise["id"], language], RATE, subtype="PCM_16")
                clips.append({"file": f"{noise['id']}.wav", "text": noise["text"][language]})
            (folder / "index.json").write_text(json.dumps({"made": "Qwen3-TTS 1.7B", "clips": clips}, indent=1, ensure_ascii=False))
        print(persona, ", ".join(f"{noise} {len(audio) / RATE:.2f} s" for (noise, language), audio in audio_of.items() if language == "en"))


if __name__ == "__main__":
    step, work = sys.argv[1], pathlib.Path(sys.argv[2]).expanduser().resolve()
    who = sys.argv[3].split(",") if len(sys.argv) > 3 else list(cast.NOISES)
    {"takes": takes, "design": lambda work, who: takes(work, who, "design"), "rank": rank, "master": master}[step](work, who)
