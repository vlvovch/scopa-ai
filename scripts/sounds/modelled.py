"""
Kit "b": every sound computed from what happens on the table. A card is a
gram of springy cardboard. It touches the cloth with a corner first (a dull
tick that makes the whole card buzz for a millisecond or two), rocks down flat,
presses out the air under it, and gives the table below a very small push.

Each function makes one variant: (samples, second of the contact one sees).
"""

import numpy as np

from dsp import (
    RATE, add, colour, colour_loop, convolve, curve, db, finish, fit, modes, moving_band, n, pulse, rng, rough, swell, time,
)

MADE = 'b: modelled'

# --- A card ---------------------------------------------------------------------


def _plate():
    """What a sheet of 83 x 50 mm of 0.3 mm cardboard buzzes at: bending along, across and both."""
    along = [85, 235, 461, 762, 1138, 1590, 2115, 2715, 3390, 4140, 4970, 5870, 6850]
    across = [245, 675, 1325, 2190, 3270, 4570, 6090, 7820]
    both = [np.hypot(a, b) * 1.12 for a in along for b in across]
    return np.array(sorted(f for f in along + across + both if 230 < f < 9500))


PLATE = _plate()


def card_buzz(random, q=5.0, size=1.0, tilt=0.0):
    """How a card answers a push. Cardboard rings for hardly more than a few swings (q); `tilt` in dB per octave above 1 kHz."""
    hz = PLATE * size * random.normal(1, 0.02, len(PLATE))
    loud = random.normal(0, 1, len(PLATE)) * db(tilt * np.log2(hz / 1000)) / np.sqrt(len(PLATE))
    return modes([(f, q * random.uniform(0.7, 1.4) / (np.pi * f), a) for f, a in zip(hz, loud)], 0.03)


def tick(random, width, q=5.0, tilt=0.0, size=1.0):
    """A corner or an edge touches something. `width`: how long they push each other, 0.1 ms (hard) to 0.6 ms (soft)."""
    buzz = card_buzz(random, q, size, tilt)
    push = pulse(width * random.uniform(0.85, 1.2))
    x = convolve(push, buzz)
    # The fibres that give way under the contact
    x += 0.35 * fit(convolve(random.normal(0, 1, len(x)) * swell(len(x) / RATE, 0.0002, 0.0012), pulse(width * 0.5)), len(x)) * np.std(x[:200])
    return x / np.sqrt(np.sum(x ** 2))


def unit(x):
    return x / np.sqrt(np.sum(x ** 2) + 1e-20)


def breath(random, seconds, high, low, rise, fall, q=0.7):
    """The air under the card, pressed out through a gap that closes: noise that gets lower and dies away."""
    m = n(seconds)
    hz = low + (high - low) * np.exp(-time(seconds) / (fall * 0.9))
    return unit(moving_band(random.normal(0, 1, m), hz, q) * swell(seconds, rise, fall))


# --- What lies below --------------------------------------------------------------

# Energies are set against each other in dB; 0 is the first contact.
SURFACES = {
    # Felt or cotton on an old walnut top: soft contacts, and hardly anything of the wood below
    'cloth': dict(
        push=0.00032, q=3.2, tilt=-1.5, contacts=(2, 3), rock=(0.004, 0.013), slap=2.0, slap_band=(420, 2600), slap_fall=0.0045,
        breath=-6, breath_from=3600, breath_to=1000, breath_fall=0.010, settle=-17,
        body=[(98, .013, 1), (152, .011, .9), (208, .009, .8), (287, .0075, .7), (395, .006, .6), (540, .0045, .5)], body_push=0.0032, body_level=-13,
        eq=[(60, -14), (130, -6), (300, -1), (600, 0), (3000, 0), (6000, -2.5), (10000, -7), (16000, -16)],
    ),
    # A bare table top: hard contacts, it answers at once and in many voices, the card clatters
    'wood': dict(
        push=0.00013, q=5.0, tilt=-0.5, contacts=(3, 5), rock=(0.003, 0.016), slap=0.5, slap_band=(700, 4200), slap_fall=0.0045,
        breath=-9, breath_from=5200, breath_to=1500, breath_fall=0.009, settle=-18,
        body=[(168, .019, .55), (243, .018, .7), (331, .016, .9), (446, .013, 1), (612, .011, 1), (815, .009, .95), (1090, .007, .8), (1430, .0055, .7),
              (1880, .004, .55), (2470, .003, .45), (3200, .0022, .35)], body_push=0.0007, body_level=-4,
        eq=[(60, -14), (150, -4), (300, 0), (3000, 0), (6000, -1), (10000, -5), (16000, -13)],
    ),
    # Stone gives nothing back but a click
    'stone': dict(
        push=0.00008, q=5.5, tilt=1.0, contacts=(3, 5), rock=(0.002, 0.011), slap=-3.5, slap_band=(1500, 6500), slap_fall=0.0028,
        breath=-9, breath_from=6500, breath_to=2600, breath_fall=0.007, settle=-19,
        body=[(1350, .0025, .35), (2150, .0032, .7), (3380, .0028, 1), (4720, .0022, .8), (6900, .0016, .5)], body_push=0.0002, body_level=-5,
        eq=[(60, -26), (200, -16), (500, -7), (1200, -1), (3000, 0), (8000, 0), (12000, -4), (17000, -13)],
    ),
}


