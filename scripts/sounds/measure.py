"""
Measures a folder of card sounds and names what is wrong with it. Nobody can
listen to numbers, but the usual faults show in them: a sound that comes late, a
click where it ends or loops, a boom, a hiss, one louder than the others.

  python3 scripts/sounds/measure.py <folder>
"""

import json
import sys
import wave
from pathlib import Path

import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))

from dsp import LOUD, RATE, loudness  # noqa: E402

BANDS = [(20, 120), (120, 300), (300, 800), (800, 2000), (2000, 5000), (5000, 10000), (10000, 22050)]


def read_wav(path):
    with wave.open(str(path)) as f:
        assert (f.getnchannels(), f.getsampwidth(), f.getframerate()) == (1, 2, RATE), path
        return np.frombuffer(f.readframes(f.getnframes()), '<i2') / 32768


def spectrum(x):
    power = np.abs(np.fft.rfft(x)) ** 2
    hz = np.fft.rfftfreq(len(x), 1 / RATE)
    total = power[hz >= 20].sum()
    shares = [100 * power[(hz >= a) & (hz < b)].sum() / total for a, b in BANDS]
    return shares, (power * hz)[hz >= 20].sum() / total


def facts(x, name):
    peak = np.abs(x).max()
    shares, centroid = spectrum(x)
    # When it is heard, and when it is there: 20 and 6 dB below its peak
    heard, there = (1000 * np.argmax(np.abs(x) >= peak * 10 ** (-d / 20)) / RATE for d in (20, 6))
    fifth = np.sqrt(np.convolve(x ** 2, np.ones(221) / 221, 'same'))
    over = 1000 * (len(x) - np.argmax(fifth[::-1] > fifth.max() * 10 ** (-20 / 20))) / RATE
    step = np.abs(np.diff(x)).max() / peak
    return dict(
        ms=1000 * len(x) / RATE, peak=peak, loud=loudness(x), heard=heard, there=there, over=over, centroid=centroid, shares=shares,
        dc=abs(x.mean()) / peak, ends=max(abs(x[0]), abs(x[-1])) / peak, step=step, seam=abs(x[0] - x[-1]) / peak, crest=20 * np.log10(peak / np.sqrt(np.mean(x ** 2))),
    )


def faults(key, at, f):
    name = key.split('.')[0]
    found = []
    if name == 'rub':
        # Its last sample is followed by its first
        if f['seam'] > f['step']:
            found.append('clicks where it loops')
    else:
        # A broom comes nearer, everything else is there at once
        if f['heard'] > (120 if name == 'broom' else 3):
            found.append(f'begins late ({f["heard"]:.1f} ms)')
        if f['ends'] > 0.004:
            found.append('does not begin and end at zero')
        if name in ('flick', 'land', 'smack', 'coin') and f['there'] > (26 if name == 'flick' else 14):
            found.append(f'is there late ({f["there"]:.1f} ms)')
    if f['peak'] > 0.8:
        found.append('too close to full scale')
    if abs(f['loud'] - LOUD) > 0.5:
        found.append(f'is not {LOUD} dB loud')
    if f['dc'] > 0.002:
        found.append('DC')
    if f['shares'][0] > 12:
        found.append(f'booms ({f["shares"][0]:.0f} % below 120 Hz)')
    if f['shares'][6] > 25:
        found.append(f'hisses ({f["shares"][6]:.0f} % above 10 kHz)')
    return found


def main():
    folder = Path(sys.argv[1])
    sounds = json.loads((folder / 'index.json').read_text())['sounds']
    print(f'{"":14}{"ms":>5}{"peak":>6}{"dB":>7}{"heard":>6}{"there":>6}{"over":>5}{"Hz":>6}{"crest":>6}{"DC %":>6}{"step":>5}  ' + ' '.join(f'{a if a < 1000 else str(a // 1000) + "k":>4}' for a, _ in BANDS))
    wrong = 0
    for key, clips in sounds.items():
        all_facts = [facts(read_wav(folder / c['file']), key) for c in clips]
        for i, (c, f) in enumerate(zip(clips, all_facts)):
            found = faults(key, c['at'], f)
            wrong += len(found)
            print(f'{key + " " + str(i):14}{f["ms"]:5.0f}{f["peak"]:6.2f}{f["loud"]:7.1f}{f["heard"]:6.1f}{f["there"]:6.1f}{f["over"]:5.0f}{f["centroid"]:6.0f}{f["crest"]:6.1f}{100 * f["dc"]:6.2f}{f["step"]:5.2f}  '
                  + ' '.join(f'{s:4.1f}' for s in f['shares']) + ('   <- ' + ', '.join(found) if found else ''))
    print('nothing wrong' if not wrong else f'{wrong} things wrong')
    sys.exit(1 if wrong else 0)


if __name__ == '__main__':
    main()
