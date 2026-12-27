"""
Kit "a": cut from the recordings the 2D table plays, Casino Audio by Kenney
(CC0), in public/sounds. Only the instants in which a card touches something
are used, without the boom of the air that hit the microphone; they are laid
together anew, a little higher or lower each time.

The broom and the coin of the 2D table are not touched: where they come from is
not written down anywhere. The broom here is made of sliding cards, and the coin
rings when a recorded chip strikes it.
"""

import subprocess
from functools import lru_cache
from pathlib import Path

import numpy as np

from dsp import RATE, add, colour, colour_loop, convolve, curve, db, finish, fit, highpass, modes, n, resample, rng, swell, time
from modelled import BROOM_EQ, SURFACES, ringing, sweep, unit

MADE = 'a: cut from Casino Audio by Kenney (CC0)'
RECORDINGS = Path(__file__).resolve().parents[2] / 'public' / 'sounds'

# (file, first and last millisecond)
# One card slips off the thumb and springs against the next: from the two riffles
TICKS = [
    ('card-fan-2', 160, 167), ('card-fan-2', 268, 277), ('card-fan-2', 701, 708), ('card-fan-2', 736, 743), ('card-fan-2', 763, 770), ('card-fan-2', 781, 789),
    ('card-fan-2', 820, 827), ('card-fan-2', 838, 846), ('card-fan-2', 872, 880), ('card-fan-2', 933, 940), ('card-fan-1', 31, 38), ('card-fan-1', 99, 106),
    ('card-fan-1', 211, 219), ('card-fan-1', 232, 239), ('card-fan-1', 274, 281), ('card-fan-1', 310, 317), ('card-fan-1', 325, 332), ('card-fan-1', 358, 366),
    ('card-fan-1', 387, 395), ('card-fan-1', 427, 435),
]
# A card meets the table
HITS = [
    ('card-place-2', 197, 222), ('card-place-1', 170, 192), ('card-shove-1', 119, 142), ('card-slide-1', 153, 180), ('card-shove-2', 209, 224),
    ('card-place-2', 149, 166), ('card-place-1', 158, 168), ('card-slide-2', 66, 90),
]
# The sharp ones among them, and the pack knocked on the table at the end of the riffles
HARD = [('card-place-1', 158, 168), ('card-place-2', 197, 222), ('card-shove-1', 119, 142), ('card-slide-1', 153, 180)]
KNOCKS = [('card-fan-2', 1053, 1090), ('card-fan-1', 579, 606), ('card-place-2', 197, 222)]
# A card slides
SLIDES = [('card-shove-1', 166, 236), ('card-shove-1', 386, 448), ('card-shove-2', 226, 314), ('card-shove-2', 393, 443)]
CHIPS = [('chips-stack-1', 82, 90), ('chips-stack-1', 90, 100), ('chips-stack-4', 42, 52), ('chips-stack-4', 53, 62)]


@lru_cache(None)
def recording(name):
    raw = subprocess.run(
        ['ffmpeg', '-v', 'error', '-i', str(RECORDINGS / f'{name}.mp3'), '-f', 'f32le', '-ac', '2', '-ar', str(RATE), '-'], capture_output=True, check=True,
    ).stdout
    # One microphone only: the two hear the same card at different times
    return highpass(np.frombuffer(raw, '<f4').reshape(-1, 2)[:, 0].astype(float), 170, 3)


def cut(piece, attack=True):
    name, first, last = piece
    x = recording(name)[n(first / 1000):n(last / 1000)]
    if attack:
        # From the blow on: what the encoder smeared before it goes
        begin = np.argmax(np.abs(x) > 0.3 * np.abs(x).max())
        x = x[max(0, begin - n(0.0003)):].copy()
        x[:n(0.0002)] *= np.linspace(0, 1, n(0.0002))
    else:
        x = x.copy()
    m = len(x) // 3
    x[-m:] *= np.cos(np.linspace(0, np.pi / 2, m)) ** 2
    return unit(x)


def pick(random, pieces, count=1):
    return [pieces[k] for k in random.permutation(len(pieces))[:count]]


def varied(random, piece, spread=0.07, low=1.0):
    """The same touch by another card."""
    return unit(resample(cut(piece), low * random.uniform(1 - spread, 1 + spread)))


