"""
Scimmietta: a small street organ some way off across the square, on the evening of a feast. A light waltz that loses its thread, finds
another and goes on; now and then a mandolin from a table at the other side, or a little bell. G major, about 118 a minute. Made up here.

Two stops of the organ are made in this file: `canna` (open wooden pipes in pairs, a little apart: the tune) and `bordone` (stopped
pipes: bass and chords). The organ of the kit has an octave as loud as the note itself: too shrill for a corner of the room.

The sections (/ divides a bar). Each begins as if nothing had been before and ends at rest, so any may follow any.

  A  the swing, G major, 16 bars: two notes up, a drop, one branch higher, a drop
         G | G:D | Am | D7 | G:B | Bbdim | Am | D7 | G | G7:F | C:E | Cm6:Eb | G:D | E7 | Am / D7 | G
     question 1-8 up to E5, answer 9-16, highest note G5 in bar 11, then the bass goes down F E Eb D under it.
     Two ends: home (as above), or lost: the barrel catches at bar 13, the same turn comes again and again slower, and stops.
     Short form: 1-4 and 9-16. Second form: the mandolin has the tune of 1-8, the organ only the chords
  B  across the square, C major, 8 or 16 bars: longer notes in the organ, the mandolin answers. Highest note F5 in bar 7
         C | Am | F | D7:F# | C:G | A7 | Dm7 / G7 | C          (the bass goes up, F F# G A)
     The second time the mandolin leads and the organ answers. B 1: another tune over broken chords, first the mandolin, then the organ
  C  far from the fountain, D major, 12 or 16 bars: the crank runs on by eighths, a tune over it. Three tunes with their own ways: mandolin, then organ;
     organ, then mandolin; the mandolin alone, from B minor.
  D  delighted, F major, two strains of 8 bars, the second from B flat: quick short notes, few basses, twos against threes at the end. Highest note F5 in bar 6
         F | Dm | Gm7 | C7 | A7 | Dm | G7 / C7 | F
  E  the bench by the fountain, E minor and home to G, 16 bars, calmer than A: a leap up into a note that comes early, and it leans back
         Em | B7:D# | G:D | A7:C# | C | Am | B7 | B7 | Em | E7:G# | Am | D7 | G | C | Am / D7 | G          (the bass goes down E D# D C# C)
     Three tunes over the same way: the organ; mandolin and organ half each; the organ over broken chords
  F  the crank goes round by itself, 12 bars: broken chords by eighths in which one voice moves by half steps, and over them a tune      in G, in C (mandolin), from A minor
  Some pages begin with the organ looking for the first notes.
"""
import numpy as np

import instruments as I
from render import Score

BASE = 118


# --- Two stops of our own ---------------------------------------------------------------------------------------------------

# The octave pipe of the tune: how loud, how bright. Without it this is a French horn
OCTAVE = dict(loud=0.90, top=0.38, cough=1.6)


def canna(m, v=0):
    """An open wooden pipe, a second one a little beside it (they beat slowly), and a softer pipe an octave above; a small cough, some wind."""
    f0, r = I.hz(m), I.dice('canna', m)
    sr = I.HALF
    L = I.loop_size(f0, 0.80, sr)
    slow = 2 ** ((66 - m) / 24)
    row = [(1, 1.0, 0.026), (2, 0.20, 0.018), (3, 0.16, 0.010), (4, 0.03, 0.016), (5, 0.035, 0.008), (6, 0.008, 0.012)]
    ranks = [(n * f0, a, t * slow, 0.008 * slow if n == 1 else 0) for n, a, t in row]
    off = 2 * sr / L
    ranks += [(n * (f0 + off), 0.42 * a * r.uniform(0.85, 1.15), t * slow, 0.012) for n, a, t in row[:4]]
    up, loud = 2 * f0 - sr / L, OCTAVE['loud'] * min(1, 2 ** ((68 - m) / 20))      # softer towards the top: nothing shrill
    ranks += [(up, loud, 0.016 * slow, 0.003), (2 * up, loud * OCTAVE['top'], 0.010 * slow, 0), (3 * up, 0.4 * loud * OCTAVE['top'], 0.008 * slow, 0)]
    wind = I.Wind(0.018, [(f0, 4, 1), (2 * f0, 4, 1.1), (3 * f0, 4, 0.8), (1500, 0.7, 0.35)])
    x, loop = I.blown(sr, L, 0.16, ranks, r, wind, fall_in=0.02)
    for part, loud in ((2.05, 0.20), (3.1, 0.14), (5, 0.06)):
        if part * f0 < sr * 0.36:
            I.lay(x, I.hiss(r, sr, 0.08, part * f0 * 0.87, part * f0 * 1.15, 0.003, 0.013 * slow), loop[0], loud * OCTAVE['cough'])
    return I.Note(x, sr, loop, 0, m)


def bordone(m, v=0):
    """A stopped pipe: the odd partials, round and hollow. The low ones have more of the third and fifth, for a phone."""
    f0, r = I.hz(m), I.dice('bordone', m)
    sr = I.HALF
    L = I.loop_size(f0, 0.62, sr)
    slow = 2 ** ((60 - m) / 24)
    low = float(np.clip((64 - m) / 18, 0, 1))
    row = [(1, 1.0, 0.032), (2, 0.05 + 0.10 * low, 0.03), (3, 0.24 + 0.30 * low, 0.012), (4, 0.012 + 0.05 * low, 0.02), (5, 0.06 + 0.12 * low, 0.010),
           (7, 0.02 + 0.05 * low, 0.012), (9, 0.006 + 0.02 * low, 0.012)]
    ranks = [(n * f0, a, t * slow, 0.008 * slow if n == 1 else 0) for n, a, t in row]
    wind = I.Wind(0.014, [(f0, 4, 1), (3 * f0, 4, 1.2), (5 * f0, 3, 0.8), (1200, 0.7, 0.3)])
    x, loop = I.blown(sr, L, 0.17, ranks, r, wind, fall_in=0.02)
    for part, loud in ((2.95, 0.20), (5, 0.10)):
        I.lay(x, I.hiss(r, sr, 0.09, part * f0 * 0.87, part * f0 * 1.15, 0.004, 0.015 * slow), loop[0], loud)
    return I.Note(x, sr, loop, 0, m)