def table(random, on, push):
    """The push goes through to the table top."""
    wobble = random.uniform(0.94, 1.06)
    ring = modes([(f * wobble * random.uniform(0.985, 1.015), d * random.uniform(0.85, 1.15), a * random.uniform(0.7, 1.2)) for f, d, a in on['body']], 0.12)
    return unit(convolve(pulse(push), ring))


def coming_down(random, surface, seconds, hard=0.0, wide=1.0):
    """A card comes to lie flat. `hard` in dB: more of a clap and more table; `wide`: how long it takes to rock down."""
    on = SURFACES[surface]
    x = np.zeros(n(seconds))
    add(x, tick(random, on['push'], on['q'], on['tilt']), 0)
    # Corner after corner comes down, quicker and quicker, the last with the whole card
    rock = random.uniform(*on['rock']) * wide
    others = random.integers(on['contacts'][0], on['contacts'][1] + 1) - 1
    at = rock * np.sort(1 - (1 - (np.arange(others) + random.uniform(0.3, 0.9, others)) / max(others, 1)) ** 1.6)
    for when in at:
        add(x, tick(random, on['push'] * 1.2, on['q'], on['tilt'] - 0.5), when, db(random.uniform(-7, -2)))
    low, high = on['slap_band']
    clap = colour(random.normal(0, 1, n(0.07)) * swell(0.07, 0.0007, on['slap_fall']), [(low / 3, -18), (low, 0), (high, 0), (high * 2.5, -13), (18000, -30)])
    add(x, unit(clap), rock, db(on['slap'] + random.uniform(-1.5, 1.5) + hard))
    add(x, breath(random, 0.11, on['breath_from'] * random.uniform(0.85, 1.15), on['breath_to'] * random.uniform(0.85, 1.15), 0.003, on['breath_fall'] * random.uniform(0.8, 1.25)),
        rock * 0.5, db(on['breath'] + hard * 0.4 + random.uniform(-1.5, 1.5)))
    # It lies, and creeps the last bit
    creep = colour(rough(random, 0.07, 6000, 0.6) * swell(0.07, 0.006, 0.018), [(600, -20), (1800, 0), (5000, 0), (12000, -14)])
    add(x, unit(creep), rock + 0.004, db(on['settle'] + random.uniform(-3, 2)))
    add(x, table(random, on, on['body_push']), rock * 0.85, db(on['body_level'] + hard * 0.7 + random.uniform(-1.5, 1)))
    return colour(x, on['eq'])


# --- The sounds -------------------------------------------------------------------


def land(i, surface):
    random = rng('b', 'land', surface, i)
    seconds = {'cloth': 0.1, 'wood': 0.11, 'stone': 0.075}[surface] * random.uniform(0.92, 1.08)
    return finish(coming_down(random, surface, seconds), seconds, fade_out=seconds * 0.5), 0


def smack(i, surface):
    """All of the card at once, with the hand behind it."""
    random = rng('b', 'smack', surface, i)
    seconds = {'cloth': 0.16, 'wood': 0.17, 'stone': 0.1}[surface]
    x = coming_down(random, surface, seconds, hard=5.5, wide=0.22)
    # The hand: fingertips on the table a moment later, dull
    m = n(0.09)
    hand = colour(random.normal(0, 1, m) * swell(0.09, 0.0012, 0.006), [(60, -14), (140, -5), (300, 0), (900, -1), (1800, -9), (5000, -26)])
    add(x, unit(hand), random.uniform(0.004, 0.008), db({'cloth': 0.5, 'wood': 0.5, 'stone': 0}[surface]))
    # The air is driven out much faster
    add(x, breath(random, 0.13, 4200, 1300, 0.002, 0.014), 0.002, db({'cloth': 0, 'wood': -2, 'stone': -5}[surface]))
    return finish(x, seconds, fade_out=seconds * 0.5), 0


