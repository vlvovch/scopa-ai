"""
A shorter way of writing for Gemini, Apple, OpenRouter and the masked guest: an accompaniment that runs on by itself, and one tune above it.

  left   the accompaniment. One line a bar, one word a step. '-' = the hand waits, what was struck rings on; '|' = the harmony changes, the pedal too;
         A+B = together; a line '.' = the hand rests the whole bar. A note rings until the next '|', the end of the bar, or until the same key is struck again.
         Or a list of (instrument, text, strength): two who accompany
  tune   one line a bar:  beat:note:length[:strength or +n -n (hundredths)][:who]
         x>                from here on voice x sings (Flow.voices)
         C5+Eb5            two together, the highest leads
         (..)              an inner voice     <..>  a speck of celesta     *beat:n,n,n[:strength]  a falling star, soft, it slows down as it falls
         ~beat:n+n+n:length:strength  a rolled chord of the left hand

Without a strength a note gets it from its place: high and long is stronger, quick notes lean on the next long one, the last of a phrase gives way.
"""
import instruments as I
from render import Score

STAR = [0, .13, .27, .43, .62, .86, 1.14, 1.46]


def accomp(s, name, text, meter, step, strength, weight, lean, accent=None, tie=.12, start=0):
    """The accompaniment into a score. The first note after a '|' is a quarter stronger, the highest a little. accent: step -> factor. The last note of a harmony rings `tie` beats into the next."""
    for b, line in enumerate(text.split('\n')):
        at, n = 0, len(line.replace('|', ' ').split())
        assert abs(n * step - meter) < 1e-6, (b, n, line)
        for half in line.split('|'):
            words = half.split()
            end = at + len(words) * step
            pitch = [I.midi(x) for y in words if y != '-' for x in y.split('+')]
            for k, y in enumerate(words):
                if y == '-':
                    continue
                t = at + k * step
                for x in y.split('+'):
                    again = next((at + j * step for j in range(k + 1, len(words)) if x in words[j].split('+')), None)
                    v = strength * weight[b] * (1.25 if k == 0 else 1.12 if I.midi(x) == max(pitch) else 1) * (accent or {}).get(round(t / step), 1)
                    s.play(name, lean(start + b * meter + t), x, (again or end) - t + (0 if again else tie), round(v, 3), hand='l')
            at = end


def waits(row, start, step, struck, meter, breath):
    """
    The accompaniment waits where the tune strikes; only the bass, the first after the bar line or after a '|', stays. `breath`: besides, no stroke
    a hair beside a triplet of the tune, and in every fourth bar one more note is left out between two of the tune.
    """
    out, at, first, rest = [], 0, True, 1 if breath and round(start / meter) % 4 == 3 else 0
    for w in row.split():
        if w == '|':
            out.append(w)
            first = True
            continue
        if w != '-' and not first:
            off = [x - start - at for x in struck]
            if any(abs(x) < .02 for x in off):
                w = '-'
            elif breath and any(.02 < abs(x) < .2 for x in off):
                w = '-'
            elif rest and any(-.51 < x < -.02 for x in off) and any(.02 < x < .51 for x in off):
                w = '-'
                rest -= 1
        if w != '-':
            first = False
        out.append(w)
        at += step
    return ' '.join(out)