I.ALL['canna'] = I.Instrument(canna, I.every(62, 80, 6), 59, 83, level=-3.0, attack=0.006, release=0.045, open=(1100, 5200), motor=(4.7, 0.07), sour=3.0)
I.ALL['bordone'] = I.Instrument(bordone, I.every(43, 67, 6), 40, 70, level=-3.0, attack=0.006, release=0.045, open=(800, 3600), sour=3.0)


# --- The man at the crank, and his helpers ------------------------------------------------------------------------------------

class Square:
    def __init__(self, seed, human=0.7):
        self.s = Score(bpm=BASE, venue='piazza', seed=seed, wet=8.0, human=human, meter=3)
        self.s.mix('canna', pan=-0.22, db=0, bright=0.85).mix('bordone', pan=-0.30, db=-2.0).mix('celesta', pan=-0.15, db=-3, wet=1.2)
        self.s.mix('mandolin', pan=0.34, db=-1.0, wet=0.45, bright=0.85)
        self.r = np.random.default_rng([seed, 41])
        self.t = 0.0
        self.pace = [(0.0, BASE)]   # from this beat on, so fast
        self.slow = []              # (from, slowest at, back at, factor)
        self.last = {}

    def pick(self, what, n, first=False):
        """One of n, not the one of last time. `first`: the plain form."""
        if n < 2:
            return 0
        k = 0 if first else int(self.r.choice([j for j in range(n) if j != self.last.get(what)]))
        self.last[what] = k
        return k

    def begin(self, bpm):
        self.pace.append((self.t, bpm + self.r.uniform(-2, 2)))

    def drag(self, a, at, back, low):
        """Beats of the section: the crank slows down from a to `at`, and is itself again at `back`."""
        self.slow.append((self.t + a, self.t + at, self.t + back, low))

    def tune(self, name, bar, text, v=0.46, octave=0, soft=1.0):
        """'beat:note:length[:signs]': + stronger, - softer, ^ a quick note before it, b with a little bell, s the pitch sinks at the end"""
        for word in text.split():
            at, n, d, *sign = word.split(':')
            sign = sign[0] if sign else ''
            t, d, n = self.t + 3 * bar + float(at), float(d), I.midi(n) + 12 * octave
            high = name == 'mandolin' and n >= 77       # from F5 up it is the sharpest thing on the square
            w = (v - 0.06 * high + 0.06 * sign.count('+') - 0.08 * sign.count('-')) * soft
            more = dict(bend=[(0, 0), (0.45 * d, 0), (d, -0.28), (d + 1, -0.6)]) if 's' in sign else {}
            if high:
                more['bright'] = 0.7
            if '^' in sign:
                self.s.play(name, t, n + 1 if n % 12 in (4, 6, 11) else n + 2, 0.10, w * 0.75, late=-0.085)
            self.s.play(name, t, n, d, w, hand='r', **more)
            if 'b' in sign:
                self.s.play('celesta', t, n, 1, 0.30, late=0.012)

    def oom(self, bar, chord, how='opp', soft=1.0):
        """One bar of the left hand: 'G2 B3 D4' = bass and two inner notes, or two chords with the beat of the second: 'D3 C4 F4 / 2 G2 B3 F4'.
        how: opp bass and two short chords, op- , o-p, o--, -pp, -p- , h held softly, --- nothing"""
        halves = [x.split() for x in chord.split('/')]
        t = self.t + 3 * bar
        def at(beat):
            now = halves[0]
            if len(halves) > 1 and beat >= float(halves[1][0]):
                now = halves[1][1:]
            return now
        if how == 'h':
            low, *up = at(0)
            sw = [(0, -4), (0.4, 0), (1, -5)]
            self.s.play('bordone', t, low, 2.75, 0.33 * soft, swell=sw).play('bordone', t, up, 2.75, 0.24 * soft, swell=sw)
            return
        if how == 'a':              # broken: bass, then the two inner notes one after the other, lying on
            for beat, w in ((0, 0.36), (1, 0.25), (2, 0.23)):
                n = at(beat)[beat] if len(halves) == 1 or beat < 2 else at(beat)[1:]
                self.s.play('bordone', t + beat, n, 2.8 - beat if len(halves) == 1 else 0.9, w * soft)
            if len(halves) > 1:
                self.s.play('bordone', t + 2, at(2)[0], 0.9, 0.32 * soft)
            return
        for beat, c in enumerate(how):
            low, *up = at(beat)
            if c == 'o':
                self.s.play('bordone', t + beat, low, 0.85, 0.40 * soft)
            elif c == 'p':
                again = beat == 2 and how[1] == 'p'
                self.s.play('bordone', t + beat, up, 0.42 if not again else 0.36, (0.285 if not again else 0.245) * soft)
        if len(halves) > 1 and how[0] == 'o' and how[2] == 'p':      # the second chord brings its bass
            self.s.play('bordone', t + 2, at(2)[0], 0.8, 0.34 * soft)

    def crank(self, bar, chord, notes, soft=1.0):
        """The left hand by eighths: 0 bass, 1 and 2 the inner notes, . nothing; a note lies on until the bar line, or until it is struck again."""
        c = chord.split()
        for k, x in enumerate(notes):
            if x != '.':
                again = notes.find(x, k + 1)
                self.s.play('bordone', self.t + 3 * bar + k / 2, c[int(x)], (again - k) / 2 - 0.05 if again > 0 else 2.9 - k / 2, (0.36, 0.23, 0.25)[int(x)] * soft)

    def way(self, bar, plain, first=False, others=('opp', 'op-', 'opp', 'o-p', 'opp', 'o--')):
        return plain if first or self.r.random() < 0.35 else str(self.r.choice(others))

    def breath(self, name, *bars, lift=1.8):
        for a, b in bars:
            self.s.phrase(name, self.t + 3 * a, self.t + 3 * b, lift=lift, wait=0.02)

    def done(self):
        """The crank: it goes round about once a bar and is never quite even; and it wanders, slowly."""
        end = max(e['t'] + e['d'] for e in self.s.d['events']) + 3
        r = np.random.default_rng([self.s.d['seed'], 7])
        t, w, p = 0.0, 0.0, []
        starts = [a for a, _ in self.pace]
        while t < end:
            i = int(np.searchsorted(starts, t + 1e-6, 'right')) - 1
            bpm = self.pace[i][1]
            if t % 3 == 0:
                w = 0.8 * w + r.normal(0, 0.011)
            f = 1 + w + 0.014 * np.cos(2 * np.pi * t / 3)
            for a, at, back, low in self.slow:
                if a < t < back:
                    f *= 1 + (low - 1) * (min(1, (t - a) / max(at - a, 1e-6))) ** 1.3
            p.append((round(t, 3), round(float(bpm * f), 2)))
            t += 0.5
        self.s.tempo(*p)
        return self.s