def flick(i):
    """The thumb pushes a card off the pack: it rubs along the next one, faster and faster, springs free, and that is all."""
    random = rng('b', 'flick', i)
    slip = random.uniform(0.012, 0.022)
    seconds = slip + 0.034
    m = n(seconds)
    # Brighter as it gets faster, but only a little: a wide sweep is taken for a small coin (README.md)
    hz = random.uniform(1900, 2500) * 1.7 ** np.clip(time(seconds) / slip, 0, 1)
    fibres = 0.7 * rough(random, seconds, 12000, 0.6) + 0.6 * random.normal(0, 1, m)
    strength = curve(seconds, [(0, 0.45), (slip * 0.6, 0.7), (slip * 0.95, 1.0), (slip + 0.002, 0.3), (slip + 0.009, 0.03), (seconds, 0)])
    x = 0.7 * unit(moving_band(fibres, hz, 0.45) * strength)
    add(x, tick(random, 0.0002, 3.2, -1), 0, db(random.uniform(-10, -7)))
    # Bent for a moment, it springs back
    add(x, tick(random, 0.00014, 3.2, -0.5, size=random.uniform(0.9, 1.1)), slip, db(random.uniform(-1, 1)))
    x = colour(x, [(100, -24), (300, -9), (700, -2), (1200, 0), (5500, 0), (9000, -4), (15000, -14)])
    return finish(x, seconds, fade_out=0.022), 0


def join(i):
    """A card slips between others: two smooth faces, hardly any pressure."""
    random = rng('b', 'join', i)
    seconds = random.uniform(0.075, 0.1)
    t = time(seconds)
    top = seconds * random.uniform(0.25, 0.4)
    hz = 2300 + 1500 * np.sin(np.pi * np.clip(t / (seconds * 0.9), 0, 1)) * random.uniform(0.8, 1.2)
    fibres = 0.7 * rough(random, seconds, 9000, 0.5) + 0.6 * random.normal(0, 1, len(t))
    x = unit(moving_band(fibres, hz, 0.8) * curve(seconds, [(0, 0.35), (0.002, 0.5), (top, 1), (seconds * 0.62, 0.45), (seconds, 0)]) ** 1.3)
    # Its edge touches the fan, and it comes to rest against the thumb
    add(x, tick(random, 0.00045, 3.2, -1.5), 0, db(random.uniform(-14, -11)))
    add(x, tick(random, 0.0005, 3.2, -2), seconds * random.uniform(0.5, 0.62), db(random.uniform(-13, -10)))
    x = colour(x, [(120, -24), (350, -11), (800, -3), (1500, 0), (4000, 0), (7000, -6), (14000, -20)])
    return finish(x, seconds, fade_out=seconds * 0.4), 0


# Loudness and brightness of the friction are the engine's, by the speed of the card: this is one at an ordinary pace.
# Measured on the recorded cards: hardly rougher than noise, only a little more uneven from one thousandth of a second to the next
RUB = {
    'cloth': dict(seconds=1.07, per_second=9000, hiss=0.9, eq=[(120, -30), (400, -17), (1000, -6), (1800, 0), (3600, 0), (6000, -4), (9000, -9), (16000, -21)]),
    'wood': dict(seconds=1.03, per_second=6500, hiss=0.8, eq=[(150, -30), (350, -13), (900, -4), (2200, 0), (5200, 0), (8500, -5), (16000, -20)]),
    'stone': dict(seconds=0.99, per_second=6500, hiss=0.9, eq=[(200, -40), (900, -20), (2200, -5), (3800, 0), (7500, 0), (11000, -5), (17000, -18)]),
}


def rub(i, surface):
    random = rng('b', 'rub', surface, i)
    what = RUB[surface]
    seconds = what['seconds'] + 0.06 * i
    m = n(seconds)
    x = rough(random, seconds, what['per_second'], 0.45) + what['hiss'] * random.normal(0, 1, m)
    # The card sticks a little here and slips a little there: slow and fast unevenness that closes in itself
    grip = np.zeros(m)
    phase = 2 * np.pi * np.arange(m) / m
    for k in range(3, 260):
        grip += np.sin(k * phase + random.uniform(0, 2 * np.pi)) * k ** -0.35 * random.rayleigh(1)
    grip = grip / grip.std()
    x = colour_loop(x * db(1.5 * np.clip(grip, -2.2, 2.2)), what['eq'])
    return x - x.mean(), 0


