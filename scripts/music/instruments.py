"""
Every instrument of the 3D table's music, computed: note(name, what, variant) gives one note as it goes into the bank.

Struck and plucked things are sums of decaying partials (frequencies with the stiffness of the string or bar, a decay of
its own for each partial, two planes of vibration or two strings a little apart), sent through the resonances of a body,
plus the knock and the finger. Reeds, pipes and the pad are sums of steady partials that fit into the loop exactly.
A struck note is kept only until its high partials have gone; then a short loop goes on, and the player lets it die away
with the time constant `tau`. So 0.6 s in the bank ring as long as the real thing.
"""
import zlib
from dataclasses import dataclass, field

import numpy as np
from scipy.signal import butter, lfilter, sosfilt, sosfiltfilt

FULL, HALF = 32000, 16000
NAMES = dict(zip('C C# D D# E F F# G G# A A# B'.split(), range(12))) | {'Db': 1, 'Eb': 3, 'Gb': 6, 'Ab': 8, 'Bb': 10}


def midi(n):
    """'A4' -> 69, 'Bb3' -> 58; numbers stay."""
    if not isinstance(n, str):
        return n
    k = len(n.rstrip('-0123456789'))
    return NAMES[n[:k]] + 12 * (int(n[k:]) + 1)


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def dice(*what):
    return np.random.default_rng(zlib.crc32('/'.join(map(str, what)).encode()))


@dataclass
class Note:
    x: np.ndarray
    rate: int
    loop: tuple | None = None   # samples: from, to
    tau: float = 0.0            # s: how the player lets the loop die away; 0 = it does not
    midi: float = 60


# --- Bodies ---------------------------------------------------------------------------------------------------------

class Body:
    """Resonances of a box: `modes` (Hz, Q, strength) and above them a crowd of weaker ones, always the same."""

    def __init__(self, name, modes, crowd=(900, 5000, 26, 24, 0.4), floor=0.22, even=0.6):
        r = dice('body', name)
        lo, hi, count, q, g = crowd
        f = np.sort(lo * (hi / lo) ** ((np.arange(count) + r.uniform(0.1, 0.9, count)) / count))
        self.f = np.concatenate([[m[0] for m in modes], f])
        self.q = np.concatenate([[m[1] for m in modes], q * r.uniform(0.7, 1.4, count)])
        self.g = np.concatenate([[m[2] for m in modes], g * r.uniform(0.5, 1.2, count) * r.choice([-1, 1], count)])
        self.floor, self.even = floor, even

    def at(self, f):
        """What the box makes of a steady tone; `even` below 1 keeps single notes from sticking out."""
        f = np.atleast_1d(np.asarray(f, float))[:, None]
        h = (self.g / (1 + 1j * self.q * (f / self.f - self.f / f))).sum(1) + self.floor
        a = np.abs(h)
        return h / np.maximum(a, 1e-6) * a ** self.even

    def knock(self, sr, sec, soft, r):
        """The box struck by something soft (Hz: what is above is weak)."""
        t = np.arange(int(sec * sr)) / sr
        out = np.zeros(len(t))
        for f, q, g in zip(self.f, self.q, self.g):
            w = g * np.exp(-(f / soft) ** 1.3)
            if abs(w) > 0.004 and f < sr * 0.45:
                out += w * np.exp(-np.pi * f / q * t) * np.sin(2 * np.pi * f * t + r.uniform(-0.3, 0.3))
        return out


GUITAR = Body('guitar', [(101, 16, 0.8), (196, 20, 1.0), (231, 24, 0.6), (285, 26, 0.45), (372, 28, 0.6), (468, 28, 0.5), (580, 28, 0.45), (705, 26, 0.45), (830, 26, 0.4)])
MANDOLIN = Body('mandolin', [(204, 14, 0.7), (392, 18, 1.0), (505, 20, 0.7), (640, 20, 0.6), (790, 20, 0.6), (980, 18, 0.6)], (1150, 6000, 24, 16, 0.5), 0.28)
BASS = Body('bass', [(62, 10, 0.6), (101, 14, 0.9), (142, 16, 0.6), (188, 16, 0.7), (246, 16, 0.7), (322, 16, 0.7), (415, 16, 0.6), (530, 14, 0.55), (690, 14, 0.5)], (850, 3000, 14, 14, 0.35), 0.35, 0.5)
PIANO = Body('piano', [(92, 14, 0.7), (138, 16, 0.8), (190, 18, 0.7), (255, 18, 0.6), (340, 20, 0.6), (450, 20, 0.5), (610, 20, 0.5), (800, 20, 0.4)], (1000, 5000, 20, 18, 0.3), 0.5, 0.35)
BOX = Body('box', [(310, 9, 0.8), (520, 9, 0.7), (860, 9, 0.6), (1300, 8, 0.5)], (1700, 6000, 8, 8, 0.35), 0.5, 0.5)