# --- A: the swing -------------------------------------------------------------------------------------------------------------

A_CHORDS = ['G2 B3 D4', 'D3 B3 D4', 'A2 C4 E4', 'D3 C4 F#4', 'B2 D4 G4', 'Bb2 C#4 G4', 'A2 C4 E4', 'D3 C4 F#4',
            'G2 B3 D4', 'F3 B3 D4', 'E3 C4 G4', 'Eb3 A3 C4', 'D3 B3 D4', 'E3 G#3 D4', 'A2 C4 E4 / 2 D3 C4 F#4', 'G2 B3 D4']
A_WAYS = ['op-', 'opp', 'op-', 'opp', 'op-', 'opp', 'opp', 'o--', 'op-', 'opp', 'opp', 'opp', 'op-', 'opp', 'opp', 'op-']
A_TUNE = [
    ['1:B4:.9 2:D5:.9', '1:B4:.45 1.5:C5:.45:- 2:D5:.9', '.5:G4:.45:- 1:B4:.9 2:D5:.9'],
    ['0:G4:1.9', '0:G4:1.9:^', '0:G4:1.3 1.5:A4:.4:- 2:G4:.6:-'],
    ['1:C5:.9 2:E5:.9', '1:C5:.45 1.5:D5:.45:- 2:E5:.9', '.5:A4:.45:- 1:C5:.9 2:E5:.9'],
    ['0:A4:1.9', '0:A4:1.9:^', '0:A4:1.3 1.5:B4:.4:- 2:A4:.6:-'],
    ['1:D5:.9 2:B4:.9', '1:D5:.45 1.5:C5:.45:- 2:B4:.9', '0:D5:1.4 2:B4:.9'],
    ['0:E5:1.4 1.5:D5:.45:- 2:C#5:.9', '0:E5:1.4:^ 1.5:D5:.45:- 2:C#5:.9', '0:E5:1.9 2:C#5:.9'],
    ['0:C5:1.9 2:A4:.9', '0:C5:1.4 1.5:B4:.45:- 2:A4:.9', '0:C5:2.6'],
    ['0:B4:.95 1:A4:1.5:-', '0:B4:.45 .5:A4:1.9:-', '1:A4:1.5:-'],
    ['1:B4:.9 2:D5:.9', '.5:G4:.45:- 1:B4:.9 2:D5:.9', '1:B4:.45 1.5:C5:.45:- 2:D5:.9'],
    ['0:F5:1.9', '0:F5:1.4 1.5:E5:.4:- 2:D5:.7:-', '0:F5:1.9:^'],
    ['0:E5:1.4 1.5:F5:.45 2:G5:.95:b', '0:E5:.9 1.5:F5:.45 2:G5:.95', '0:E5:1.4 1.5:F5:.45 2:G5:.95'],
    ['0:Eb5:1.9 2:C5:.9', '0:Eb5:1.4 1.5:D5:.45:- 2:C5:.9', '0:Eb5:1.9 2:C5:.9:^'],
    ['0:D5:1.4 1.5:B4:.45 2:G4:.9', '0:D5:.9 1:B4:.9 2:G4:.9', '0:D5:1.4:^ 1.5:B4:.45 2:G4:.9'],
    ['0:D5:1.4 1.5:B4:.45 2:G#4:.9', '0:D5:1.4 1.5:C5:.45:- 2:B4:.9', '0:B4:1.4 1.5:A4:.45:- 2:G#4:.9'],
    ['0:C5:.9 1:A4:.9 2:F#4:.9:-', '0:A4:.9 1:C5:.45 1.5:B4:.45:- 2:F#4:.9:-'],
    ['0:G4:1.9:-', '0:G4:1.9:-^'],
]


def section_a(b, first=False, lost=False, short=False, mandolin=False):
    b.begin(BASE + 2)
    bars = [0, 1, 2, 3, 8, 9, 10, 11, 12, 13, 14, 15] if short else list(range(16))
    for x, k in enumerate(bars):
        text = A_TUNE[k][b.pick(('A', k), len(A_TUNE[k]), first)]
        how = b.way(x, A_WAYS[k], first)
        if lost and k >= 14:
            break
        who = 'mandolin' if mandolin and k < 8 else 'canna'
        b.tune(who, x, text, 0.46 if who == 'canna' else 0.47)
        b.oom(x, A_CHORDS[k], how)
    if not short and not mandolin:
        k = b.pick('A7', 4, first)
        if k < 3:
            b.tune('mandolin', 7, ['1.5:F#4:.45 2:A4:.45 2.5:C5:.6', '2:F#5:.45:- 2.5:D5:.6:-', '1.5:A4:.45 2:F#4:.95'][k], 0.40)
    n = len(bars)
    b.breath('canna', *[(a, a + 4) for a in range(0, n, 4)])
    if mandolin:
        b.breath('mandolin', (0, 4), (4, 8))
    if not short:
        b.drag(3 * 8 - 3, 3 * 8 - 1, 3 * 8, 0.93)
    if lost:
        x = n - 2       # the barrel has caught: the same turn once more, one pin again and again, slower, and it stops
        k = b.pick('lost', 3, first)
        b.tune('canna', x, ['0:D5:1.4 1.5:B4:.5 2.25:B4:.5:-', '0:D5:1.4 1.5:B4:.45 2:D5:.4:- 2.5:B4:.4:-', '0:D5:1.9 2:B4:.6:-'][k])
        b.tune('canna', x + 1, ['.25:B4:1.6:s-', '.25:D5:1.6:s-', '0:B4:1.6:s-'][k])
        b.oom(x, 'D3 B3 D4', 'op-', 0.9)
        b.s.play('bordone', b.t + 3 * x + 5, ['B3', 'D4'], 0.35, 0.22)      # one chord all by itself
        b.drag(3 * x - 3, 3 * x + 4, 3 * n, 0.62)
    else:
        b.drag(3 * n - 5, 3 * n - 3, 3 * n, 0.88)
    b.t += 3 * n