def packet(i):
    """A few cards dropped on a pile: they come down one upon the other within a fiftieth of a second."""
    random = rng('b', 'packet', i)
    seconds = 0.13
    x = np.zeros(n(seconds))
    cards = random.integers(4, 8)
    span = random.uniform(0.015, 0.028)
    at = span * np.concatenate(([0], np.sort(random.uniform(0.12, 1, cards - 1) ** 0.85)))
    for k, when in enumerate(at):
        add(x, tick(random, 0.00026, 3.6, -1.2), when, db(random.uniform(-6, 0) if k else -1))
    # The pile takes them: many sheets with air between them, dull
    clap = colour(random.normal(0, 1, n(0.09)) * swell(0.09, 0.004, 0.008), [(150, -16), (450, 0), (2400, 0), (5000, -7), (14000, -26)])
    add(x, unit(clap), 0.003, db(3.0))
    add(x, breath(random, 0.12, 3800, 1000, 0.005, 0.013), span * 0.4, db(-2))
    body = modes([(f * random.uniform(0.95, 1.05), d, a) for f, d, a in [(118, .018, .9), (172, .016, 1), (246, .013, .9), (355, .009, .7), (500, .006, .5)]], 0.12)
    add(x, unit(convolve(pulse(0.004), body)), span * 0.5, db(-6))
    x = colour(x, [(60, -14), (130, -6), (300, -1), (600, 0), (3500, 0), (6000, -3), (10000, -8), (16000, -18)])
    return finish(x, seconds, fade_out=0.07), 0


def square(i):
    """Forty cards pushed into line between two hands, and the edge of the pack knocked on the table."""
    random = rng('b', 'square', i)
    tap = random.uniform(0.2, 0.26)
    seconds = tap + 0.17
    x = np.zeros(n(seconds))
    # Edges slip past each other, in little runs: more and more of them, until all are in line
    when = 0.0
    while when < tap - 0.03:
        run = random.integers(2, 6)
        for k in range(run):
            t = when + k * random.uniform(0.0022, 0.005)
            if t < tap - 0.012:
                loud = np.interp(t, [0, tap * 0.55, tap * 0.85, tap], [-3, 1, -1, -7])
                add(x, tick(random, 0.0002, 4.0, -0.3, size=random.uniform(0.9, 1.25)), t, db(loud + random.uniform(-6, 2)))
        when += run * 0.004 + random.uniform(0.01, 0.03)
    slide = moving_band(0.7 * rough(random, tap, 9000, 0.6) + 0.6 * random.normal(0, 1, n(tap)), np.full(n(tap), 3000.0), 0.7)
    slide *= curve(tap, [(0, 0.3), (tap * 0.3, 0.9), (tap * 0.75, 1), (tap * 0.93, 0.15), (tap, 0)])
    add(x, unit(slide), 0, db(5))
    # The knock: ninety grams on edge, through the cloth. Heavier than a card, but paper all the same
    for k, t in enumerate([0, random.uniform(0.0015, 0.004), random.uniform(0.005, 0.009)]):
        add(x, tick(random, 0.0003, 3.5, -1), tap + t, db([2, -1, -4][k]))
    knock = colour(random.normal(0, 1, n(0.06)) * swell(0.06, 0.0006, 0.006), [(150, -14), (450, 0), (2200, 0), (4500, -6), (14000, -26)])
    add(x, unit(knock), tap, db(3))
    body = modes([(f * random.uniform(0.96, 1.04), d, a) for f, d, a in [(112, .024, .8), (163, .022, 1), (231, .019, 1), (322, .014, .8), (468, .010, .6), (690, .006, .4)]], 0.15)
    add(x, unit(convolve(pulse(0.002), body)), tap, db(-3))
    x = colour(x, [(60, -9), (120, -2), (300, 0), (4500, 0), (8000, -4), (12000, -10), (17000, -20)])
    return finish(x, seconds, fade_out=0.08), tap


# An old gold piece, 25 mm across: what a free disc rings at, relative to the lowest, how loud and how long
DISC = [(1.0, .6, .036), (1.724, .8, .034), (2.327, 1, .032), (3.90, .6, .018), (4.09, .6, .017)]
LOWEST = [3350, 3750, 3050, 4050]


def hops(random):
    """When it strikes, and how hard (dB): it jumps once, then clatters from edge to edge, sooner and sooner, until it lies."""
    at, loud, gap = [0.0], [0.0], random.uniform(0.05, 0.075)
    while gap > 0.009:
        at.append(at[-1] + gap * random.uniform(0.8, 1.2))
        loud.append(-3.0 * len(loud) ** 0.8 + random.uniform(-3, 3))
        gap *= random.uniform(0.6, 0.78)
    return at, loud


