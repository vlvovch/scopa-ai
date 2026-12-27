"""
Makes a kit of card sounds as WAV files, and measures them. build.ts calls it
and packs the result; on its own:

  python3 scripts/sounds/make.py a|b <folder> [cloth,wood,stone]
"""

import json
import sys
import wave
from pathlib import Path

import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))

import modelled  # noqa: E402
import recorded  # noqa: E402
from dsp import RATE, matched, tame  # noqa: E402

KITS = {'a': recorded, 'b': modelled}
SURFACES = ('cloth', 'wood', 'stone')
# How many of each. Cards come down most often, so those have the most.
VARIANTS = {'flick': 6, 'land': 6, 'smack': 4, 'join': 5, 'rub': 2, 'packet': 4, 'square': 3, 'coin': 4, 'broom': 3}
ON_SURFACE = ('land', 'smack', 'rub')
# A peak may stick out so many times over the loudness of its sound: more for short ones
PEAKS = {'flick': 6, 'land': 6.5, 'smack': 5.8, 'join': 5, 'rub': 3.5, 'packet': 7, 'square': 7, 'coin': 7, 'broom': 5}


def make_kit(kit, surfaces=SURFACES):
    """{ 'land.cloth': [(samples, at), ...], ... }, all equally loud."""
    sounds = {}
    for name, count in VARIANTS.items():
        for surface in surfaces if name in ON_SURFACE else (None,):
            made = [KITS[kit].make(name, i, surface) for i in range(count)]
            clips = [matched(tame(x, PEAKS[name])) for x, _ in made]
            sounds[f'{name}.{surface}' if surface else name] = [(x, at) for x, (_, at) in zip(clips, made)]
    return sounds


def write_wav(path, x):
    with wave.open(str(path), 'wb') as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(RATE)
        f.writeframes((np.clip(x, -1, 1) * 32767).round().astype('<i2').tobytes())


def main():
    kit, folder = sys.argv[1], Path(sys.argv[2])
    surfaces = sys.argv[3].split(',') if len(sys.argv) > 3 else SURFACES
    folder.mkdir(parents=True, exist_ok=True)
    index = {}
    for key, clips in make_kit(kit, surfaces).items():
        index[key] = []
        for i, (x, at) in enumerate(clips):
            file = f'{key}.{i}.wav'
            write_wav(folder / file, x)
            index[key].append({'file': file, 'at': round(float(at), 4)})
    (folder / 'index.json').write_text(json.dumps({'made': KITS[kit].MADE, 'sounds': index}, indent=1))


if __name__ == '__main__':
    main()