# --- B: across the square -----------------------------------------------------------------------------------------------------

B_CHORDS = ['C3 C4 E4', 'A2 C4 E4', 'F3 A3 C4', 'F#3 A3 C4', 'G3 C4 E4', 'A3 E4 G4', 'D3 C4 F4 / 2 G2 B3 F4', 'C3 C4 E4']
B_WAYS = ['a', 'a', 'a', 'o-p', 'a', 'a', 'a', 'op-']
B_TUNE = [
    ['0:E5:1.9 2:C5:.9', '0:E5:1.4 1.5:G4:.45:- 2:C5:.9', '.5:G4:.45:- 1:E5:.9 2:C5:.9'],
    ['0:B4:1.4 1.5:C5:.45:- 2:A4:.9', '0:B4:.95 1:C5:.95 2:A4:.9', '0:B4:1.4:^ 1.5:C5:.45:- 2:A4:.9'],
    ['0:G4:1.9:- 2:A4:.9:-', '0:G4:.95:- 1:A4:1.7:-', '0:G4:1.4:- 1.5:E4:.45:- 2:A4:.9:-'],
    ['', '', ''],
    ['0:E5:1.9 2:C5:.9', '0:E5:.95 1:G4:.95 2:C5:.9', '0:E5:1.4 1.5:D5:.45:- 2:C5:.9'],
    ['0:C#5:1.4 1.5:D5:.45 2:E5:.9', '0:C#5:.95 1:E5:1.8', '0:C#5:1.9 2:E5:.9'],
    ['0:F5:1.4:+ 1.5:D5:.45 2:B4:.9', '0:F5:.95:+ 1:D5:.95 2:B4:.9', '0:F5:1.9:+ 2:B4:.9'],
    ['0:C5:1.8', '0:C5:1.8:^', '0:C5:1.8'],
]
B_ANSWER = [['1:A4:.45 1.5:C5:.45 2:D5:1.2', '.5:F#4:.45:- 1:A4:.45 1.5:C5:.45 2:D5:1.2', '1:D5:.45 1.5:C5:.45 2:A4:1.2'],
            ['2:G4:.45 2.5:E4:1.5', '1.5:E5:.45 2:C5:.45 2.5:G4:1.5', '2:E4:.45 2.5:G4:1.5', '']]
# The mandolin leads: the same way, with the chords broken
B_LEAD = [
    ['0:E5:.95 1:G4:.45 1.5:C5:1.4', '0:C5:.45 .5:E5:.95 1.5:C5:1.4'],
    ['0:B4:.95 1:C5:.45 1.5:A4:1.4', '1:C5:.45 1.5:B4:.45 2:A4:.95'],
    ['0:A4:.45 .5:G4:.45 1:E4:.45 1.5:A4:1.4', '0:G4:.95 1:A4:1.9'],
]


def section_b(b):
    b.begin(BASE - 4)
    for go in range(2):
        for bar in range(8):
            x = 8 * go + bar
            text = B_TUNE[bar][b.pick(('B', bar), 3)]
            if go == 1 and bar < 3:
                b.tune('mandolin', x, B_LEAD[bar][b.pick(('Bl', bar), 2)], 0.46)
                b.oom(x, B_CHORDS[bar], 'h' if bar != 1 else 'op-', 0.95)
            else:
                b.tune('canna', x, text, 0.44)
                b.oom(x, B_CHORDS[bar], b.way(x, B_WAYS[bar], others=('a', 'a', 'op-')))
            if bar == 3:
                if go == 0:
                    b.tune('mandolin', x, B_ANSWER[0][b.pick('B3', 3)], 0.46)
                else:
                    b.tune('canna', x, ['1:A4:.45:- 1.5:C5:.45:- 2:D5:.9:-', '1:D5:.9:- 2:C5:.9:-'][b.pick('B3o', 2)], 0.42)
            if bar == 7 and go == 1:
                b.tune('mandolin', x, B_ANSWER[1][b.pick('B7', 4)], 0.42)
        b.breath('canna', (8 * go, 8 * go + 4), (8 * go + 4, 8 * go + 8))
        b.breath('mandolin', (8 * go, 8 * go + 4), (8 * go + 4, 8 * go + 8))
    b.drag(43, 45, 48, 0.86)
    b.t += 48


B_CHORDS_2 = ['C3 G3 E4', 'E3 G3 C4', 'F3 A3 C4', 'F3 Ab3 D4', 'E3 G3 C4', 'A2 G3 C#4', 'D3 A3 F4', 'G2 B3 F4',
              'C3 G3 E4', 'C3 Bb3 E4', 'F3 A3 C4', 'F#3 A3 C4', 'G3 C4 E4', 'G2 B3 F4', 'C3 G3 E4']
B_TUNE_2 = ['0:C5:.9 1:G4:.45:- 1.5:A4:1.4', '0:E5:1.9 2:D5:.9', '0:C5:1.4 1.5:A4:.45:- 2:F4:.9', '.5:F4:.45:- 1:Ab4:.45 1.5:D5:1.4', '0:E5:.9 1:G5:.45 1.5:E5:1.4', '0:C#5:1.4 1.5:E5:.45 2:A4:.9', '0:F5:1.4:+ 1.5:D5:.45:- 2:A4:.9', '0:B4:1.4:-',
            '0:C5:.9 1:G4:.45:- 1.5:A4:1.4', '0:E5:1.4 1.5:D5:.45:- 2:Bb4:.9', '.5:A4:.45:- 1:C5:.45 1.5:F5:1.4:+', '0:Eb5:.9 1:D5:.45:- 1.5:C5:1.4', '0:E5:1.4 1.5:G5:.45 2:C5:.9', '0:D5:.9 1:B4:.45:- 1.5:G4:1.4', '0:C5:2.2:-']


