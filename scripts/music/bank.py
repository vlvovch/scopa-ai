"""
The tones as they go into a pack: one for every five or six semitones of an instrument, at 32 kHz, or at 16 kHz where nothing is
heard above 7 kHz (the game makes 32 of them when it has loaded them, src/table3d/music/tones.ts, and get() does the same here).
"""
from functools import lru_cache

import numpy as np
from scipy.signal import resample_poly

import instruments as I


def loud(x, rate):
    """dB of the loudest eighth of a second as the ear weighs it: scripts/sounds/dsp.py."""
    from render import k_weigh
    y = k_weigh(np.pad(x, (0, rate // 8)), rate) ** 2
    t = np.concatenate(([0], np.cumsum(y)))
    w = rate // 8
    return 10 * np.log10(np.max(t[w:] - t[:-w]) / w + 1e-12) - 0.691


@lru_cache(None)
def get(name, key, variant=0):
    """dict: raw (what is packed), half (whether that is at 16 kHz), from, to (its loop, 0: none), x (at 32 kHz), a, b (the loop in
    that), tau, gain (makes all tones equally loud)."""
    note = I.note(name, key, variant)
    x = np.asarray(note.x, float)
    if not (note.loop and note.loop[0] == 0):
        m = max(2, int(0.0005 * note.rate))
        x[:m] *= np.linspace(0, 1, m)
    x *= 0.92 / np.abs(x).max()
    a, b = note.loop or (0, 0)
    if b:
        x = np.concatenate([x[:b], x[a:a + 3]])     # a few more, so that the player never reads past the loop
    got = {'raw': x.astype(np.float32), 'half': note.rate == I.HALF, 'from': a, 'to': b, 'tau': note.tau}
    y = x
    if note.rate == I.HALF:     # the loop is wrapped round for the filter
        z = np.concatenate([y[:b], np.tile(y[a:b], 1 + 64 // max(1, b - a))[:64]]) if b else y
        before = 64 if b and a == 0 else 0
        if before:
            z = np.concatenate([y[b - before:b], z])
        z = resample_poly(z, 2, 1, window=('kaiser', 6.0))[2 * before:]
        a, b = 2 * a, 2 * b
        y = z[:b + 3] if b else z
    # Tremolo strokes are short: made as loud as the long ones in their first eighth of a second
    return got | {'x': y.astype(np.float32), 'a': a, 'b': b, 'gain': float(10 ** ((-20 - loud(y, I.FULL)) / 20))}


def size(name, key, variant=0):
    """Bytes in the pack: four bits a sample (src/table3d/sound/adpcm.ts)."""
    return 4 + len(get(name, key, variant)['raw']) // 2


def nearest(name, midi, variant=0, again=False):
    """The key of the bank that is played for a pitch, or the noise itself. `again`: the same pitch a second time takes the neighbour if it is
    near enough, so that a repeated note is not the same recording twice."""
    keys = I.ALL[name].second if variant and I.ALL[name].second else I.ALL[name].keys
    if I.ALL[name].noise:
        if midi not in keys:
            raise ValueError(f'{name} has {keys}, not {midi!r}')
        return midi
    if not I.ALL[name].lowest <= midi <= I.ALL[name].highest:
        raise ValueError(f'{name} goes from {I.ALL[name].lowest} to {I.ALL[name].highest}, not {midi}')
    order = sorted(keys, key=lambda k: (abs(k - midi), k < midi))
    return order[1] if again and len(order) > 1 and abs(order[1] - midi) <= 4 else order[0]


def tell(needs):
    """needs: set of (name, key, variant). Prints what they weigh."""
    rows = {}
    for what in sorted(needs, key=str):
        rows.setdefault(what[0], []).append(size(*what))
    for name, b in rows.items():
        print(f'  {name:11s} {len(b):3d} tones {sum(b) / 1000:6.1f} kB')
    print(f'  {"together":11s} {sum(map(len, rows.values())):3d} tones {sum(map(sum, rows.values())) / 1000:6.1f} kB')