def even(x):
    """Without the pitch that the recorded table gave it (a ridge at 2 kHz): how bright it is, is decided later."""
    power = np.abs(np.fft.rfft(x)) ** 2
    hz = np.fft.rfftfreq(len(x), 1 / RATE)
    middle = np.geomspace(1400, 13000, 28)
    points = [(f, 10 * np.log10(power[(hz > f / 1.13) & (hz < f * 1.13)].mean())) for f in middle]
    return unit(colour(x, [(f, points[len(points) // 2][1] - level) for f, level in points])) * np.sqrt(len(x))


@lru_cache(None)
def friction():
    """The four slides, made equally loud all along: raw material for whatever rubs."""
    out = []
    for piece in SLIDES:
        x = cut(piece, attack=False)
        x = x[: len(x) * 2 // 3] if piece[1] == 166 else x
        level = np.sqrt(np.convolve(x ** 2, np.hanning(n(0.02)) / np.hanning(n(0.02)).sum(), 'same'))
        x = x / np.maximum(level, level.max() * 0.1)
        # Single ticks in it would come back again and again
        out.append(even(np.tanh(x / 3.2) * 3.2))
    return out


def sliding(random, seconds, spread=0.12, low=1.0, loop=False):
    """As much friction as is wanted, laid together from short pieces that overlap."""
    m = n(seconds)
    x = np.zeros(m)
    # Each fades in while the one before fades out; none is heard twice in a row
    step = 0.017
    count = int(np.ceil(seconds / step))
    step = seconds / count
    window = np.sin(np.pi * np.arange(n(2 * step)) / n(2 * step))
    before = -1
    for k in range(count + (0 if loop else 1)):
        which = random.choice([w for w in range(len(SLIDES)) if w != before])
        before = which
        source = friction()[which]
        need = int(len(window) * 1.35 * max(low, 1)) + 8
        begin = random.integers(0, max(1, len(source) - need))
        grain = fit(resample(source[begin:begin + need], low * random.uniform(1 - spread, 1 + spread)), len(window)) * window * random.choice([-1, 1])
        at = int(k * step * RATE) - (0 if loop else n(step))
        index = np.arange(at, at + len(window))
        if loop:
            np.add.at(x, index % m, grain)
        else:
            ok = (index >= 0) & (index < m)
            x[index[ok]] += grain[ok]
    return x


def below(random, on, blow, soft):
    """The table answers to the recorded blow itself."""
    ring = modes([(f * random.uniform(0.96, 1.04), d, a * random.uniform(0.7, 1.2)) for f, d, a in on['body']], 0.12)
    return unit(convolve(np.convolve(np.abs(blow), np.hanning(n(soft)) / n(soft)), ring))


EQ = {
    'cloth': [(60, -16), (150, -7), (300, -1), (600, 0), (3000, 0), (6000, -3), (10000, -8), (16000, -17)],
    'wood': [(60, -16), (150, -5), (300, 0), (3000, 0), (6000, -1), (10000, -5), (16000, -13)],
    'stone': [(60, -30), (300, -16), (700, -6), (1500, 0), (3500, 1), (9000, 0), (17000, -12)],
}


def land(i, surface):
    random = rng('a', 'land', surface, i)
    on = SURFACES[surface]
    seconds = {'cloth': 0.1, 'wood': 0.11, 'stone': 0.075}[surface] * random.uniform(0.92, 1.08)
    x = np.zeros(n(seconds))
    # An edge first, then the card
    edge = varied(random, TICKS[(i * 3 + 1) % len(TICKS)] if surface != 'stone' else CHIPS[i % 4])
    flat = varied(random, HITS[i % len(HITS)], 0.06, {'cloth': 0.97, 'wood': 1.03, 'stone': 1.12}[surface])
    rock = random.uniform(0.004, 0.012)
    add(x, edge, 0, db(random.uniform(-3, 0)))
    add(x, flat, rock, 1)
    if surface != 'cloth':
        # On something hard it clatters
        for k, piece in enumerate(pick(random, TICKS, 2)):
            add(x, varied(random, piece, 0.1, 1.1), rock + random.uniform(0.004, 0.009) * (k + 1), db(random.uniform(-9, -4)))
    # The air under it goes, and it creeps a little
    add(x, unit(sliding(random, 0.09, low=0.8) * swell(0.09, 0.004, 0.011)), rock * 0.6, db({'cloth': -8, 'wood': -11, 'stone': -13}[surface]))
    add(x, below(random, on, flat, on['body_push']), rock, db(on['body_level'] - 1))
    return finish(colour(x, EQ[surface]), seconds, fade_out=seconds * 0.5), 0


def smack(i, surface):
    random = rng('a', 'smack', surface, i)
    on = SURFACES[surface]
    seconds = {'cloth': 0.16, 'wood': 0.17, 'stone': 0.1}[surface]
    x = np.zeros(n(seconds))
    first = varied(random, HARD[i % len(HARD)], 0.05)
    add(x, first, 0, 1)
    add(x, varied(random, HARD[(i + 1) % len(HARD)], 0.05, 0.86), random.uniform(0.0008, 0.002), db(-1))
    add(x, varied(random, HITS[(i + 4) % len(HITS)], 0.05, 0.8), random.uniform(0.004, 0.008), db(-3))
    add(x, unit(sliding(random, 0.13, low=0.72) * swell(0.13, 0.002, 0.014)), 0.002, db({'cloth': -5, 'wood': -7, 'stone': -10}[surface]))
    add(x, below(random, on, first, on['body_push']), 0.0005, db(on['body_level'] + 3))
    return finish(colour(x, EQ[surface]), seconds, fade_out=seconds * 0.5), 0


def flick(i):
    random = rng('a', 'flick', i)
    slip = random.uniform(0.012, 0.022)
    seconds = slip + 0.034
    x = np.zeros(n(seconds))
    strength = curve(seconds, [(0, 0.45), (slip * 0.6, 0.7), (slip * 0.95, 1.0), (slip + 0.002, 0.3), (slip + 0.009, 0.03), (seconds, 0)])
    add(x, unit(sliding(random, seconds) * strength), 0, db(-4))
    add(x, varied(random, TICKS[(i * 2) % len(TICKS)], 0.08), 0, db(random.uniform(-10, -7)))
    add(x, varied(random, TICKS[(i * 2 + 7) % len(TICKS)], 0.08, 1.05), slip, db(random.uniform(-1, 1)))
    return finish(colour(x, [(100, -24), (300, -9), (700, -2), (1200, 0), (5500, 0), (9000, -4), (15000, -14)]), seconds, fade_out=0.022), 0


def join(i):
    random = rng('a', 'join', i)
    seconds = random.uniform(0.075, 0.1)
    top = seconds * random.uniform(0.25, 0.4)
    x = unit(sliding(random, seconds, low=0.8) * curve(seconds, [(0, 0.35), (0.002, 0.5), (top, 1), (seconds * 0.62, 0.45), (seconds, 0)]) ** 1.3)
    a, b = pick(random, TICKS, 2)
    add(x, varied(random, a, 0.08, 0.85), 0, db(random.uniform(-12, -9)))
    add(x, varied(random, b, 0.08, 0.8), seconds * random.uniform(0.5, 0.62), db(random.uniform(-12, -9)))
    return finish(colour(x, [(120, -24), (350, -11), (800, -3), (1500, 0), (4000, 0), (7000, -6), (14000, -20)]), seconds, fade_out=seconds * 0.4), 0


def rub(i, surface):
    random = rng('a', 'rub', surface, i)
    seconds = {'cloth': 1.07, 'wood': 1.03, 'stone': 0.99}[surface] + 0.06 * i
    x = sliding(random, seconds, 0.15, {'cloth': 0.78, 'wood': 0.95, 'stone': 1.1}[surface], loop=True)
    x = colour_loop(x, {
        'cloth': [(120, -30), (400, -14), (1000, -4), (1800, 0), (3600, 0), (6000, -4), (9000, -9), (16000, -21)],
        'wood': [(150, -30), (350, -12), (900, -2), (2200, 0), (5200, 0), (8500, -5), (16000, -20)],
        'stone': [(200, -40), (900, -20), (2200, -5), (3800, 0), (7500, 0), (11000, -5), (17000, -18)],
    }[surface])
    return x - x.mean(), 0


def packet(i):
    random = rng('a', 'packet', i)
    seconds = 0.13
    x = np.zeros(n(seconds))
    span = random.uniform(0.015, 0.028)
    at = span * np.concatenate(([0], np.sort(random.uniform(0.12, 1, random.integers(4, 7)) ** 0.85)))
    for k, (when, piece) in enumerate(zip(at, pick(random, TICKS + HITS, len(at)))):
        add(x, varied(random, piece, 0.08, 0.86), when, db(random.uniform(-6, 0) if k else -1))
    thud = varied(random, HITS[(i * 3 + 1) % len(HITS)], 0.05, 0.7)
    add(x, colour(thud, [(150, -6), (400, 0), (1500, 0), (4000, -8), (12000, -24)]), span * 0.5, db(2))
    add(x, unit(sliding(random, 0.11, low=0.75) * swell(0.11, 0.006, 0.013)), span * 0.3, db(-5))
    body = modes([(f * random.uniform(0.95, 1.05), d, a) for f, d, a in [(118, .018, .9), (172, .016, 1), (246, .013, .9), (355, .009, .7), (500, .006, .5)]], 0.12)
    add(x, unit(convolve(np.convolve(np.abs(thud), np.hanning(n(0.004)) / n(0.004)), body)), span * 0.5, db(-7))
    return finish(colour(x, [(60, -14), (130, -6), (300, -1), (600, 0), (3500, 0), (6000, -3), (10000, -8), (16000, -18)]), seconds, fade_out=0.07), 0


def square(i):
    random = rng('a', 'square', i)
    tap = random.uniform(0.2, 0.26)
    seconds = tap + 0.17
    x = np.zeros(n(seconds))
    when = 0.0
    while when < tap - 0.03:
        run = random.integers(2, 6)
        for k, piece in enumerate(pick(random, TICKS, run)):
            t = when + k * random.uniform(0.0025, 0.0055)
            if t < tap - 0.012:
                loud = np.interp(t, [0, tap * 0.55, tap * 0.85, tap], [-3, 1, -1, -7])
                add(x, varied(random, piece, 0.12, 1.0), t, db(loud + random.uniform(-6, 2)))
        when += run * 0.004 + random.uniform(0.01, 0.03)
    slide = sliding(random, tap, low=0.9) * curve(tap, [(0, 0.3), (tap * 0.3, 0.9), (tap * 0.75, 1), (tap * 0.93, 0.15), (tap, 0)])
    add(x, unit(slide), 0, db(4))
    knock = varied(random, KNOCKS[i % len(KNOCKS)], 0.04, 0.88)
    add(x, knock, tap, db(5))
    add(x, varied(random, HITS[(i * 2 + 3) % len(HITS)], 0.05, 0.75), tap + random.uniform(0.001, 0.003), db(0))
    body = modes([(f * random.uniform(0.96, 1.04), d, a) for f, d, a in [(112, .024, .8), (163, .022, 1), (231, .019, 1), (322, .014, .8), (468, .010, .6), (690, .006, .4)]], 0.15)
    add(x, unit(convolve(np.convolve(np.abs(knock), np.hanning(n(0.002)) / n(0.002)), body)), tap, db(-4))
    return finish(colour(x, [(60, -9), (120, -2), (300, 0), (4500, 0), (8000, -4), (12000, -10), (17000, -20)]), seconds, fade_out=0.08), tap


def coin(i):
    random = rng('a', 'coin', i)
    seconds = 0.34
    blows = [varied(random, CHIPS[(i + k) % 4], 0.08) for k in range(12)]
    # Only the first thousandth of a second strikes the coin: a chip has a voice of its own
    x, at = ringing(random, i, seconds, lambda k: blows[k][:n(0.0012)] * np.hanning(2 * n(0.0012))[n(0.0012):])
    for k, (when, loud) in enumerate(at):
        add(x, blows[k], when, db(loud - 1))
        thud = varied(random, HITS[(i + 2 * k) % len(HITS)], 0.05, 0.8)
        add(x, colour(thud, [(150, 0), (900, 0), (2500, -10), (9000, -28)]), when, db(loud - 3))
    return finish(colour(x, [(60, -16), (200, -4), (600, 0), (2500, 0), (7000, -1), (11000, -5), (17000, -16)]), seconds, fade_out=0.1), 0


def broom(i):
    random = rng('a', 'broom', i)
    seconds = random.uniform(0.64, 0.74)
    t = time(seconds)
    speed = sweep(t / seconds, random.uniform(0.58, 0.66))
    # Many cards sliding at once, thin and thick, and a crackle of edges among them
    x = np.zeros(len(t))
    for low, level in [(0.7, 0.6), (1.0, 0.9), (1.4, 1.0), (1.8, 0.8)]:
        x += level * unit(sliding(random, seconds, 0.2, low))
    crackle = np.zeros(len(t))
    for when in random.uniform(0, seconds * 0.95, int(1200 * seconds)):
        if random.random() < 0.1 + 0.9 * speed[n(when) - 1]:
            piece = cut(TICKS[random.integers(len(TICKS))])
            add(crackle, highpass(resample(piece[:n(0.004)], random.uniform(0.9, 2.4)), 1200), when, random.lognormal(0, 0.5))
    x = unit(x) + 0.5 * unit(crackle)
    return finish(colour(x, BROOM_EQ) * (0.08 + 0.92 * speed ** 1.4), seconds, fade_in=0.001, fade_out=0.08), 0


def make(name, i, surface):
    if name in ('land', 'smack', 'rub'):
        return {'land': land, 'smack': smack, 'rub': rub}[name](i, surface)
    return {'flick': flick, 'join': join, 'packet': packet, 'square': square, 'coin': coin, 'broom': broom}[name](i)