def section_b2(b):
    """The tables on the other side have a tune of their own, and the organ takes it up."""
    sung(b, BASE - 6, B_CHORDS_2, B_TUNE_2, ('mandolin', 'canna'), {7: '1.5:D5:.45:- 2:B4:.45:- 2.5:G4:.45:-'})


# --- C: far from the fountain, D major ---------------------------------------------------------------------------------------------------

# The crank goes round by eighths under it, as in F. Three tunes, each with its own way
C_CHORDS = [['D3 A3 F#4', 'C#3 A3 F#4', 'B2 G3 D4', 'A2 A3 D4', 'G2 B3 E4', 'A2 G3 C#4', 'D3 A3 F#4', 'D3 A3 F#4',
             'B2 F#3 D4', 'A2 C#4 F#4', 'G2 B3 D4', 'F#3 A3 D4', 'E3 B3 G4', 'E3 B3 G#4', 'A2 G3 C#4', 'D3 A3 F#4'],
            ['G2 B3 D4', 'F#3 A3 D4', 'E3 B3 G4', 'A2 G3 C#4', 'D3 A3 F#4', 'B2 A3 D4', 'E3 G#3 D4', 'A2 G3 C#4',
             'G2 B3 D4', 'G#2 B3 D4', 'A2 A3 D4', 'B2 A3 D#4', 'E3 B3 G4', 'A2 G3 C#4', 'A2 G3 C#4', 'D3 A3 F#4'],
            ['B2 F#3 D4', 'B2 G3 E4', 'A2 G3 C#4', 'A2 F#3 D4', 'G2 B3 D4', 'F#3 A3 D4', 'E3 B3 G4', 'F#3 A#3 E4', 'G2 B3 D4', 'A2 G3 C#4', 'A2 G3 C#4', 'D3 A3 F#4']]
C_TUNE = [
    ['0:A4:.45 .5:B4:.45 1:D5:1.9', '.5:C#5:.45 1:A4:1.9', '0:D5:1.4 1.5:B4:.45:- 2:G4:.9', '1:F#4:.45:- 1.5:A4:1.4', '0:B4:.95 1:D5:.45 1.5:F#5:1.4:+', '0:E5:1.4 1.5:C#5:.45:- 2:A4:.9', '0:D5:2.2', '',
     '.5:B4:.45:- 1:D5:.45 1.5:F#5:1.4:+', '0:E5:1.4 1.5:C#5:.45:- 2:A4:.9', '0:B4:.9 1:D5:.45 1.5:B4:.45:- 2:G4:.9', '0:A4:1.9 2:F#4:.9:-', '.5:G4:.45:- 1:B4:.45 1.5:E5:1.4', '0:D5:.9 1:B4:.45:- 1.5:G#4:1.4', '0:C#5:1.4 1.5:B4:.45:- 2:A4:.9:-', '0:D5:2.2:-'],
    ['.5:G4:.45:- 1:B4:.45:- 1.5:A4:1.4', '0:F#4:.9 1:D5:1.8', '.5:B4:.45:- 1:D5:.45 1.5:G5:1.4:+', '0:E5:1.4 1.5:C#5:.45:- 2:A4:.9', '0:F#5:1.9:+ 2:D5:.45:- 2.5:A4:.45:-', '0:F#4:1.4 1.5:B4:.45:- 2:D5:.9', '0:B4:.9 1:G#4:.45:- 1.5:E4:1.4:-', '0:A4:1.6',
     '.5:G4:.45:- 1:B4:.45:- 1.5:A4:1.4', '0:B4:.9 1:D5:.45 1.5:F5:1.4:+', '0:F#5:1.4 1.5:D5:.45:- 2:A4:.9', '0:B4:.9 1:D#5:.45 1.5:F#5:1.4', '0:G5:1.4:+ 1.5:E5:.45:- 2:B4:.9', '0:C#5:.9 1:B4:.45:- 1.5:G4:.45:- 2:E4:.9:-', '0:G4:1.4 1.5:F#4:.45:- 2:A4:.9', '0:D5:2.2:-'],
    ['1:F#5:.45 1.5:E5:.45:- 2:D5:.9', '0:B4:1.9 2:E5:.9', '0:C#5:1.4 1.5:B4:.45:- 2:G4:.9', '0:A4:2.2:-', '.5:B4:.45:- 1:D5:.45 1.5:G5:1.4:+', '0:F#5:.9 1:D5:.45:- 1.5:A4:1.4', '0:B4:.9 1:G4:.45:- 1.5:E5:1.4', '0:C#5:1.4:-',
     '0:D5:1.4 1.5:B4:.45:- 2:G4:.9', '0:E5:1.9:+ 2:C#5:.9', '0:A4:.9 1:C#5:.45 1.5:B4:.45:- 2:E4:.9:-', '0:D5:2.2:-']]
C_OTHER = [{7: '1:A4:.45:- 1.5:F#4:.45:- 2:G4:.9:-', 15: '1.5:F#4:.45 2:A4:1.2:-'}, {7: '1.5:E5:.45 2:C#5:.45 2.5:A4:.45'}, {3: '1:D5:.9:-', 7: '1.5:F#4:.45 2:A#4:.45 2.5:C#5:.5', 11: '1.5:A4:.45 2:F#4:1.2:-'}]


def turn(bar, line, last):
    """Which notes of the chord when: the crank goes on by itself and waits where the tune moves."""
    starts = {float(w.split(':')[0]) for w in line.split()}
    return ('0.1.2.' if bar == last else '0.12.1' if not starts or starts == {0.0} else '0...12' if 1.5 in starts and 0 not in starts else '0..12.' if 1.5 not in starts and len(starts) < 3
            else '0.1...' if 1 not in starts else '0...1.')


def sung(b, bpm, chords, lines, by, others=None, v=dict(canna=0.42, mandolin=0.48)):
    """A tune over the broken chords of the crank. by: who has the first half, who the second."""
    b.begin(bpm)
    n = len(lines)
    half = 8 if n > 12 else n
    for bar, line in enumerate(lines):
        who = by[0 if bar < half else 1]
        b.crank(bar, chords[bar], turn(bar, line, n - 1), 0.95)
        b.tune(who, bar, line, v[who])
        if others and bar in others:
            b.tune('canna' if who == 'mandolin' else 'mandolin', bar, others[bar], 0.38)
    for who in sorted(set(by)):
        b.breath(who, *[(k, min(k + 4, n)) for k in range(0, n, 4)], lift=2.0)
    if half < n:
        b.drag(3 * half - 3, 3 * half - 1, 3 * half, 0.96)
    b.drag(3 * n - 5, 3 * n - 3, 3 * n, 0.87)
    b.t += 3 * n