class Flow:
    def __init__(self, venue, mix, wet, seed, voices, hand, star, touch, balance, rest=(4, 7), human=.8, shine=None, accent=None, breath=False):
        """hand: who accompanies; voices: letter -> who sings (and who has the lower note of two); touch and balance: page -> factor on everything, on the accompaniment;
        shine: long high notes of the vibraphone get a breath of celesta from this length on; accent, breath: accomp() and waits()."""
        self.__dict__.update(venue=venue, mix=mix, wet=wet, seed=seed, voices=voices, hand=hand, star=star, touch=touch, balance=balance, rest=rest, human=human,
                             shine=shine, accent=accent, breath=breath)
        self.pages = []

    def page(self, name, form, pace, left, tune, step=.5, meter=4, hand=None, strength=.23, sing=.485, lean=lambda t: t, weight=None, half=None, end=.86,
             opens=False, rest=None, needs=0, thin=True, accent=None):
        """step: beats of a word in `left`; half: the bar before which the tempo gives a little; thin=False: `left` is played as it stands, without waits()."""
        self.pages.append(dict(name=name, form=form, pace=pace, left=left, tune=tune, step=step, meter=meter, hand=hand or self.hand, strength=strength, sing=sing, lean=lean, weight=weight,
                               half=half, end=end, opens=opens, rest=list(rest or self.rest), needs=needs, thin=thin, accent=accent or self.accent))

    def line(self, p):
        """(beat, [notes, highest first], length, strength or change or None, voice, kind)"""
        out, who = [], list(self.voices)[0]
        for b, bar in enumerate(p['tune'].strip('\n').split('\n')):
            for w in bar.split():
                if w == '.':
                    continue
                if w[-1] == '>' and w[0] != '<':
                    who = w[:-1]
                    continue
                kind = w[0] if w[0] in '(<*~' else ''
                q = w.strip('()<>*~').split(':')
                at = round(b * p['meter'] + float(q[0]), 4)
                if kind == '*':
                    for k, x in enumerate(q[1].split(',')):
                        out.append((round(at + STAR[k], 3), [I.midi(x)], 1.5 - .1 * k, float(q[2] if len(q) > 2 else .25) * (1 - .065 * k), who, '*'))
                    continue
                ns = [I.midi(x) for x in q[1].split('+')]
                out.append((at, ns if kind == '~' else sorted(ns, reverse=True), float(q[2]), q[3] if len(q) > 3 else None, q[4] if len(q) > 4 else who, kind))
        return out

    def write(self, p, seed):
        m, pace, lean, title = p['meter'], p['pace'], p['lean'], f"{p['name']}{p['form']}"
        s = Score(bpm=pace, venue=self.venue, seed=seed, wet=self.wet, human=self.human, meter=m)
        for k, how in self.mix.items():
            s.mix(k, **how)
        t = self.touch.get(title, 1)
        left = p['left'] if isinstance(p['left'], list) else [(p['hand'], p['left'], p['strength'])]
        n = len(p['tune'].strip('\n').split('\n'))
        T, h = n * m, (p['half'] or (n + 1) // 2) * m
        s.tempo((0, pace * .965), (m, pace), (h - m, pace * 1.01), (h - .5, pace * .975), (h + 1, pace), (T - 2 * m, pace * .995), (T - m, pace * .93), (T - m * .4, pace * p['end']), (T + m, pace * p['end']))
        weight = p['weight'] or [.96] + [1 + .035 * (k % 4 in (1, 2)) for k in range(1, n - 1)] + [.88]
        line = self.line(p)
        struck = {a for a, *_, kind in line if kind in ('', '(')}
        for name, text, v in left:
            v *= self.balance.get(title, 1)
            rows, size = text.strip('\n').split('\n'), round(m / p['step'])
            assert len(rows) == n == len(weight), (title, name, len(rows), n, len(weight))
            rows = [' '.join('-' * size) if r.strip() == '.' else r for r in rows]
            if p['thin']:
                rows = [waits(r, b * m, p['step'], struck, m, self.breath) for b, r in enumerate(rows)]
            accomp(s, name, '\n'.join(rows[:-1]), m, p['step'], v * t, weight[:-1], lean, p['accent'])
            accomp(s, name, rows[-1], m, p['step'], v * t, weight[-1:], lean, p['accent'], tie=m * .4, start=(n - 1) * m)      # the last chord rings
        sung = [(a, ns[0], who) for a, ns, _, _, who, kind in line if not kind]
        mid = {w: sum(x for _, x, y in sung if y == w) / sum(y == w for *_, y in sung) for w in {y for *_, y in sung}}
        for a, ns, d, v, who, kind in line:
            if kind == '~':
                s.strum(self.hand, a, ns, d, float(v) * t, spread=.2, hand='l')
            elif kind == '*':
                s.play(self.star, a, ns[0], d, round(v * t, 3), hand='<')
            elif kind == '<':
                s.play('celesta', lean(a), ns[0], d, float(v or .21) * t, hand='<')
            elif kind == '(':
                s.play(self.hand, lean(a), ns[0], d, float(v or .33) * t, hand='i', late=-.004)
            if kind:
                continue
            next_ = next((z for z in sung if z[0] > a + .01), (T, 0, ''))
            near = next_[2] == who and abs(next_[1] - ns[0]) == 1 and next_[0] - a < d + .3         # before a half step the note is stopped, everything else overlaps
            if v is None or v[0] in '+-':
                x = p['sing'] + .0125 * max(-9, min(9, ns[0] - mid[who])) + (.015 if a % m == 0 else 0) - (.07 if d < .35 else .045 if d < .55 else .025 if d < .8 else 0)
                x -= .03 if next_[0] - a > d + .8 else 0
                x = max(.30, min(.62, x)) + (int(v) / 100 if v else 0)
            else:
                x = float(v)
            for k, note in enumerate(ns):
                name = self.voices[who][min(k, len(self.voices[who]) - 1)]
                s.play(name, lean(a), note, d + (0 if near else .1), round(x * t * (.78 if k else 1), 3), hand='i' if k else 'r', late=.009 + .006 * k,
                       **({'release': .07 if near else .28} if name == 'vibraphone' else {}))
            if self.shine and self.voices[who][0] == 'vibraphone' and ns[0] >= 72 and d >= self.shine:
                s.play('celesta', lean(a), ns[0], d, round(x * .5 * t, 3), hand='i', late=.008)
        for e in s.d['events']:
            if e['i'] == 'accordion':               # it breathes
                long = e['d'] > 1.1
                e.update(late=-.03, attack=.12 if long else .05, release=.12, swell=[(0, -5), (.4, 0), (1, -7)] if long else [(0, -2), (.5, 0), (1, -2)])
        return s

    def book(self):
        return [dict(name=p['name'], form=p['form'], score=self.write(p, self.seed * 100 + k).d, rest=p['rest'], needs=p['needs'], weight=1.0, opens=p['opens']) for k, p in enumerate(self.pages)]


def eighths(late):
    """The off-beat eighth and the sixteenths a hair later; triplets stay even."""
    return lambda t: t + {.5: late, .25: late / 2, .75: late / 2}.get(round(t % 1, 2), 0)
