"""
A score (README.md), and what becomes of it: expand() makes single notes of it, arrange() says which of them have to stop for others,
finish() says what the player in the game is told of each. voice() and mixdown() then do with them what src/table3d/music/Band.ts does
in the browser: per note a buffer source with a loop and a playback rate, one low-pass, a gain envelope, a pan; one oscillator per
instrument for the motor; one short echo. So a page can be heard, and measured, without the game.
"""
import math

import numpy as np
from scipy.signal import lfilter, oaconvolve, sosfilt

import instruments as I

RATE = 48000
MOST = 12       # notes sounding at once

# As in src/table3d/speech/room.ts. The music stands farther away than the opponent: a score has more of it (wet)
ROOMS = {'osteria': (0.14, 0.75, 0.008, 3400), 'studio': (0.08, 0.32, 0.004, 2000), 'piazza': (0.05, 0.6, 0.045, 2600), 'terrazza': (0.04, 0.22, 0.012, 2400)}


def k_weigh(x, rate):
    def shelf():
        f0, g, q = 1681.974450955533, 3.999843853973347, 0.7071752369554196
        k = math.tan(math.pi * f0 / rate)
        vh = 10 ** (g / 20)
        vb = vh ** 0.4996667741545416
        a0 = 1 + k / q + k * k
        return [(vh + vb * k / q + k * k) / a0, 2 * (k * k - vh) / a0, (vh - vb * k / q + k * k) / a0, 1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0]

    def high():
        f0, q = 38.13547087602444, 0.5003270373238773
        k = math.tan(math.pi * f0 / rate)
        a0 = 1 + k / q + k * k
        return [1, -2, 1, 1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0]
    return sosfilt(np.array([shelf(), high()]), x, axis=0)


# --- Writing a score ------------------------------------------------------------------------------------------------

class Score:
    """See README.md. Everything ends up in `self.d`, a plain dict."""

    def __init__(self, bpm=80, venue='osteria', swing=0.0, seed=1, wet=2.0, human=1.0, meter=4):
        self.d = dict(bpm=bpm, tempo=[], swing=swing, venue=venue, seed=seed, wet=wet, human=human, meter=meter, mix={}, phrases=[], events=[])

    def tempo(self, *points):
        """(beat, bpm), ...: straight lines in between."""
        self.d['tempo'] += [list(p) for p in points]
        return self

    def mix(self, name, **how):
        """db, pan, motor=[Hz, depth] or 0, bright (1 = as it is, 0.6 = darker), wet (1 = as the others)."""
        self.d['mix'].setdefault(name, {}).update(how)
        return self

    def phrase(self, name, start, end, lift=2.5, wait=0.03, top=0.6):
        """From beat to beat one breath: `lift` dB louder at `top` (0..1 of its length), the last notes up to `wait` s late."""
        self.d['phrases'].append(dict(i=name, start=start, end=end, lift=lift, wait=wait, top=top))
        return self

    def play(self, name, t, n, d=1.0, v=0.6, **more):
        """t: beat, n: 'A4' or 69 (or a list: together), d: beats, v: 0..1. more: pan, ring, bend, swell, attack, release, bright, late."""
        for k in (n if isinstance(n, (list, tuple)) else [n]):
            self.d['events'].append(dict(i=name, t=t, n=k, d=d, v=v, **more))
        return self

    def strum(self, name, t, notes, d=1.0, v=0.55, spread=0.035, up=False, **more):
        """A chord one string after the other; `spread` s from the first to the last. The first lies before the beat, the last on it."""
        order = sorted(notes, key=I.midi, reverse=up)
        for j, k in enumerate(order):
            x = j / max(1, len(order) - 1)
            self.d['events'].append(dict(i=name, t=t, n=k, d=d, v=v * (0.86 + 0.14 * x), late=(x - 0.8) * spread, **more))
        return self

    def tremolo(self, name, t, n, d, v=0.45, swell=((0, -5), (0.35, 0), (1, -6)), rate=11.5, **more):
        """Alternating strokes. swell: (0..1 of the length, dB). rate: strokes a second."""
        self.d['events'].append(dict(do='tremolo', i=name, t=t, n=n, d=d, v=v, swell=[list(p) for p in swell], rate=rate, **more))
        return self

    def render(self, path, loud=-23.0):
        """Writes path.wav at that many LUFS, to listen to while one writes."""
        return render(self.d, path, loud)