def section_c(b, key, by):
    sung(b, BASE - 12, C_CHORDS[key], C_TUNE[key], by, C_OTHER[key])


# --- D: delighted ------------------------------------------------------------------------------------------------------------------

D_CHORDS = ['F3 A3 C4', 'D3 A3 D4', 'G2 Bb3 D4', 'C3 Bb3 E4', 'A2 G3 C#4', 'D3 A3 D4', 'G2 B3 F4 / 2 C3 Bb3 E4', 'F3 A3 C4']
D_WAYS = ['o--', 'opp', 'o--', 'opp', 'o--', 'opp', '---', 'op-']
D_TUNE = [
    ['0:C5:.35 .5:A4:.35 1:Bb4:.35 1.5:G4:.35 2:A4:.85', '0:C5:.35 .5:A4:.35 1:F4:.85 2:A4:.85', '0:A4:.35 .5:Bb4:.35 1:C5:.35 1.5:F4:.35 2:C5:.85'],
    ['0:D5:.9 1:A4:1.4', '0:D5:1.4:^', '0:D5:.9 1:F4:.9 2:A4:.7:-'],
    ['0:D5:.35 .5:Bb4:.35 1:C5:.35 1.5:A4:.35 2:Bb4:.85', '0:D5:.35 .5:Bb4:.35 1:G4:.85 2:Bb4:.85', '0:Bb4:.35 .5:G4:.35 1:A4:.35 1.5:Bb4:.35 2:D5:.85'],
    ['0:E5:.9 1:C5:1.4', '0:E5:1.4:^', '0:E5:.9 1:G4:.9 2:C5:.7:-'],
    ['0:E5:.35 .5:C#5:.35 1:D5:.35 1.5:Bb4:.35 2:C#5:.85', '0:A4:.35 .5:C#5:.35 1:E5:1.7'],
    ['0:F5:1.9:+ 2:D5:.9', '0:F5:1.4:+ 1.5:E5:.4:- 2:D5:.9'],
    ['0:B4:.9 1:D5:.9 2:Bb4:.9', '0:D5:.9 1:B4:.9 2:Bb4:.9'],
    ['0:A4:1.8', '0:A4:.9 1:F4:1.2:-'],
]
D_BELOW = {1: '0:F4:.9', 3: '0:G4:.9', 5: '0:A4:1.9 2:F4:.9'}


def section_d(b, first=False):
    b.begin(BASE + 6)
    for bar in range(8):
        k = b.pick(('D', bar), len(D_TUNE[bar]), first)
        b.tune('canna', bar, D_TUNE[bar][k], 0.43)
        if bar in D_BELOW and k == 0:
            b.tune('canna', bar, D_BELOW[bar], 0.33)
        how = D_WAYS[bar] if first or bar in (0, 2, 4, 6) else str(b.r.choice(['opp', 'op-', 'o-p']))
        b.oom(bar, D_CHORDS[bar], how, 0.95)
        if bar == 6:                # twos against threes: bass and chord, bass and chord, over the bar line
            b.s.play('bordone', b.t + 18, ['G2'], 0.8, 0.36).play('bordone', b.t + 19, ['B3', 'F4'], 0.42, 0.26)
            b.s.play('bordone', b.t + 20, ['C3'], 0.8, 0.36)
    b.breath('canna', (0, 4), (4, 8))
    b.drag(17, 20, 24, 0.84)
    b.t += 24


D_CHORDS_2 = ['Bb2 F3 D4', 'C3 Bb3 E4', 'A2 C4 F4', 'D3 A3 D4', 'G2 Bb3 D4', 'C3 Bb3 E4', 'C3 Bb3 E4', 'F3 A3 C4']
D_WAYS_2 = ['opp', 'o-p', 'opp', 'op-', 'opp', 'o-p', 'opp', 'op-']
D_TUNE_2 = ['0:F5:.9:+ 1:D5:.35 1.5:Bb4:.35 2:D5:.85', '0:E5:.35 .5:C5:.35 1:G4:1.7', '0:A4:.35 .5:C5:.35 1:F5:.85 2:C5:.85', '0:D5:1.4 1.5:C5:.35 2:A4:.85',
            '.5:G4:.35 1:Bb4:.35 1.5:D5:.35 2:F5:.85:+', '0:E5:.9 1:C5:.35 1.5:Bb4:.35 2:G4:.85', '0:A4:.9 1:G4:.35 1.5:E4:.35 2:G4:.85', '0:F4:1.8']


def section_d2(b, by='canna'):
    """The second strain: from the subdominant, and down again."""
    b.begin(BASE + 6)
    for bar in range(8):
        b.tune(by, bar, D_TUNE_2[bar], 0.43 if by == 'canna' else 0.48)
        b.oom(bar, D_CHORDS_2[bar], D_WAYS_2[bar], 0.95)
    b.breath(by, (0, 4), (4, 8))
    b.drag(19, 21, 24, 0.88)
    b.t += 24


# --- E: the bench by the fountain --------------------------------------------------------------------------------------------------

E_CHORDS = ['E3 B3 G4', 'D#3 A3 F#4', 'D3 B3 G4', 'C#3 A3 G4', 'C3 G3 E4', 'A2 C4 E4', 'B2 A3 F#4', 'B2 A3 D#4',
            'E3 B3 E4', 'G#3 B3 D4', 'A2 C4 E4', 'D3 C4 F#4', 'G2 B3 D4', 'C3 C4 E4', 'A2 C4 E4 / 2 D3 C4 F#4', 'G2 B3 D4']
