"""
A soundtrack for a film of the 3D table: what was heard, laid out in time.

  python3 scripts/sounds/render.py <kit> <heard.json> <out.wav> [--seconds=12] [--room=osteria] [--echo=0.45] [--gain=1]

<kit> is a folder of WAV files with its index.json (build.ts --listen=<folder>,
or make.py). <heard.json> is a list of what CardSounds hands to
`__cardSounds` (HeardSound in src/table3d/sound/CardSounds.ts):

  { "t": 1.25, "name": "land", "surface": "cloth", "gain": 0.6, "pan": -0.2, "rate": 1, "duration": 0.12 }

`t` is when it touches; what is heard of it before that begins earlier (`from`
says when, if it had to begin late). `rub` goes on for `duration`; with a
"shape" of [second, gain, Hz] it gets louder and brighter as the card moves.
Everything but `t` and `name` may be left out. The rest is as in the engine: an
equal power panner, and a trace of the room.
"""

import json
import re
import sys
import wave
from pathlib import Path

import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))

from dsp import RATE, convolve, n, resample, rng  # noqa: E402
from measure import read_wav  # noqa: E402

ROOM = Path(__file__).resolve().parents[2] / 'src' / 'table3d' / 'speech' / 'room.ts'


def load(folder):
    index = json.loads((Path(folder) / 'index.json').read_text())
    return {key: [(read_wav(Path(folder) / c['file']), c['at']) for c in clips] for key, clips in index['sounds'].items()}


def variants(kit, name, surface):
    for key in (name, f'{name}.{surface}', f'{name}.cloth'):
        if key in kit:
            return kit[key]
    raise KeyError(f'no sound {name}')


def settle(targets, seconds, constant):
    """A value that follows its targets [(second, value)] as Web Audio's setTargetAtTime does."""
    out, value, k, i = np.empty(n(seconds)), 0.0, 1 - np.exp(-1 / (constant * RATE)), 0
    aim = targets[0][1]
    for j in range(len(out)):
        while i < len(targets) and targets[i][0] * RATE <= j:
            aim = targets[i][1]
            i += 1
        value += k * (aim - value)
        out[j] = value
    return out


def friction(random, clip, rate, seconds, gain, shape):
    x, _ = clip
    m = n(seconds + 0.12)
    turns = int(np.ceil((m * rate + 8) / len(x))) + 1
    x = resample(np.roll(np.tile(x, turns), -random.integers(len(x))), rate)[:m]
    shape = shape or [[0, gain, 6500]]
    if any(hz < 20000 for _, _, hz in shape):
        # One pole twice: near enough to the engine's low pass
        hz = np.interp(np.arange(m) / RATE, [s[0] for s in shape], [s[2] for s in shape])
        for _ in range(2):
            low, k = 0.0, 1 - np.exp(-2 * np.pi * hz * 1.55 / RATE)
            for j in range(m):
                low += k[j] * (x[j] - low)
                x[j] = low
    return x * settle([(s, g) for s, g, _ in shape] + [(seconds, 0.0)], m / RATE, 0.015)[:m]


def echo(x, room, share):
    """As speech/room.ts makes it: noise that dies away, for each ear its own."""
    line = re.search(room + r': \{ wet: ([\d.]+), length: ([\d.]+), after: ([\d.]+), bright: ([\d.]+) \}', ROOM.read_text())
    if not line:
        raise SystemExit(f'no room {room} in {ROOM}')
    wet, length, after, bright = map(float, line.groups())
    out = x.copy()
    for ear in range(2):
        t = np.arange(n(length)) / RATE / length
        fading = 10 ** (-3 * t)
        noise = rng('room', ear).uniform(-1, 1, len(t))
        k = 1 - np.exp(-2 * np.pi * bright / RATE)
        dull, low = np.empty(len(t)), 0.0
        for i, v in enumerate(noise):
            low += k * (v - low)
            dull[i] = low
        response = np.concatenate((np.zeros(n(after)), dull * fading / np.sqrt(np.sum((noise * fading) ** 2))))
        out[:, ear] += wet * share * convolve(x.mean(axis=1), response, len(x))
    return out


def soundtrack(kit, heard, seconds=None, room=None, share=0.45, seed=0):
    random = rng('soundtrack', seed)
    end = max((e['t'] + e.get('duration', 1.0) for e in heard), default=0) + 1
    out = np.zeros((n(seconds or end), 2))
    last = {}
    for event in sorted(heard, key=lambda e: e['t']):
        name, surface = event['name'], event.get('surface', 'cloth')
        gain, rate, x = event.get('gain', 1.0), event.get('rate', 1.0), (event.get('pan', 0.0) + 1) / 2
        clips = variants(kit, name, surface)
        # Any but the last one
        which = (last.get(name, -1) + 1 + random.integers(max(1, len(clips) - 1))) % len(clips)
        last[name] = which
        if name == 'rub':
            sound, begins = friction(random, clips[which], rate, event.get('duration', 0.5), gain, event.get('shape')), event['t']
        else:
            samples, at = clips[which]
            sound, begins = gain * resample(np.pad(samples, (0, 4)), rate), event['t'] - at / rate
            late = event.get('from', begins) - begins
            if late > 0.0005:
                sound, begins = sound[n(late):], begins + late
        if begins < 0:
            sound, begins = sound[n(-begins):], 0
        i = int(round(begins * RATE))
        m = min(len(sound), len(out) - i)
        if m > 0:
            # What is in the middle reaches each ear with `gain`
            out[i:i + m, 0] += np.sqrt(2) * np.cos(x * np.pi / 2) * sound[:m]
            out[i:i + m, 1] += np.sqrt(2) * np.sin(x * np.pi / 2) * sound[:m]
    return echo(out, room, share) if room else out


def write_stereo(path, x):
    over = np.abs(x).max()
    if over > 1:
        print(f'{path}: {20 * np.log10(over):.1f} dB over full scale, turned down')
        x = x / over
    with wave.open(str(path), 'wb') as f:
        f.setnchannels(2)
        f.setsampwidth(2)
        f.setframerate(RATE)
        f.writeframes((x * 32767).round().astype('<i2').tobytes())


def main():
    plain = [a for a in sys.argv[1:] if not a.startswith('--')]
    options = dict(a[2:].split('=', 1) for a in sys.argv[1:] if a.startswith('--'))
    if len(plain) != 3:
        raise SystemExit(__doc__)
    kit, heard, out = plain
    seconds = float(options['seconds']) if 'seconds' in options else None
    x = soundtrack(load(kit), json.loads(Path(heard).read_text()), seconds, options.get('room'), float(options.get('echo', 0.45)))
    write_stereo(out, x * float(options.get('gain', 1)))


if __name__ == '__main__':
    main()