# --- Time -------------------------------------------------------------------------------------------------------------

class Clock:
    def __init__(self, d):
        p = sorted(map(tuple, d.get('tempo') or [])) or [(0, d['bpm'])]
        if p[0][0] > 0:
            p = [(0, d['bpm'])] + p
        self.beats = np.array([a for a, _ in p], float)
        self.bpm = np.array([b for _, b in p], float)
        self.at = [0.0]
        for i in range(len(p) - 1):
            self.at.append(self.at[-1] + self._span(i, self.beats[i + 1] - self.beats[i]))
        self.swing = d.get('swing', 0)

    def _span(self, i, b):
        """Seconds for b beats after point i, the tempo moving in a straight line."""
        v = self.bpm[i] / 60
        if i + 1 < len(self.beats) and self.bpm[i + 1] != self.bpm[i]:
            k = (self.bpm[i + 1] / 60 - v) / (self.beats[i + 1] - self.beats[i])
            return math.log(1 + k * b / v) / k
        return b / v

    def __call__(self, beat):
        if self.swing:
            whole, part = divmod(beat, 1)
            off = 0.5 + self.swing / 6      # swing 1: triplets
            beat = whole + (part / 0.5 * off if part < 0.5 else off + (part - 0.5) / 0.5 * (1 - off))
        if beat < 0:
            return beat * 60 / self.bpm[0]
        i = int(np.searchsorted(self.beats, beat, 'right')) - 1
        return self.at[i] + self._span(i, beat - self.beats[i])


def _points(points, x):
    a, b = zip(*points)
    return np.interp(x, a, b)