# --- Making a note ---------------------------------------------------------------------------------------------------

def loop_size(f0, want, sr):
    """Samples of a loop of about `want` seconds that holds whole periods of f0."""
    k = np.arange(max(1, int(want * f0 * 0.8)), max(3, int(want * f0 * 1.35) + 2))
    size = k * sr / f0
    return int(round(size[np.argmin(np.abs(size - np.round(size)) / size)]))


def ring(sr, f0, parts, until, loop_want=0.12, glide=0.0, glide_t=0.04, rise=0.0006):
    """
    Sum of partials: rows of (Hz, strength complex, time constant). They decay as they do until `until`, then go on in a loop.
    `glide`: cents that the string is sharp at first, because it is pulled tight.
    """
    n1, L = int(until * sr), loop_size(f0, loop_want, sr)
    t, tl = np.arange(n1) / sr, np.arange(L + 1) / sr
    bend = (2 ** (glide / 1200) - 1) * glide_t * (1 - np.exp(-t / glide_t))
    x, tail = np.zeros(n1), np.zeros(L + 1)
    power = np.zeros(2)
    late = until + np.array([0.05, 0.75])
    warped = t + bend
    end_t = until + (2 ** (glide / 1200) - 1) * glide_t * (1 - np.exp(-until / glide_t))
    for f, a, tau in parts:
        if f > sr * 0.46 or abs(a) < 1e-5:
            continue
        x += np.exp(-t / tau) * abs(a) * np.cos(2 * np.pi * f * warped + np.angle(a))
        level = abs(a) * np.exp(-until / tau)
        if level > 1e-6:
            steady = max(1, round(f * L / sr)) * sr / L
            tail += level * np.cos(2 * np.pi * (steady * tl + f * end_t) + np.angle(a))
            power += (abs(a) * np.exp(-late / tau)) ** 2
    m = max(2, int(rise * 2 * sr))
    x[:m] *= np.sin(np.linspace(0, np.pi / 2, m)) ** 2
    tau = 1.4 / np.log(max(power[0], 1e-30) / max(power[1], 1e-30)) if power[1] > 0 else 0.05
    return np.concatenate([x, tail]), (n1, n1 + L), float(tau)