def ringing(random, i, seconds, strike):
    """The coin as it clatters. `strike(k)`: the push of the k-th blow."""
    lowest = LOWEST[i % 4] * random.uniform(0.98, 1.02)
    # The stamped picture makes the disc uneven: every tone is two that beat with each other
    tones = []
    for ratio, level, fall in DISC:
        f, split = lowest * ratio * random.uniform(0.985, 1.015), random.uniform(0.004, 0.014)
        tones += [(f * (1 - split), fall, level), (f * (1 + split), fall * 0.85, level)]
    x = np.zeros(n(seconds))
    at, loud = hops(random)
    for k, when in enumerate(at):
        # Another point of the rim is struck, so another mixture sounds; and what still rang is choked
        x[n(when):] *= 0.35 if k else 1
        ring = modes([(f, fall * random.uniform(0.8, 1.2), level * random.uniform(0.25, 1) * random.choice([-1, 1])) for f, fall, level in tones], seconds)
        add(x, unit(convolve(strike(k), ring)), when, db(loud[k]))
    # On the cloth, it is over quickly
    t = time(seconds)
    return x * np.where(t < at[-1], 1, np.exp(-(t - at[-1]) / 0.03)), list(zip(at, loud))


def coin(i):
    random = rng('b', 'coin', i)
    seconds = 0.34
    x, at = ringing(random, i, seconds, lambda k: pulse(0.00006))
    for when, loud in at:
        # Metal on cloth over wood: a clack without a pitch of its own, and a dull one below
        clack = colour(random.normal(0, 1, n(0.02)) * swell(0.02, 0.0002, 0.0016), [(300, -16), (1200, -3), (3000, 0), (9000, 0), (15000, -12)])
        thud = colour(random.normal(0, 1, n(0.03)) * swell(0.03, 0.0005, 0.004), [(120, -10), (350, 0), (1200, -4), (4000, -16), (14000, -34)])
        add(x, unit(clack), when, db(loud + 1))
        add(x, unit(thud), when, db(loud - 3))
    x = colour(x, [(60, -16), (200, -4), (600, 0), (2500, 0), (7000, -1), (11000, -5), (17000, -16)])
    return finish(x, seconds, fade_out=0.1), 0


def sweep(p, top):
    """How fast the broom moves, by the share of the stroke: quicker and quicker, then up and away."""
    rising = 0.08 + 0.92 * np.sin(np.pi / 2 * np.clip(p / top, 0, 1)) ** 1.3
    falling = np.cos(np.pi / 2 * np.clip((p - top) / (1 - top), 0, 1)) ** 1.2
    return np.where(p < top, rising, falling)


BROOM_EQ = [(150, -30), (450, -14), (1000, -4), (2000, 0), (7000, 0), (11000, -3), (15000, -9), (19000, -22)]


def broom(i):
    """Some hundred straws drag over the cloth, each catching and springing free all the time."""
    random = rng('b', 'broom', i)
    seconds = random.uniform(0.64, 0.74)
    t = time(seconds)
    speed = sweep(t / seconds, random.uniform(0.58, 0.66))
    m = len(t)
    x = np.zeros(m)
    # Straws of several thicknesses, each with its pitch: a rustle of very many, and a few thick ones that one hears singly
    for hz in np.geomspace(1500, 11000, 7):
        for per_second, heavy, level in [(9000, 0.4, 1.0), (700, 0.7, 0.45)]:
            count = random.poisson(per_second * seconds)
            at = random.integers(0, m, count)
            at = at[random.random(count) < 0.15 + 0.85 * speed[at]]
            clicks = np.zeros(m)
            np.add.at(clicks, at, random.choice([-1.0, 1.0], len(at)) * random.lognormal(0, heavy, len(at)) * (0.3 + 0.7 * speed[at]))
            straw = modes([(hz * random.uniform(0.75, 1.33), 0.5 / hz, random.choice([-1, 1])) for _ in range(9)], 0.004)
            x += level * unit(convolve(clicks, straw, m))
    # The cloth under them
    under = moving_band(random.normal(0, 1, m), 900 + 1500 * speed, 0.7) * speed
    add(x, unit(under), 0, 0.9)
    return finish(colour(x, BROOM_EQ) * (0.4 + 0.6 * speed), seconds, fade_in=0.001, fade_out=0.08), 0


def make(name, i, surface):
    if name in ('land', 'smack', 'rub'):
        return {'land': land, 'smack': smack, 'rub': rub}[name](i, surface)
    return {'flick': flick, 'join': join, 'packet': packet, 'square': square, 'coin': coin, 'broom': broom}[name](i)
