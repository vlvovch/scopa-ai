"""
Claude: the warm friend. Electric piano and nylon guitar, nothing else: the vibraphone is Esperto's. D major, 4/4, about 73. Made up here.

One cell goes through everything: a small step or third down, then a fourth up ("A F# B"), as if somebody thinks aloud.
In the harmony mostly one voice moves at a time.

    think   8 bars  the main tune on the guitar (or the piano), over D  F#m/C#  Bm  G | Em  A  Bm G  D, or another tune over G  F#m  Em  Bm | C  G/B  A  D
    wander  8 or 6  away into the flat keys, Bb  F/A  Gm  Am | Bb  C  A  D; broken chords on the guitar, the electric piano sings
    stairs  8       the bass goes down the scale, G F# E D | C B A D; the guitar in sixths
    ponder  10      no tune: five notes going round in a bar of eight, one voice changes a bar; single guitar notes
    home    7       four bars on the way there, the beginning of the main tune once more over a G that turns minor, and home
Each begins so that it can follow a D or silence, and ends on D with air.
"""
import numpy as np

import instruments as I
from render import Score

BAR = 4


class Terrace:
    def __init__(self, seed, up, bpm=73):
        """`up`: so many semitones, D is 0."""
        self.r = np.random.default_rng(seed)
        self.s = Score(bpm=bpm, venue='terrazza', seed=seed, wet=2.4, human=1.5)
        self.s.mix('epiano', pan=-0.12, db=-3.5, bright=1.35, motor=[1.05, 0.12])
        self.s.mix('guitar', pan=0.2, db=2.5, bright=1.1, wet=1.2)
        self.up = up
        self.turns = [(0, bpm)]     # (beat, bpm)
        self.bpm = bpm

    # --- small things

    def maybe(self, p):
        return self.r.random() < p

    def one(self, *what):
        return what[int(self.r.integers(len(what)))]

    def bell(self, bar, at, n, d=3, v=0.34, by='epiano'):
        """A single high note into the air, one and never two: two from a vibraphone were a door bell."""
        self.s.play(by, bar * BAR + at, n, d, v * (1.0 if by == 'epiano' else 1.1), pan=-.35 if by == 'epiano' else .2)

    def keys(self, bar, chord, pattern, v=0.4, until=BAR, by='epiano'):
        """`pattern`: (beat, voice); everything rings until the pedal changes."""
        chord = chord.split()
        for at, k in pattern:
            self.s.play(by, bar * BAR + at, chord[k], min(until - at - 0.04, 3.2 if k == 0 and until < 6 else 9), v * (0.95 if k == 0 else 0.92 if k == 1 else 1.0))

    def breathe(self, end, back, deep=5):
        """The tempo gives a little at the end of a section."""
        b = self.bpm
        self.turns += [(end - 5, b), (end, b - deep), (end + back, b)]

    # --- the sections

    def think(self, by='guitar', side=0):
        home = ['D3 A3 E4 F#4', 'C#3 A3 E4 F#4', 'B2 A3 D4 F#4', 'G2 B3 D4 F#4', 'E3 B3 D4 G4', 'A2 B3 D4 G4', 'B2 A3 D4 F#4', 'D3 A3 E4 F#4']
        away = ['G2 B3 D4 F#4', 'F#3 A3 C#4 E4', 'E3 B3 D4 F#4', 'B2 A3 D4 F#4', 'C3 B3 E4 G4', 'B2 B3 D4 G4', 'A2 G3 C#4 E4', 'D3 A3 E4 F#4']
        ch = away if side else home
        asks = self.one([(0, 0), (.5, 1), (1.5, 2), (3, 3), (3.5, 2)], [(0, 0), (.5, 1), (1.5, 3), (3, 2), (3.5, 1)], [(0, 0), (1.5, 1), (3, 3), (3.5, 2)])
        rests = self.one([(0, 0), (.5, 1), (1, 2), (2, 3), (2.5, 2), (3.5, 1)], [(0, 0), (.5, 1), (1, 2), (2.5, 3), (3, 2)], [(0, 0), (1, 1), (2, 2), (2.5, 3), (3.5, 2)])
        for b, c in enumerate(ch):
            if b == 5 and not side:         # the suspended fourth goes home by itself, in the middle of the bar
                self.keys(b, c, [(0, 0), (.5, 1), (1, 3)])
                self.s.play('epiano', b * BAR + .02, 'D4', 1.96, .33)
                self.s.play('epiano', b * BAR + 2, 'C#4', 1.95, .38).play('epiano', b * BAR + 3, 'G4', .95, .33)
            elif b == 6 and not side:       # two chords
                self.keys(b, c, [(0, 0), (.5, 1), (1, 2)], until=2)
                self.keys(b, 'G2 B3 D4', [(2, 0), (3, 1), (3.5, 2)])
            elif b == 7:                    # home, and air
                self.keys(b, c, [(0, 0), (.5, 1), (1.5, 2)], until=7.9)
            else:
                self.keys(b, c, rests if b % 2 else asks)
        tune = [(1, 'A4', 1, .5), (2, 'F#4', .5, .44), (2.5, 'B4', 1.5, .56), (4, 'A4', 1.5, .5), (5.5, 'E4', 2.4, .45),
                (9, 'F#4', 1, .47), (10, 'E4', .5, .42), (10.5, 'A4', 1.5, .5), (12, 'F#4', 1.5, .48), (13.5, 'D4', 2.4, .43),
                (16.5, 'G4', .5, .45), (17, 'B4', 1, .52), (18, 'E5', 2, .52), (20, 'D5', 1.5, .47), (21.5, 'A4', 2.4, .47),
                (25, 'B4', 1, .5), (26, 'F#4', .5, .43), (26.5, 'A4', 1.5, .5), (28, 'F#4', 5, .47)]
        if self.maybe(.4):                  # the answer hesitates
            tune[13:14] = [(20, 'D5', 1, .54), (21, 'B4', .5, .45)]
        if self.maybe(.35):
            tune[-4] = (24.5, 'B4', 1.5, .5)
        if side:                            # over the other way another tune: a step up and a leap into a note that comes early
            tune = [(.5, 'F#4', .5, .43), (1, 'G4', .5, .46), (1.5, 'D5', 1.5, .55), (3, 'B4', .5, .48), (3.5, 'C#5', .5, .47), (4, 'A4', 2.4, .47),
                    (8.5, 'F#4', .5, .42), (9, 'F#4', .5, .45), (9.5, 'B4', 1.5, .53), (11, 'G4', .5, .44), (11.5, 'A4', .5, .45), (12, 'F#4', 2.4, .45),
                    (15, 'A4', .5, .45), (15.5, 'B4', .5, .49), (16, 'E5', 1.5, .57), (17.5, 'D5', .5, .49), (18, 'B4', 1.4, .5), (19.5, 'G4', .5, .43),
                    (20, 'D5', 1.5, .52), (21.5, 'B4', .5, .45), (22, 'G4', 1.9, .45),
                    (24.5, 'C#5', .5, .47), (25, 'B4', .5, .46), (25.5, 'G4', 1.5, .49), (27, 'A4', .5, .44), (27.5, 'E4', .5, .42), (28, 'F#4', 5, .46)]
        for at, n, d, v in tune:
            self.s.play(by, at, n, d + (.15 if by == 'guitar' else 0), v * (1 if by == 'guitar' else .86), hand='r')
        for a, b in ((0, 16), (16, 32)):
            self.s.phrase(by, a, b, lift=1.8, wait=.05, top=.55 if a == 0 else .4)
        if by != 'epiano':
            self.bell(3, 2.5, 'D5', 1.5, .3)
            if self.maybe(.5):
                self.bell(1, 3, 'C#5', 1, .24)
        self.breathe(31, 4)

    def wander(self, short=False, by='epiano', under='guitar'):
        """The guitar (thumb first) goes along, the piano sings; or the other way round."""
        low = under
        bars = [('Bb2 F3 A3 D4', [(0, 'A4', 3, .5), (3, 'C5', 1, .44)], 'D4 F4'), ('A2 F3 G3 C4', [(0, 'G4', 2.4, .47), (2.5, 'E4', .5, .41), (3, 'F4', 1, .44)], 'C4 F4'),
                ('G2 F3 Bb3 D4', [(0, 'Bb4', 3, .52), (3, 'D5', 1, .47)], 'D4 F4'), ('A2 E3 G3 C4', [(0, 'A4', 1.5, .5), (1.5, 'G4', .5, .43), (2, 'E4', 1.9, .45)], 'C4 E4'),
                ('Bb2 F3 A3 D4', [(0, 'C5', 2, .5), (2, 'D5', 1, .5), (3, 'F5', 1, .54)], 'D4 F4'), ('C3 G3 D4 E4', [(0, 'E5', 2.5, .54), (2.5, 'C5', .5, .44), (3, 'D5', 1, .47)], 'D4 G4'),
                ('A2 E3 G3 D4', [(0, 'B4', 3.8, .46)], 'E4 G4'), ('D3 A3 D4 F#4', [(0, 'A4', 5, .44)], 'A3 F#4')]
        for b in (0, 2):                    # the long note sometimes moves on earlier, or by a step in between
            (_, n, _, v), (_, up, _, w) = bars[b][1]
            bars[b][1][:] = self.one([(0, n, 3, v), (3, up, 1, w)], [(0, n, 2.5, v), (2.5, up, 1.5, w)], [(.5, n, 2.5, v), (3, up, 1, w)])
        if self.maybe(.4):
            bars[6][1][:] = [(0, 'D5', 1.5, .47), (1.5, 'B4', 2.4, .44)]
        if self.maybe(.4):
            bars[1][1][:] = [(0, 'G4', 2.4, .47), (2.5, 'F4', 1.4, .4)]
        if short:
            bars = bars[:3] + bars[5:]
        ways = [[(0, 0), (.5, 1), (1, 2), (2, 3), (2.5, 2), (3.5, 1)], [(0, 0), (.5, 1), (1, 2), (1.5, 3), (2.5, 2), (3.5, 3)], [(0, 0), (1, 1), (1.5, 2), (2, 3), (3, 2), (3.5, 1)]]
        way = int(self.r.integers(3))
        for b, (g, tune, inner) in enumerate(bars):
            g, t = g.split(), b * BAR
            last = b == len(bars) - 1
            if g[0] == 'A2' and g[3] == 'D4':       # suspended, then resolved
                self.s.play(low, t, 'A2', 3.9, .4).play(low, t + .5, 'E3', 3.4, .27).play(low, t + 1, 'G3', 2.9, .3).play(low, t + 1.5, 'D4', .98, .36)
                self.s.play(low, t + 2.5, 'C#4', 1.45, .36).play(low, t + 3.5, 'E3', .45, .25)
            elif last:
                self.s.strum(low, t, g, 6, .42, spread=.16)
            else:
                for at, k in ways[(way + b // 2) % 3]:
                    self.s.play(low, t + at, g[k], BAR - at - .06, (.41, .27, .30, .34)[k] * (.8 if b == 0 else 1))
            for at, n, d, v in tune:
                self.s.play(by, t + at, n, d, v * (1.04 if by == 'epiano' else 1.02), late=.012, hand='r')
            # the piano only adds a voice in the middle
            if low == 'epiano':
                continue
            if not last:
                self.s.play('epiano', t + 2, inner.split()[0], 1.9, .24)
            else:
                self.s.play('epiano', t + 1, 'E4', 5, .3)
        n = len(bars)
        half = 3 if short else 4
        self.s.phrase(by, 0, half * BAR, lift=2, wait=.03).phrase(by, half * BAR, n * BAR, lift=2.5, wait=.05, top=.3)
        self.s.phrase(low, 0, half * BAR, lift=1.5).phrase(low, half * BAR, n * BAR, lift=2, wait=.05, top=.4)
        self.breathe(n * BAR - 1, 4)

    def stairs(self, by='guitar', under='epiano'):
        ch = ['G2 B3 F#4', 'F#2 A3 E4', 'E2 B3 D4', 'D3 A3 E4', 'C3 B3 E4', 'B2 D4 G4', 'A2 B3 D4', 'D3 A3 E4']
        v = .37 if under == 'epiano' else .28
        for b, c in enumerate(ch):          # the hand goes on by itself, as in think
            if b == 6:
                self.keys(b, c, [(0, 0), (.5, 1), (2.5, 1)], v, by=under)
                self.s.play(under, b * BAR + .02, 'D4', 1.96, v * .85).play(under, b * BAR + 2, 'C#4', 1.9, v * .92)
            elif b == 7:
                self.keys(b, c, [(0, 0), (.5, 1), (1.5, 2)], v, until=7, by=under)
            else:
                self.keys(b, c, [(0, 0), (.5, 1), (1, 2), (2.5, 1), (3.5, 2)] if b % 2 else [(0, 0), (.5, 1), (1.5, 2), (3, 1), (3.5, 2)], v, by=under)
        two = [(0, 'B4 D4', 1.5, .5), (1.5, 'A4', .5, .42), (2, 'B4 D4', 2, .48), (4, 'A4 C#4', 1.5, .48), (5.5, 'F#4 A3', 2.4, .42),
               (9, 'G4 B3', 1, .46), (10, 'F#4 A3', .5, .4), (10.5, 'B4 D4', 1.5, .52), (12, 'A4 F#4', 1.5, .47), (13.5, 'F#4', 2.4, .42),
               (17, 'G4 B3', 1, .47), (18, 'B4 D4', .5, .48), (18.5, 'E5 G4', 1.5, .57), (20, 'D5', 1.5, .52), (21.5, 'B4', 2.4, .46),
               (25, 'G4', 1, .47), (26, 'E4', .5, .41), (26.5, 'A4', 1.5, .5), (28, 'F#4 A3', 5, .45)]
        if self.maybe(.4):
            two[2] = (2.5, 'B4 D4', 1.5, .5)
        if self.maybe(.4):
            two[13:15] = [(20, 'D5', 1, .52), (21, 'C#5', .5, .42), (21.5, 'B4', 2.4, .46)]
        if self.maybe(.4):
            two[-4:-1] = [(24.5, 'G4 B3', 1.5, .47), (26, 'E4', 1, .41), (27, 'A4', 1, .5)]
        for at, n, d, v in two:
            for k, m in enumerate(n.split()):
                self.s.play(by, at, m, d + .1, v * (1 if k == 0 else .72), late=.0 if k == 0 else -.018, hand='r')
        self.s.phrase(by, 0, 16, lift=2, wait=.04).phrase(by, 16, 32, lift=2.5, wait=.05, top=.4)
        if self.maybe(.6):
            self.bell(3, 2, 'E5', 2, .27, by=under)
        self.breathe(31, 4)

    def ponder(self):
        ch = ['D3 A3 D4 E4 A4', 'D3 A3 D4 F#4 A4', 'B2 A3 D4 F#4 A4', 'B2 A3 C#4 F#4 A4', 'G2 B3 C#4 F#4 A4', 'G2 B3 D4 E4 A4', 'A2 B3 D4 E4 A4', 'A2 A3 C#4 E4 B4', 'D3 A3 D4 E4 A4', 'D3 A3 E4 A4 A4']
        walk = self.one([1, 3, 2, 4, 2], [1, 2, 4, 3, 2], [2, 1, 3, 4, 3])
        k = 0
        for b, c in enumerate(ch):
            c = c.split()
            t = b * BAR
            self.s.play('epiano', t, c[0], 3.9 if b < 9 else 7, .4)
            if b == 9:
                self.s.play('epiano', t + 1, 'A3', 6, .3).play('epiano', t + 2, 'E4', 5, .3)
                break
            for q in range(1, 8):
                n = walk[k % 5]
                k += 1
                if q in (5, 7) if b % 2 else q in (4, 7) or (b == 0 and q < 3):     # holes
                    continue
                self.s.play('epiano', t + q / 2, c[n], BAR - q / 2 - .04, .34 + (.04 if n == 4 else 0))
        self.s.phrase('epiano', 0, 20, lift=3).phrase('epiano', 20, 40, lift=3, top=.3)
        for b, at, n, d in [(1, 2.5, 'E5', 3), (3, 2.5, 'C#5', 3), (5, 2.5, 'D5', 3), (7, 1.5, 'E5', 2.4), (9, 1, 'F#4', 5)]:
            if b in (3, 9) or self.maybe(.75):
                self.bell(b, at, n, d, .36, by='guitar')
        self.breathe(38, 4)

    def home(self, by='guitar', last='E5'):
        """Four bars on the way there; then the beginning of the tune once more, over a G that turns minor, and home."""
        for b, (c, way) in enumerate([('E3 B3 D4 F#4', [(0, 0), (.5, 1), (1, 2), (2, 3), (2.5, 2)]), ('A2 G3 C#4 E4', [(0, 0), (.5, 1), (1, 2), (2.5, 3), (3, 2)]),
                                      ('F#3 A3 C#4 E4', [(0, 0), (.5, 1), (2, 3), (2.5, 2)]), ('B2 A3 D4 F#4', [(0, 0), (.5, 1), (1, 2), (2.5, 3), (3, 2), (3.5, 1)])]):
            self.keys(b, c, way, .37)
        for at, n, d, v in [(.5, 'G4', .5, .43), (1, 'F#4', .5, .42), (1.5, 'D5', 1.5, .54), (3, 'B4', .5, .47), (3.5, 'G4', .5, .43), (4, 'A4', 1.5, .5), (5.5, 'G4', .5, .42), (6, 'E4', 1.9, .43),
                            (8.5, 'F#4', .5, .42), (9, 'A4', .5, .46), (9.5, 'C#5', 1.5, .52), (11, 'B4', .5, .47), (11.5, 'A4', .5, .44), (12, 'F#4', 2.9, .45)]:
            self.s.play(by, at, n, d + .1, v, hand='r')
        self.s.phrase(by, 0, 16, lift=1.8, wait=.05, top=.55)
        self.keys(4, 'G2 B3 D4 F#4', [(0, 0), (.5, 1), (1.5, 2), (3, 3)], .37)
        self.keys(5, 'G2 Bb3 D4 E4', [(0, 0), (.5, 1), (1, 2), (2.5, 3)], .36)
        for at, n, d, v in [(1, 'A4', 1, .48), (2, 'F#4', .5, .42), (2.5, 'B4', 1.5, .52), (4, 'A4', 1.5, .47), (5.5, 'E4', 2.4, .42)]:
            self.s.play(by, 16 + at, n, d + .1, v, hand='r')
        self.s.phrase(by, 16, 24, lift=2, wait=.06, top=.4)
        self.s.strum('guitar', 24, ['D3', 'A3', 'D4', 'F#4'], 6.5, .35, spread=.24)
        self.bell(6, 2, last, 5, .32, by='guitar')
        self.turns += [(16, self.bpm), (20, self.bpm - 2), (24, self.bpm - 13), (28, self.bpm - 15)]

    def do(self, name, **how):
        getattr(self, name)(**how)
        for e in self.s.d['events']:                # the hand moves to another key: by `up` semitones
            e['n'] = I.midi(e['n']) + self.up
            if e['i'] == 'epiano' and e['n'] < 40 or e['i'] == 'guitar' and e['n'] < 38:
                e['n'] += 12

    def done(self):
        self.s.tempo(*sorted(dict(self.turns).items()))
        return self.s


# --- The pages of the game --------------------------------------------------------------------------------------------------------

# name, form, seed (which variants it takes), semitones up, section and how, the rest. In C and in B: only after a longer rest, and before one
FAR = dict(needs=6, rest=[6, 8])
TOUCH = dict(think0=0.965, think1=0.967, think2=1.136, think3=1.0, think4=1.06, wander0=0.949, wander1=1.008, wander2=1.004, wander3=0.942, stairs0=0.974, stairs1=1.146, stairs2=0.986, ponder0=1.212, ponder1=1.199, ponder2=1.18, home0=0.964, home1=1.087)      # so that all pages are about equally loud
PAGES = [
    ('think', 0, 7, 0, 'think', dict(by='guitar', side=0), dict(opens=True)),
    ('think', 1, 41, 0, 'think', dict(by='guitar', side=1), {}),
    ('think', 2, 31, 0, 'think', dict(by='epiano', side=0), {}),
    ('think', 3, 23, -2, 'think', dict(by='guitar', side=0), FAR),
    ('think', 4, 58, -3, 'think', dict(by='epiano', side=1), FAR),
    ('wander', 0, 7, 0, 'wander', dict(), dict(opens=True)),
    ('wander', 1, 56, 0, 'wander', dict(short=True), {}),
    ('wander', 2, 20, 0, 'wander', dict(by='guitar', under='epiano'), {}),
    ('wander', 3, 46, -2, 'wander', dict(), FAR),
    ('stairs', 0, 20, 0, 'stairs', dict(), dict(opens=True)),
    ('stairs', 1, 21, 0, 'stairs', dict(by='epiano', under='guitar'), {}),
    ('stairs', 2, 38, -3, 'stairs', dict(), FAR),
    ('ponder', 0, 20, 0, 'ponder', dict(), dict(weight=0.7)),
    ('ponder', 1, 28, 0, 'ponder', dict(), dict(weight=0.7)),
    ('ponder', 2, 60, -2, 'ponder', dict(), dict(FAR, weight=0.7)),
    ('home', 0, 7, 0, 'home', dict(), dict(weight=0.6)),
    ('home', 1, 20, -2, 'home', dict(by='epiano', last='A4'), dict(FAR, weight=0.6)),
]


def book():
    out = []
    for name, form, seed, up, section, how, more in PAGES:
        e = Terrace(seed, up)
        e.do(section, **how)
        for x in e.s.d['events']:
            x['v'] *= TOUCH.get(f'{name}{form}', 1)
        out.append(dict(name=name, form=form, score=e.done().d, **(dict(rest=[4, 8], needs=0, weight=1.0, opens=False) | more)))
    return out