def expand(d):
    """The score as single notes in seconds: tremolos as strokes, phrases, the hand of the player."""
    clock, human = Clock(d), d.get('human', 1.0)
    out = []
    order = sorted(range(len(d['events'])), key=lambda k: (d['events'][k]['t'], k))
    drift = {}
    dice = {}
    last = {}
    for k in order:
        e = d['events'][k]
        name = e['i']
        i = I.ALL[name]
        r = dice.setdefault(name, I.dice('hand', d.get('seed', 1), name))
        mix = d.get('mix', {}).get(name, {})
        t0, t1 = clock(e['t']), clock(e['t'] + e['d'])
        late, db = e.get('late', 0.0), 0.0
        for p in d.get('phrases', []):
            if p['i'] == name and p['start'] <= e['t'] < p['end']:
                x = (e['t'] - p['start']) / (p['end'] - p['start'])
                top = p.get('top', 0.6)
                db += p['lift'] * (math.sin(math.pi / 2 * (x / top if x < top else 1 - 0.0 - (x - top) / (1 - top))) - 0.6)
                late += p['wait'] * max(0.0, (x - 0.7) / 0.3) ** 2
        # A hand wanders slowly, it does not tremble: what is wrong with one note is nearly as wrong with the next
        if name not in drift or e['t'] != last.get(name):
            w = drift.get(name, (0.0, 0.0))
            w = (0.8 * w[0] + r.normal(0, 0.0030), 0.75 * w[1] + r.normal(0, 0.55))
            drift[name] = w
            chord = 0
        else:
            chord += 1
        last[name] = e['t']
        w = drift[name]
        late += human * (float(np.clip(w[0], -0.012, 0.012)) + 0.0045 * chord * (0 if 'late' in e else 1))
        db += human * (float(np.clip(w[1], -2, 2)) + r.normal(0, 0.25))
        if e['t'] % d.get('meter', 4) < 1e-6:
            db += 0.5 * human
        note = dict(i=name, n=I.midi(e['n']) if not i.noise else e['n'], v=float(e['v']), db=db, pan=e.get('pan', mix.get('pan', 0.0)), ring=e.get('ring', i.ring),
                    attack=e.get('attack', i.attack), release=e.get('release', i.release), bright=e.get('bright', 1.0) * mix.get('bright', 1.0), var=0)
        if 'bend' in e:         # (beats after the beginning, semitones), straight lines
            note['bend'] = [(clock(e['t'] + b) - t0, s) for b, s in e['bend']]
        if e.get('do') == 'tremolo':
            t, j = t0, 0
            period = 1 / e['rate']
            slow = r.normal(0, 0.03)
            while t < t1 - 0.4 * period:
                x = (t - t0) / max(t1 - t0, 1e-6)
                slow = 0.85 * slow + r.normal(0, 0.012)
                down = j % 2 == 0
                gap = period * (1 + slow) * (1.12 - 0.3 * x if j < 2 else 1)
                s = dict(note, t=max(0, t + late + (0 if down else 0.004)), var=0 if down and j == 0 else (0 if down else 1),
                         db=db + float(_points(e['swell'], x)) + (0 if down else -1.6) + r.normal(0, 0.5), one=True)
                s['d'] = gap * 1.05 if t + gap < t1 - 0.4 * period else max(gap, t1 - t)
                out.append(s)
                t += gap
                j += 1
            continue
        if 'swell' in e:        # (0..1 of the length, dB): the bellows
            note['swell'] = [(x * (t1 - t0), s) for x, s in e['swell']]
        if i.noise:
            note['var'] = int(r.integers(i.variants)) if e.get('var') is None else e['var']
        out.append(dict(note, t=max(0.0, t0 + late), d=max(0.03, t1 - t0)))
    out.sort(key=lambda s: s['t'])
    from bank import nearest
    before = {}
    for s in out:               # a pitch struck again within 3 s takes the neighbouring note of the bank, in turn
        at, other = before.get((s['i'], s['n'], s['var']), (-9, True))
        other = s['t'] - at < 3 and not other
        s['key'] = nearest(s['i'], s['n'], s['var'], other)
        before[s['i'], s['n'], s['var']] = (s['t'], other)
    return out


def needs(notes):
    return {(s['i'], s['key'], s['var']) for s in notes}


# --- Sound ------------------------------------------------------------------------------------------------------------

def low_pass(cut):
    """The biquad of the browser with Q = -3 dB."""
    w = 2 * math.pi * min(cut, RATE * 0.46) / RATE
    al = math.sin(w) / math.sqrt(2)
    c = math.cos(w)
    a0 = 1 + al
    return [(1 - c) / 2 / a0, (1 - c) / a0, (1 - c) / 2 / a0], [1, -2 * c / a0, (1 - al) / a0]


def finish(s):
    """What the player is told of a note: semitones from the pitch of its tone, how loud it is (0..1), Hz of the low-pass."""
    i = I.ALL[s['i']]
    semis = 0.0 if i.noise else s['n'] - s['key']
    if i.sour:                  # the same key is always as wrong
        semis += float(np.clip(I.dice('sour', s['i'], s['n']).normal(0, i.sour), -1.6 * i.sour, 1.6 * i.sour)) / 100
    v = min(1.0, max(0.02, s['v'] * 10 ** (s['db'] / 40)))
    lo, hi = i.open
    cut = lo * (hi / lo) ** (v ** 0.8) * s['bright']
    if not i.noise:
        cut *= 2 ** ((s['n'] - 64) / 12 * i.follow)
        cut = max(cut, 1.6 * I.hz(s['n']))
    return semis, v ** 1.5, cut