E_WAYS = ['o-p', 'op-', 'o-p', 'op-', 'a', 'op-', 'op-', 'a', 'o-p', 'op-', 'o-p', 'opp', 'a', 'op-', 'opp', 'op-']
E_TUNE = [      # a step up, a leap into a long note that comes early, and it leans back; each time from higher
    '.5:E4:.45:- 1:F#4:.45:- 1.5:B4:1.4', '0:A4:1.9 2:F#4:.9:-', '.5:G4:.45:- 1:A4:.45:- 1.5:D5:1.4', '0:C#5:1.9 2:A4:.9:-',
    '0:E5:1.9:+ 2:C5:.45:- 2.5:G4:.45:-', '0:A4:.9 1:C5:1.8', '0:F#4:.45:- .5:A4:.45 1:D#5:1.9:+', '0:C5:.9 1:B4:1.6:-',
    '.5:E4:.45:- 1:F#4:.45:- 1.5:B4:1.4', '0:D5:1.9 2:G#4:.9', '.5:A4:.45:- 1:C5:.45 1.5:E5:1.4:+', '0:D5:1.4 1.5:C5:.45:- 2:A4:.9',
    '0:B4:1.9 2:G4:.9:-', '0:E4:.45:- .5:G4:.45:- 1:C5:1.8', '0:A4:.9 1:C5:.45 1.5:B4:.45:- 2:F#4:.9:-', '0:G4:2.2:-']
E_OTHER = [     # over the same way another tune: a long note and its neighbour, down in steps
    '0:B4:1.4 1.5:C5:.45:- 2:B4:.9', '0:F#4:1.4 1.5:A4:.45:- 2:D#5:.9', '0:D5:1.4 1.5:B4:.45:- 2:G4:.9', '.5:A4:.45:- 1:C#5:.45 1.5:E5:1.4:+',
    '0:E5:.9 1:D5:.45:- 1.5:C5:1.4', '.5:A4:.45:- 1:B4:.45:- 1.5:C5:1.4', '0:B4:.9 1:A4:.45:- 1.5:F#4:1.4', '0:D#5:1.9 2:B4:.9:-',
    '0:G4:.45:- .5:B4:.45 1:E5:1.9:+', '0:D5:1.9 2:B4:.9', '0:C5:.9 1:B4:.45:- 1.5:A4:1.4', '.5:F#4:.45:- 1:A4:.45 1.5:D5:1.4',
    '0:B4:1.9 2:G4:.9:-', '0:E5:1.4:+ 1.5:D5:.45:- 2:C5:.9', '0:A4:.9 1:C5:.45 1.5:A4:.45:- 2:F#4:.9:-', '0:G4:2.2:-']
E_THIRD = [     # down a fourth and a third, and up again by another way
    '0:E5:1.4 1.5:B4:.45:- 2:G4:.9', '.5:F#4:.45:- 1:A4:.45 1.5:B4:1.4', '0:D5:1.4 1.5:B4:.45:- 2:G4:.9', '.5:E4:.45:- 1:A4:.45 1.5:C#5:1.4',
    '0:G4:.9 1:C5:.45 1.5:E5:1.4:+', '0:D5:.45 .5:B4:.45:- 1:A4:1.9', '0:B4:.9 1:D#5:.45 1.5:F#5:1.4:+', '0:B4:1.4:-',
    '0:G4:.9 1:B4:.45 1.5:E5:1.4', '0:D5:1.4 1.5:E5:.45 2:B4:.9', '.5:C5:.45:- 1:B4:.45:- 1.5:A4:1.4', '0:F#4:.9 1:A4:.45 1.5:C5:1.4',
    '0:B4:1.4 1.5:G4:.45:- 2:D5:.9', '0:E5:1.9:+ 2:C5:.9', '0:A4:.9 1:C5:.45 1.5:B4:.45:- 2:F#4:.9:-', '0:G4:2.2:-']
E_ANSWER = {3: '2:G4:.45 2.5:A4:.5', 7: '1.5:F#4:.45 2:A4:.45 2.5:D#5:.5', 11: '1.5:F#4:.45 2:D5:.9', 15: '1.5:D5:.45 2:B4:1.2:-'}