def lay(x, y, until, gain=1.0, at=0):
    """Adds a noise that has died away before the loop begins."""
    m = min(len(y), until - at)
    fade = np.ones(m)
    k = max(1, m // 4)
    fade[-k:] = np.cos(np.linspace(0, np.pi / 2, k)) ** 2
    x[at:at + m] += gain * y[:m] * fade


def hiss(r, sr, sec, lo, hi, rise, fall):
    t = np.arange(int(sec * sr)) / sr
    y = sosfilt(butter(2, [lo, min(hi, sr * 0.45)], 'band', fs=sr, output='sos'), r.normal(size=len(t)))
    return y * (1 - np.exp(-t / rise)) * np.exp(-t / fall)


def stiff(f0, B, count):
    n = np.arange(1, count + 1)
    # B lifts the first one too: taken out, so that the note is in tune
    return n, n * f0 * np.sqrt((1 + B * n * n) / (1 + B))


def pluck(n, place, wide):
    """How strongly plucking at `place` (0..1 of the string) starts each partial; `wide`: a finger is no needle, no partial is quite missing."""
    y = np.sin(np.pi * n * place)
    return np.where(y < 0, -1, 1) * np.sqrt(y * y * (1 - wide ** 2) + wide ** 2)


# --- Plucked --------------------------------------------------------------------------------------------------------

def guitar(m, v=0):
    """Nylon strings, fingers, near the sound hole."""
    f0, r = hz(m), dice('guitar', m)
    sr = HALF if m <= 62 else FULL
    n, f = stiff(f0, 2.2e-5 * 2 ** ((m - 45) / 14), 60)
    place = 0.21 * 2 ** ((m - 55) / 40)
    a = pluck(n, min(place, 0.33), 0.30) / n ** 0.85 * np.exp(-(f / 3300) ** 1.3) * r.uniform(0.8, 1.2, len(n))
    body = GUITAR.at(f)
    k = f / 1000
    die = 1.05 * 2 ** ((m - 45) / 17) + 1.5 * k + 0.75 * k * k + 1.1 * np.minimum(np.abs(body), 1.2) ** 2
    parts = []
    for share, slower, off in ((0.74, 1.0, 0.0), (0.26, 0.42, 0.35)):
        parts += list(zip(f + off * n ** 0.5 * r.uniform(0.6, 1.0), share * a * body, 1 / (die * slower)))
    x, loop, tau = ring(sr, f0, parts, 0.58 if m < 60 else 0.44, 0.12, glide=5, rise=0.0011)
    top = np.abs(x).max()
    lay(x, GUITAR.knock(sr, 0.16, 420, r), loop[0], 0.085 * top)
    lay(x, hiss(r, sr, 0.03, 700, 3600, 0.002, 0.006), loop[0], 0.035 * top)
    return Note(x, sr, loop, tau, m)


def mandolin(m, v=0):
    """Two steel strings a course; v 0: the pick goes down, 1: up (the other string first, thinner, only for the tremolo)."""
    f0, r = hz(m), dice('mandolin', m, v)
    sr = FULL
    n, f = stiff(f0, 6e-5 * 2 ** ((m - 55) / 11), 50)
    place = 0.19 if v == 0 else 0.165
    a = pluck(n, place, 0.22) / n ** 0.85 * np.exp(-(f / (4600 if v == 0 else 5000)) ** 1.5) * r.uniform(0.85, 1.15, len(n))
    body = MANDOLIN.at(f)
    k = f / 1000
    die = 1.7 * 2 ** ((m - 55) / 13) + 0.75 * k + 0.16 * k * k + 1.2 * np.minimum(np.abs(body), 1.2) ** 2
    parts = []
    apart = r.uniform(1.6, 2.6)
    late = r.uniform(0.0012, 0.0022)
    for s, (cents, loud) in enumerate(((-apart / 2, 1.0), (apart / 2, 0.72))):
        g = f * 2 ** (cents / 1200)
        wait = np.exp(-2j * np.pi * g * late * (s if v == 0 else 1 - s))
        for share, slower, off in ((0.75, 1.0, 0.0), (0.25, 0.45, 0.4)):
            parts += list(zip(g + off, loud * share * a * body * wait, 1 / (die * slower)))
    until = (0.46 if m < 70 else 0.36) if v == 0 else 0.14
    x, loop, tau = ring(sr, f0, parts, until, 0.10 if v == 0 else 0.05, glide=4, glide_t=0.025, rise=0.0005)
    top = np.abs(x).max()
    lay(x, MANDOLIN.knock(sr, 0.09, 1100, r), loop[0], 0.05 * top)
    lay(x, hiss(r, sr, 0.02, 1500, 6000, 0.0006, 0.0028), loop[0], 0.06 * top)
    return Note(x, sr, loop, tau, m)


def bass(m, v=0):
    """Upright bass, one finger, over the end of the fingerboard. The overtones 3 to 10 carry it on a phone."""
    f0, r = hz(m), dice('bass', m)
    sr = HALF
    n, f = stiff(f0, 9e-5, 40)
    a = np.sin(np.pi * n * 0.235) / n ** 0.62 * np.exp(-(f / 1350) ** 1.4) * r.uniform(0.85, 1.15, len(n))
    body = BASS.at(f)
    k = f / 1000
    die = 1.25 * 2 ** ((m - 28) / 20) + 5.2 * k + 2.5 * k * k
    parts = []
    for share, slower, off in ((0.8, 1.0, 0.0), (0.2, 0.5, 0.25)):
        parts += list(zip(f + off, share * a * body, 1 / (die * slower)))
    # The string slaps up again a moment later: partials 3 to 8 swell a little ("mwah")
    parts += [(g, -0.35 * c * b, 0.045) for g, c, b, i in zip(f, a, body, n) if 3 <= i <= 9]
    x, loop, tau = ring(sr, f0, parts, 0.72, 0.14, glide=14, glide_t=0.05, rise=0.0028)
    top = np.abs(x).max()
    lay(x, BASS.knock(sr, 0.14, 330, r), loop[0], 0.10 * top)
    lay(x, hiss(r, sr, 0.05, 400, 2200, 0.004, 0.011), loop[0], 0.04 * top)
    return Note(x, sr, loop, tau, m)


# --- Struck --------------------------------------------------------------------------------------------------------

def feltpiano(m, v=0):
    """An upright with the felt strip between hammers and strings, played softly, the microphone close."""
    f0, r = hz(m), dice('felt', m)
    sr = HALF if m <= 72 else FULL
    B = max(1.3e-4, 3.4e-4 * 2 ** ((m - 60) / 8.5))
    n, f = stiff(f0, B, 40)
    dull = 560 + 260 * 2 ** ((m - 60) / 14)
    a = np.sin(np.pi * n / 8.2) / n ** 0.55 * np.exp(-(f / dull) ** 1.05) * r.uniform(0.75, 1.25, len(n))
    body = PIANO.at(f)
    k = f / 1000
    die = 1.0 * 2 ** ((m - 60) / 13) + 1.3 * k + 0.35 * k * k
    parts = []
    # Three strings: they push the bridge together and lose their sound fast, then what is left between them sings on
    for cents, share, slower in ((0.0, 0.62, 1.7), (-0.75, 0.2, 0.42), (0.85, 0.18, 0.34)):
        parts += list(zip(f * 2 ** (cents / 1200), share * a * body * np.exp(-0.5j * np.pi), 1 / (die * slower)))
    x, loop, tau = ring(sr, f0, parts, 0.62 if m < 64 else 0.5, 0.13, rise=0.0035)
    top = np.abs(x).max()
    lay(x, PIANO.knock(sr, 0.16, 260, r), loop[0], 0.075 * top)
    lay(x, hiss(r, sr, 0.09, 250, 1500, 0.006, 0.022), loop[0], 0.028 * top)
    return Note(x, sr, loop, tau, m)


def epiano(m, v=0):
    """Tine and tone bar before a pickup: a pure swing that the bent field of the magnet makes warm, the harder the brighter."""
    f0, r = hz(m), dice('epiano', m)
    sr = HALF if m <= 62 else FULL
    until = 0.62 if m < 60 else 0.5
    L = loop_size(f0, 0.12, sr)
    settle = int(0.05 * sr)
    n1 = int(until * sr)
    f = round(f0 * L / sr) * sr / L     # the loop holds it exactly; off by hundredths of a cent
    t = np.arange(n1 + L + 1) / sr
    die = np.minimum(t, until - 0.05)   # from here on nothing changes any more
    tau = 1.5 * 2 ** ((60 - m) / 20)
    swing = np.exp(-die / tau) * np.sin(2 * np.pi * f * t)
    f2 = f0 * r.uniform(6.6, 7.1)
    if f2 < sr * 0.4:
        swing += 0.045 * np.exp(-t / (0.075 * 2 ** ((60 - m) / 24))) * np.sin(2 * np.pi * f2 * t) * (t < until - 0.05)
    size = 0.62 * 2 ** ((60 - m) / 40)
    y = size * swing - 0.33             # the tine does not rest just before the middle of the magnet
    flux = 1 / (1 + (y / 0.62) ** 2) ** 1.5
    x = np.gradient(flux) * sr / f0
    x = sosfilt(butter(2, min(2600, sr * 0.4), fs=sr, output='sos'), x)
    x = sosfilt(butter(1, 45, 'high', fs=sr, output='sos'), x)
    # The filters have settled long before the loop
    m0 = int(0.003 * sr)
    x[:m0] *= np.sin(np.linspace(0, np.pi / 2, m0)) ** 2
    top = np.abs(x).max()
    lay(x, BOX.knock(sr, 0.05, 500, r), n1 - settle, 0.03 * top)
    return Note(x, sr, (n1, n1 + L), tau, m)


def vibraphone(m, v=0):
    """Soft yarn mallets on aluminium; the second partial is tuned to 4 times the first. The motor turns in the player."""
    f0, r = hz(m), dice('vibraphone', m)
    sr = HALF if m <= 72 else FULL
    low = 2 ** ((65 - m) / 18)
    parts = [(f0, 1.0 * np.exp(-0.5j * np.pi), 2.1 * low),
             (f0 * 1.0009, 0.10 * np.exp(-0.2j * np.pi), 1.5 * low),
             (f0 * 3.985, 0.135 * np.exp(-0.5j * np.pi), 0.26 * low),
             (f0 * 9.6, 0.028 * np.exp(-0.5j * np.pi), 0.055 * low),
             (f0 * 2.0, 0.012 * np.exp(-0.5j * np.pi), 0.5 * low)]
    x, loop, tau = ring(sr, f0, parts, 0.5, 0.1, rise=0.003)
    lay(x, BOX.knock(sr, 0.05, 420, r), loop[0], 0.05)
    lay(x, hiss(r, sr, 0.03, 300, 1800, 0.002, 0.006), loop[0], 0.03)
    return Note(x, sr, loop, tau, m)


def celesta(m, v=0):
    """Small steel plates over wooden boxes, felt hammers: a glass-like bell that is not sharp."""
    f0, r = hz(m), dice('celesta', m)
    sr = FULL
    low = 2 ** ((72 - m) / 16)
    q = np.exp(-0.5j * np.pi)
    parts = [(f0, 1.0 * q, 0.42 * low), (f0 * 1.0011, 0.16, 0.7 * low), (f0 * 2.003, 0.10 * q, 0.22 * low), (f0 * 3.01, 0.05 * q, 0.16 * low),
             (f0 * 2.74, 0.10 * q, 0.07 * low), (f0 * 5.36, 0.05 * q, 0.03 * low), (f0 * 8.7, 0.02 * q, 0.012 * low)]
    x, loop, tau = ring(sr, f0, parts, 0.32, 0.07, rise=0.0022)
    lay(x, BOX.knock(sr, 0.07, 800, r), loop[0], 0.20)
    lay(x, hiss(r, sr, 0.02, 700, 3000, 0.0015, 0.005), loop[0], 0.06)
    return Note(x, sr, loop, tau, m)


# --- Blown ---------------------------------------------------------------------------------------------------------

# Chosen among several by listening
REED = dict(cents=17, flat=0.42, corner=3200, pulse=0.6, third=0.0, speak=0.030, wind=0.010)
PIPE = dict(second=1.1, third=0.25, wind=0.030, cough=1.5)
WIRE = dict(rise=0.012, top=2800)


def blown(sr, L, before, ranks, r, noise=None, fall_in=0.0, pulse=0.0):
    """
    Steady partials: rows of (Hz, strength, s until it is there, s it waits). Everything fits into the loop of L samples,
    the noise too: it is made in the loop and played from its end into its beginning.
    """
    n1 = int(before * sr)
    t = (np.arange(n1 + L + 1) - n1) / sr
    x = np.zeros(len(t))
    since = t + before
    slide = -fall_in * 0.02 * np.exp(-since / 0.02) if fall_in else 0.0
    quiet = 0.5 / min(q[0] for q in ranks)      # the loop begins between two pulses: at a pulse the coding is at its worst
    for f, a, rise, wait in ranks:
        f = max(1, round(f * L / sr)) * sr / L
        if f > sr * 0.46:
            continue
        up = np.clip((since - wait) / rise, 0, None)
        env = 1 - np.exp(-np.minimum(up, 60) ** 1.6)
        env[n1:] = 1.0 if env[n1] > 0.995 else env[n1:]
        x += abs(a) * env * np.cos(2 * np.pi * f * (t + slide + quiet) + (1 - pulse) * r.uniform(-np.pi, np.pi))
    if noise is not None:
        lines = np.fft.rfftfreq(L, 1 / sr)
        spec = noise(lines) * np.exp(2j * np.pi * r.random(len(lines)))
        y = np.fft.irfft(spec, L)
        y *= 1 / np.sqrt(np.mean(y ** 2))
        turned = y[(np.arange(len(t)) - n1) % L]
        x += turned * noise.level * (1 - np.exp(-since / 0.012))
    m = max(2, int(0.002 * sr))
    x[:m] *= np.linspace(0, 1, m)
    return x, (n1, n1 + L)


class Wind:
    def __init__(self, level, humps):
        self.level, self.humps = level, humps

    def __call__(self, f):
        return sum(g / (1 + (q * (f / c - c / np.maximum(f, 1))) ** 2) for c, q, g in self.humps) * (f > 90)


def accordion(m, v=0):
    """Two reeds of one register, 17 cents apart at C4 (a slow beat), behind the wooden box that keeps the shrill part in."""
    f0, r = hz(m), dice('accordion', m)
    sr = HALF if m <= 66 else FULL
    cents = REED['cents'] * (1 - 0.0105 * (m - 60))
    beat = f0 * (2 ** (cents / 1200) - 1)
    turns = max(1, round(0.5 * beat))
    L = int(round(turns / beat * sr))
    ranks = []
    for off, loud in ((-0.5, 1.0), (0.5, 0.78), (1.5, REED['third'])):
        if not loud:
            continue
        g = f0 * 2 ** (-cents / 2400) + (off + 0.5) * beat     # the same distance in Hz: the loop holds them all
        n = np.arange(1, 34)
        f = n * g
        a = loud * n ** -REED['flat'] / np.sqrt(1 + (f / REED['corner']) ** 4.4) * (0.75 + 0.55 * np.exp(-((f - 1000) / 380) ** 2) + 0.35 * np.exp(-((f - 2300) / 500) ** 2))
        a = a * r.uniform(0.75, 1.25, len(n)) * np.where(n == 1, 0.8, 1)
        rise = REED['speak'] * (1 + 2 ** ((60 - m) / 12))
        ranks += [(fi, ai, rise * (1 + 0.05 * i), 0.004 * min(i, 8) + (0.006 if off > 0 else 0)) for i, (fi, ai) in enumerate(zip(f, a))]
    x, loop = blown(sr, L, 0.17 if m > 58 else 0.22, ranks, r, Wind(REED['wind'], [(700, 0.6, 1), (2600, 0.8, 0.8)]), pulse=REED['pulse'])
    lay(x, BOX.knock(sr, 0.03, 700, r), loop[0], 0.05)
    return Note(x, sr, loop, 0, m)


def organ(m, v=0):
    """Street organ: a stopped wooden pipe (odd partials) and an open one an octave above, as loud, a cough before the tone, wind."""
    f0, r = hz(m), dice('organ', m)
    sr = HALF if m <= 62 else FULL
    L = loop_size(f0, 0.45, sr)
    slow = 2 ** ((60 - m) / 24)
    ranks = [(f0, 1.0, 0.026 * slow, 0.010 * slow), (2 * f0, 0.03, 0.03, 0.01), (3 * f0, PIPE['third'], 0.009 * slow, 0), (4 * f0, 0.012, 0.03, 0.02),
             (5 * f0, 0.05, 0.007 * slow, 0), (7 * f0, 0.018, 0.02, 0.01), (9 * f0, 0.007, 0.02, 0.01)]
    second = 2 * f0 + max(1, round(1.9 * L / sr)) * sr / L * r.choice([-1, 1])
    ranks += [(second, PIPE['second'], 0.018 * slow, 0.004), (2 * second, 0.38 * PIPE['second'], 0.012 * slow, 0), (3 * second, 0.22 * PIPE['second'], 0.008 * slow, 0), (4 * second, 0.03, 0.01, 0), (5 * second, 0.015, 0.01, 0)]
    wind = Wind(PIPE['wind'], [(f0, 5, 1), (3 * f0, 4, 1.4), (5 * f0, 3, 1.2), (1800, 0.7, 0.7)])
    x, loop = blown(sr, L, 0.15, ranks, r, wind, fall_in=0.02)
    # The cough: air on the lip before the pipe speaks, near its third and fifth partial
    for part, loud in ((2.9, 0.26), (5, 0.16), (8.3, 0.09)):
        if part * f0 < sr * 0.36:
            lay(x, hiss(r, sr, 0.09, part * f0 * 0.85, part * f0 * 1.18, 0.003, 0.014 * slow), loop[0], loud * PIPE['cough'])
    return Note(x, sr, loop, 0, m)


def pad(m, v=0):
    """Many voices breathing one note: each partial is a small cloud of tones. It has no beginning, the player brings it in."""
    f0, r = hz(m), dice('pad', m)
    sr = HALF
    L = int(1.35 * sr)
    f = np.fft.rfftfreq(L, 1 / sr)
    size = np.zeros(len(f))
    for n in range(1, 16):
        c = n * f0
        if c > 5000:
            break
        wide = c * (2 ** (13 / 1200) - 1) * n ** -0.25 + 0.35
        a = n ** -1.15 / np.sqrt(1 + (c / 950) ** 3)
        a *= 0.55 if n == 1 else 1
        size += a * np.exp(-0.5 * ((f - c) / wide) ** 2) / np.sqrt(wide)
    breath = Wind(1, [(f0 * 2, 3, 1), (f0 * 4, 2, 0.8), (1500, 0.9, 0.8)])(f) * (f < 5000)
    size += 0.030 * breath / np.sqrt((breath ** 2).mean()) * np.sqrt((size ** 2).mean())* 6
    x = np.fft.irfft(size * np.exp(2j * np.pi * r.random(len(f))), L)
    # Never a hole or a wave in the loop: the clouds are evened out a little, slowly
    env = np.sqrt(np.maximum(np.fft.irfft(np.fft.rfft(x * x) * np.exp(-(f / 3.0) ** 2), L), 1e-12))
    x = x / (env / env.mean()) ** 0.7
    return Note(np.append(x, x[0]), sr, (0, L), 0, m)


# --- Noises: name and variant instead of a pitch --------------------------------------------------------------------

def brush(what, v=0):
    r = dice('brush', what, v)
    sr = FULL
    if what == 'tap':
        x = hiss(r, sr, 0.24, 700, 5200, WIRE['rise'], 0.030) + 0.6 * hiss(r, sr, 0.24, 1300, 5000, 0.010, 0.070)
        x = sosfilt(butter(1, WIRE['top'], fs=sr, output='sos'), x)
        x = np.tanh(1.3 * x / np.abs(x).max() * 1.8)
        t = np.arange(len(x)) / sr
        for f, tau, a in ((187, 0.05, 0.22), (331, 0.035, 0.14), (455, 0.025, 0.08)):
            x += a * np.exp(-t / tau) * np.sin(2 * np.pi * f * r.uniform(0.98, 1.02) * t)
    else:                               # sweep: long, short
        sec = {'sweep': 0.42, 'swish': 0.24}[what]
        n = int(sec * sr)
        t = np.linspace(0, 1, n)
        # Wires catching in the coat of the skin: many tiny pushes, not even hiss
        push = np.zeros(n)
        k = r.poisson(9000 * sec)
        np.add.at(push, r.integers(0, n, k), r.normal(size=k) * r.lognormal(0, 0.8, k))
        x = sosfilt(butter(1, [1100, 5200], 'band', fs=sr, output='sos'), push)
        x = sosfilt(butter(1, 7000, fs=sr, output='sos'), x)
        x *= np.sin(np.pi * t ** (0.62 if v == 0 else 0.8)) ** 1.5
    return Note(_close(x, sr), sr, None, 0, 60)


def shaker(what, v=0):
    """Seeds in a small gourd, moved by the wrist: they gather and land."""
    r = dice('shaker', what, v)
    sr = FULL
    sec = 0.16 if what == 'soft' else 0.2
    n = int(sec * sr)
    t = np.arange(n) / sr
    land = 0.052 if what == 'soft' else 0.07
    dense = np.exp(-0.5 * ((t - land) / np.where(t < land, 0.022, 0.016)) ** 2) + 0.12 * np.exp(-((t - land * 0.4) / 0.03) ** 2)
    push = (r.random(n) < dense * 0.45) * r.lognormal(0, 0.4, n) * r.choice([-1, 1], n)
    x = np.zeros(n)
    for f, q, g in ((2900, 3.5, 1.0), (4300, 4, 0.8), (6100, 4, 0.45)):
        w = 2 * np.pi * f / sr
        p = np.exp(-w / (2 * q))
        x += g * lfilter([1 - p], [1, -2 * p * np.cos(w), p * p], push)
    return Note(_close(x, sr), sr, None, 0, 60)


def snap(what, v=0):
    """The finger hits the ball of the thumb; the hollow hand answers."""
    r = dice('snap', what, v)
    sr = FULL
    n = int(0.13 * sr)
    t = np.arange(n) / sr
    push = np.zeros(n)
    for at, g in ((0.0, 0.22), (0.0045 + 0.001 * v, 1.0), (0.0062 + 0.001 * v, 0.5)):
        i = int(at * sr)
        w = int(0.0011 * sr)
        push[i:i + w] += g * r.normal(size=w) * np.hanning(w)
    x = np.zeros(n)
    for f, q, g in ((1480 + 90 * v, 7, 1.0), (2150 + 120 * v, 6, 0.6), (3300, 5, 0.3), (720, 4, 0.35)):
        w = 2 * np.pi * f / sr
        p = np.exp(-w / (2 * q))
        x += g * lfilter([1 - p], [1, -2 * p * np.cos(w), p * p], push)
    return Note(_close(x, sr), sr, None, 0, 60)


def _close(x, sr):
    m, k = int(0.0004 * sr) + 1, len(x) // 4
    x = sosfilt(butter(1, 60, 'high', fs=sr, output='sos'), x)
    x[:m] *= np.linspace(0, 1, m)
    x[-k:] *= np.cos(np.linspace(0, np.pi / 2, k)) ** 2
    hump = np.hanning(len(x))
    return x - hump * x.sum() / hump.sum()


# --- The list -----------------------------------------------------------------------------------------------------

@dataclass
class Instrument:
    make: callable
    keys: list                  # pitches in the bank (or names of noises)
    lowest: object = 0
    highest: object = 0
    variants: int = 1
    second: list | None = None  # keys of variant 1 if they are fewer
    level: float = 0.0          # dB against the others at the same strength
    attack: float = 0.0         # s, in the player
    release: float = 0.08       # s, time constant after the note's length
    ring: bool = False          # rings on after its length if nothing damps it
    open: tuple = (900, 9000)   # Hz of the low-pass at strength 0 and 1
    follow: float = 0.4         # how far the low-pass goes with the pitch
    motor: tuple | None = None  # Hz, depth: loudness swings (one oscillator for the whole instrument)
    sour: float = 0.0           # cents: how far single keys are out of tune (always the same ones)
    one: bool = False           # strikes of one instrument cut each other (tremolo)
    noise: bool = False


def every(lo, hi, step):
    return list(range(lo, hi + 1, step))


ALL = {
    'guitar': Instrument(guitar, every(40, 80, 5), 38, 82, release=0.07, open=(520, 9000)),
    'mandolin': Instrument(mandolin, every(57, 87, 5), 55, 89, variants=2, second=[59, 66, 73, 80, 87], level=-2.0, release=0.06, open=(850, 9500)),
    'bass': Instrument(bass, every(30, 54, 6), 28, 57, level=0.0, release=0.07, open=(420, 5000)),
    'feltpiano': Instrument(feltpiano, every(38, 86, 6), 36, 88, release=0.12, open=(420, 6500)),
    'epiano': Instrument(epiano, every(42, 84, 6), 40, 87, release=0.10, open=(420, 6000)),
    'vibraphone': Instrument(vibraphone, every(55, 85, 6), 53, 88, level=-1.0, release=0.35, open=(1200, 7000), motor=(3.4, 0.28)),
    'celesta': Instrument(celesta, every(74, 98, 6), 72, 100, level=-3.0, release=0.3, ring=True, open=(1800, 8000)),
    'accordion': Instrument(accordion, every(50, 86, 6), 48, 88, level=-3.0, attack=0.02, release=0.045, open=(500, 5500)),
    'organ': Instrument(organ, every(54, 84, 6), 52, 87, level=-3.0, attack=0.004, release=0.035, open=(1200, 7000), motor=(5.3, 0.10), sour=5.0),
    'pad': Instrument(pad, every(48, 78, 6), 46, 81, level=-4.0, attack=0.9, release=0.7, open=(500, 3500)),
    'brush': Instrument(brush, ['tap', 'sweep', 'swish'], variants=2, level=-14.0, ring=True, open=(1500, 8000), noise=True),
    'shaker': Instrument(shaker, ['soft', 'long'], variants=2, level=-19.0, ring=True, open=(2500, 9000), noise=True),
    'snap': Instrument(snap, ['snap'], variants=2, level=-15.0, ring=True, open=(1500, 8000), noise=True),
}


def note(name, what, variant=0):
    return ALL[name].make(what, variant)