def voice(s):
    """One note, mono, 48 kHz."""
    from bank import get
    b = get(s['i'], s['key'], s['var'])
    semis, loudness, cut = finish(s)
    speed = I.FULL / RATE * 2 ** (semis / 12)
    x, a, e = b['x'], b['a'], b['b']
    quiet = math.log(10 ** (60 / 20))       # everything is cut 60 dB down
    begin = a / I.FULL / 2 ** (semis / 12)  # the loop is reached
    tau = b['tau'] / 2 ** (semis / 12) if b['tau'] else 0
    natural = (len(x) - 2) / RATE / speed if not e else (begin + tau * quiet if tau else 1e9)
    sec = natural if s['ring'] else min(natural, s['d'] + s['release'] * quiet)
    sec = min(sec, 30)
    n = int(sec * RATE)
    t = np.arange(n) / RATE
    if 'bend' in s:
        p, q = zip(*s['bend'])
        pos = np.concatenate(([0], np.cumsum(speed * 2 ** (np.interp(t, p, q) / 12))[:-1]))
    else:
        pos = np.arange(n) * speed
    if e:
        pos = np.where(pos >= e, a + (pos - a) % (e - a), pos)
    j = pos.astype(np.int64)
    np.minimum(j, len(x) - 2, out=j)
    f = pos - j
    y = x[j] * (1 - f) + x[j + 1] * f       # straight lines between the samples, as browsers do
    env = np.ones(n)
    if s['attack'] > 0:
        env *= np.minimum(t / s['attack'], 1)
    if tau:
        env *= np.exp(-np.maximum(t - begin, 0) / tau)
    if not s['ring']:
        env *= np.exp(-np.maximum(t - s['d'], 0) / s['release'])
    if 'swell' in s:
        env *= 10 ** (_points(s['swell'], t) / 20)
    k = min(n, int(0.006 * RATE))
    env[-k:] *= np.linspace(1, 0, k)
    y = lfilter(*low_pass(cut), y) * env * b['gain'] * loudness * 10 ** (I.ALL[s['i']].level / 20)
    if 'cut' in s and s['cut'] < sec:       # stolen, or struck again
        m = int(s['cut'] * RATE)
        w = int(s.get('fade', 0.03) * RATE)
        y[m:m + w] *= np.linspace(1, 0, len(y[m:m + w]))
        y = y[:m + w]
    return y.astype(np.float32)


def arrange(notes, most=MOST):
    """Who has to stop when: the same string struck again, one more note than there may be. Returns the most at once."""
    from bank import get
    on, peak, stolen = [], 0, 0
    for s in notes:
        i = I.ALL[s['i']]
        b = get(s['i'], s['key'], s['var'])

        def level(o, now):
            z = o['v'] ** 1.5
            if o['tau']:
                z *= math.exp(-max(0, now - o['t'] - 0.2) / o['tau'])
            elif not o['loops']:
                z *= math.exp(-max(0, now - o['t']) / 0.05)
            if not o['ring']:
                z *= math.exp(-max(0, now - o['t'] - o['d']) / o['release'])
            return z
        s['tau'], s['loops'] = b['tau'], b['b'] > 0
        on = [o for o in on if 'cut' not in o and level(o, s['t']) > 0.004]
        for o in on:
            if o['i'] == s['i'] and (o['n'] == s['n'] or (s.get('one') and o.get('one'))) and not i.noise and s['t'] - o['t'] > 0.01:
                o['cut'], o['fade'] = s['t'] - o['t'], 0.022 if s.get('one') else 0.05
        on = [o for o in on if 'cut' not in o]
        if len(on) >= most:
            o = min(on, key=lambda o: level(o, s['t']))
            o['cut'], o['fade'] = s['t'] - o['t'], 0.06
            on.remove(o)
            stolen += 1
        on.append(s)
        peak = max(peak, len(on))
    return peak, stolen