def section_e(b, by=('canna', 'canna'), lines=E_TUNE, crank=False):
    """Sixteen bars in E minor, a little calmer than the swing, and home to G. by: who has the first half, who the second."""
    b.begin(BASE - 11)
    for bar in range(16):
        who = by[bar // 8]
        b.tune(who, bar, lines[bar], 0.45 if who == 'canna' else 0.49)
        if crank and bar != 14:
            b.crank(bar, E_CHORDS[bar], turn(bar, lines[bar], 15), 0.95)
        else:
            b.oom(bar, E_CHORDS[bar], E_WAYS[bar], 0.95)
        if bar in E_ANSWER and (bar == 15 or by[0] != by[1] and bar == 7):
            b.tune('mandolin' if who == 'canna' else 'canna', bar, E_ANSWER[bar], 0.38)
    for who in sorted(set(by)):
        b.breath(who, (0, 4), (4, 8), (8, 12), (12, 16), lift=2.0)
    b.drag(21, 23, 24, 0.95)
    b.drag(43, 45, 48, 0.87)
    b.t += 48


# --- F: the crank goes round by itself -----------------------------------------------------------------------------------------------------

# In each a voice moves by half steps through the chords, and over it somebody sings to himself. After the colon: which notes when, by eighths
F_CHORDS = [['G2 B3 D4', 'G2 C4 E4', 'G2 C4 Eb4', 'G2 B3 D4', 'F3 B3 D4', 'E3 C4 G4', 'A2 C4 E4', 'D3 C4 F#4', 'B2 D4 G4', 'C3 C4 E4', 'D3 C4 F#4', 'G2 B3 D4'],
            ['C3 G3 E4', 'C3 A3 F4', 'B2 G3 F4', 'C3 G3 E4', 'Bb2 G3 E4', 'A2 A3 F4', 'Ab2 Ab3 F4', 'G2 G3 E4', 'A2 G3 C#4', 'D3 A3 F4', 'G2 B3 F4', 'C3 G3 E4'],
            ['A2 C4 E4', 'G#2 B3 E4', 'G2 C4 E4', 'F#2 C4 D4', 'F2 A3 C4', 'E2 G3 C4', 'D3 A3 D4', 'E3 G#3 D4', 'A2 C4 E4', 'D3 C4 F#4', 'G2 B3 F4', 'C3 G3 E4']]
F_TUNE = [['1:D5:.9 2:B4:.45:- 2.5:G4:.45:-', '0:E5:1.9:+ 2:C5:.9', '0:Eb5:1.4 1.5:C5:.45:- 2:G4:.9', '0:B4:1.9', '.5:G4:.45:- 1:B4:.45 1.5:F5:1.4:+', '0:E5:1.4 1.5:D5:.45:- 2:C5:.9',
           '0:C5:.9 1:A4:.45 1.5:E5:1.4', '0:D5:1.4 1.5:A4:.45:- 2:C5:.9', '0:D5:1.9 2:B4:.9', '0:E4:.45:- .5:G4:.45 1:E5:1.9:+', '0:D5:.9 1:C5:.45:- 1.5:A4:.45:- 2:F#4:.9:-', '0:G4:2.2:-'],
          ['.5:E5:.45 1:D5:.45:- 1.5:G4:1.4', '0:A4:1.4 1.5:C5:.45 2:F5:.9', '0:D5:1.4 1.5:B4:.45:- 2:G4:.9', '0:E4:1.9:- 2:G4:.45:- 2.5:A4:.45:-', '0:Bb4:1.4 1.5:C5:.45 2:E5:.9', '0:F5:1.9:+ 2:C5:.9',
           '0:Ab4:.9 1:C5:.45 1.5:Eb5:1.4', '0:E5:1.4 1.5:D5:.45:- 2:G4:.9', '.5:A4:.45:- 1:C#5:.45 1.5:E5:1.4:+', '0:D5:1.4 1.5:F4:.45:- 2:A4:.9', '0:B4:.9 1:D5:.45 1.5:B4:.45:- 2:G4:.9:-', '0:C5:2.2:-'],
          ['1:E5:.45 1.5:D5:.45:- 2:C5:.9', '0:B4:1.9 2:E4:.9:-', '1:C5:.45 1.5:B4:.45:- 2:A4:.9', '0:F#4:1.9:-', '.5:A4:.45:- 1:C5:.45 1.5:F5:1.4:+', '0:E5:1.4 1.5:C5:.45:- 2:G4:.9',
           '0:F4:.45:- .5:A4:.45 1:D5:1.9', '0:B4:1.9', '0:C5:.9 1:E5:.45 1.5:C5:.45:- 2:A4:.9', '0:D5:1.4 1.5:C5:.45:- 2:F#5:.9:+', '0:F5:.9 1:D5:.45:- 1.5:B4:1.4', '0:C5:2.2:-']]
F_OTHER = [{3: '1:B4:.45:- 1.5:D5:.45 2:G4:.9', 11: '1.5:D5:.45 2:B4:1.2:-'}, {3: '1:C5:.9:-', 11: '1.5:G4:.45 2:E5:1.2:-'}, {3: '1.5:A4:.45 2:D5:.45 2.5:C5:.5', 7: '1.5:G#4:.45 2:B4:.45 2.5:E5:.5'}]


def section_f(b, key):
    """Twelve bars: the broken chords go on by themselves, quietly, and wait where the tune moves."""
    by = 'mandolin' if key == 1 else 'canna'
    sung(b, BASE - 17, F_CHORDS[key], F_TUNE[key], (by, by), F_OTHER[key])


# --- The pages of the game -----------------------------------------------------------------------------------------------------------

FIRST = {'A': ['B4', 'D5'], 'B': ['E5', 'C5'], 'D': ['C5', 'A4']}


def searching(b, name, section, **how):
    """The organ looks for the beginning, the mandolin tells it, and then it knows."""
    b.begin(BASE - 8)
    one, two = FIRST[name]
    b.tune('mandolin', 0, f'1:{one}:.9:- 2:{two}:1.6:-', 0.46)
    b.tune('canna', 0, f'3.5:{one}:.7:- 4.5:{two}:1.0:-', 0.42)
    b.t += 6
    section(b, **how)


# name, form, seed (which variants it takes), what, the rest. The barrel that catches (A 3) might be taken for a fault: seldom
PAGES = [
    ('A', 0, 5, lambda b: section_a(b, first=True), dict(opens=True)),
    ('A', 1, 63, lambda b: section_a(b, mandolin=True), dict(opens=True)),
    ('A', 2, 22, lambda b: searching(b, 'A', section_a, short=True), {}),
    ('A', 3, 23, lambda b: section_a(b, lost=True), dict(weight=0.35)),
    ('B', 0, 39, section_b, dict(opens=True)),
    ('B', 1, 50, section_b2, {}),
    ('B', 2, 58, lambda b: searching(b, 'B', section_b), {}),
    ('C', 0, 9, lambda b: section_c(b, 0, ('mandolin', 'canna')), {}),
    ('C', 1, 41, lambda b: section_c(b, 1, ('canna', 'mandolin')), {}),
    ('C', 2, 34, lambda b: section_c(b, 2, ('mandolin', 'mandolin')), {}),
    ('D', 0, 10, lambda b: (section_d(b, first=True), section_d2(b)), dict(weight=0.8)),
    ('D', 1, 26, lambda b: (searching(b, 'D', section_d), section_d(b)), dict(weight=0.8)),
    ('D', 2, 66, lambda b: (section_d2(b, by='mandolin'), section_d(b)), dict(weight=0.8)),
    ('E', 0, 12, section_e, dict(opens=True)),
    ('E', 1, 31, lambda b: section_e(b, by=('mandolin', 'canna'), lines=E_THIRD), {}),
    ('E', 2, 47, lambda b: section_e(b, lines=E_OTHER, crank=True), {}),
    ('F', 0, 13, lambda b: section_f(b, 0), {}),
    ('F', 1, 32, lambda b: section_f(b, 1), {}),
    ('F', 2, 48, lambda b: section_f(b, 2), {}),
]


TOUCH = dict(A1=1.035, B0=.967, B2=1.027, C2=1.035, D1=1.035, E2=.934, F0=.954, F1=1.02)      # so that all pages are about equally loud


def book():
    out = []
    for name, form, seed, what, more in PAGES:
        b = Square(seed)
        what(b)
        score = b.done().d
        for e in score['events']:
            e['v'] *= TOUCH.get(f'{name}{form}', 1)
        out.append(dict(name=name, form=form, score=score, **(dict(rest=[4, 8], needs=0, weight=1.0, opens=False) | more)))
    return out