def clap(venue):
    """The echo of a clap, with the very noise of the game (room.ts, seededRandom): another noise is up to 1 dB off here and there."""
    wet, length, after, bright = ROOMS[venue]
    n0, n = int(after * RATE), math.ceil((after + length) * RATE)
    k = 1 - math.exp(-2 * math.pi * bright / RATE)
    fading = 10 ** (-3 * (np.arange(n0, n) / RATE - after) / length)
    out = np.zeros((n, 2))
    for ear in range(2):
        a = np.uint32(17 + ear) + np.arange(1, n - n0 + 1, dtype=np.uint32) * np.uint32(0x6d2b79f5)
        t = (a ^ (a >> np.uint32(15))) * (a | np.uint32(1))
        t ^= t + (t ^ (t >> np.uint32(7))) * (t | np.uint32(61))
        noise = (t ^ (t >> np.uint32(14))) / 2 ** 32 * 2 - 1
        out[n0:, ear] = lfilter([k], [1, k - 1], noise) * fading / math.sqrt(np.sum((noise * fading) ** 2))
    return out, wet


def powers(x):
    """What the loudness is made of: blocks of 0.4 s as in ITU-R BS.1770."""
    y = k_weigh(x, RATE) ** 2
    c = np.concatenate([[0], np.cumsum(y.sum(1))])
    w, h = int(0.4 * RATE), int(0.1 * RATE)
    at = np.arange(0, max(1, len(y) - w), h)
    return (c[np.minimum(at + w, len(y))] - c[at]) / w


def lufs(p):
    """Loudness of these blocks, the pauses left out."""
    q = p[p > 10 ** ((-70 + 0.691) / 10)]
    q = q[q > 0.1 * q.mean()] if len(q) else np.array([1e-12])
    return 10 * math.log10(q.mean()) - 0.691


def mixdown(d):
    """The sound of a score (both ears), its notes, how many sound at once at most, how many were cut short for that."""
    notes = expand(d)
    peak, stolen = arrange(notes)
    total = max(s['t'] + min(s['d'], 30) for s in notes) + 6
    dry = np.zeros((int(total * RATE), 2), np.float32)
    send = np.zeros_like(dry) if any('wet' in m for m in d.get('mix', {}).values()) else dry
    for s in notes:
        i = I.ALL[s['i']]
        mix = d.get('mix', {}).get(s['i'], {})
        y = voice(s) * 10 ** (mix.get('db', 0) / 20)
        at = int(s['t'] * RATE)
        y = y[:len(dry) - at]
        motor = mix.get('motor', i.motor)
        if motor:
            t = (at + np.arange(len(y))) / RATE
            y = y * (1 - motor[1] / 2 + motor[1] / 2 * np.sin(2 * np.pi * motor[0] * t))
        p = (s['pan'] + 1) * math.pi / 4
        two = np.stack([y * math.cos(p) * math.sqrt(2), y * math.sin(p) * math.sqrt(2)], 1).astype(np.float32)
        dry[at:at + len(y)] += two
        if send is not dry:
            send[at:at + len(y)] += two * mix.get('wet', 1)
    room, wet = clap(d.get('venue', 'osteria'))
    wet *= d.get('wet', 2.0)
    for ear in range(2):
        dry[:, ear] += wet * oaconvolve(send[:, ear], room[:, ear])[:len(dry)].astype(np.float32)
    loudest = np.abs(dry).max()
    end = np.nonzero(np.abs(dry).max(1) > loudest * 0.0006)[0][-1] + int(0.3 * RATE)
    return dry[:end], notes, peak, stolen


def write(path, x):
    from scipy.io import wavfile
    r = np.random.default_rng(3)
    s = x * 32767 + r.random(x.shape, np.float32) - r.random(x.shape, np.float32)
    wavfile.write(path, RATE, np.clip(np.round(s), -32768, 32767).astype(np.int16))


def render(d, path, loud=-23.0):
    from bank import tell
    x, notes, peak, stolen = mixdown(d)
    now = lufs(powers(x))
    gain = min(loud - now, -1 - 20 * math.log10(np.abs(x).max()))
    write(path + '.wav', x * 10 ** (gain / 20))
    print(f'{path}.wav: {len(x) / RATE:.1f} s, {len(notes)} notes, {now + gain:.1f} LUFS, at most {peak} notes at once, {stolen} cut short for that')
    tell(needs(notes))
