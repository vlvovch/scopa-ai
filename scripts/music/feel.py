"""
Does a page flow, or does it plod like somebody who is learning the piano? Numbers for every page of a book:

  python3 scripts/music/feel.py furbo gpt ...

  beat      beats a minute
  notes     new notes a second
  gap       median time from one beginning to the next, s                                   at most 0.42
  waiting   part of the page spent in gaps longer than 0.6 s                                at most 42 %
  on beat   part of the notes that fall on a beat; bars of one plain note a beat have 100   at most 65 %
  stretch   the longest time in which something begins at least every 0.45 s                at least 4 s
  both      part of the page (in steps of 2 s) in which tune and accompaniment are heard    at least 75 %

The bounds are those of two pieces that were liked (furbo A0, B0 and F0, gpt A0, B0 and A1) against a book that was not: "very slow, like when you
learn to play piano" had 0.6 to 0.9 s from note to note, and whole bars of one note a beat. What is outside is marked with a !. A waltz that
beats time (Scimmietta) may be, and one who thinks between two phrases (Claude). The numbers find a page that plods; they do not make one that is good.
"""
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np

sys.dont_write_bytecode = True
HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))

import render as R  # noqa: E402
from make import book_of, last_bar  # noqa: E402


def feel(d):
    notes, clock = R.expand(d), R.Clock(d)
    end = max(s['t'] + s['d'] for s in notes)
    at = np.array([s['t'] for s in notes])
    gap = np.diff(at[np.concatenate(([True], np.diff(at) > .05))])         # what begins together begins once
    beats = np.array([e['t'] for e in d['events']])
    run = stretch = 0
    for g in gap:
        run = run + g if g <= .45 else 0
        stretch = max(stretch, run)
    # Who has the tune says hand='r' in the score; where nobody does, the instruments are the layers
    layers, hands = defaultdict(list), any(e.get('hand') == 'r' for e in d['events'])
    for e in d['events']:
        layers[e.get('hand') == 'r' if hands else e['i']].append(clock(e['t']))
    both = np.mean([sum(any(a <= t < a + 2 for t in layer) for layer in layers.values()) >= 2 for a in np.arange(0, end, 2.0)])
    return dict(seconds=last_bar(d), beat=60 / np.median(np.diff([clock(b) for b in range(int(beats.max()))])), notes=len(notes) / end, gap=np.median(gap),
                waiting=gap[gap > .6].sum() / end, onbeat=np.mean(np.abs(beats - np.round(beats)) < .02), stretch=stretch, both=both)


def main():
    for who in sys.argv[1:]:
        print(f'{who:12s} seconds beat notes   gap  waiting on beat stretch both')
        for p in book_of(HERE / 'scores' / f'{who}.py'):
            f = feel(p['score'])
            mark = lambda bad: '!' if bad else ' '  # noqa: E731
            print(f"  {p['name']:>7s} {p['form']}  {f['seconds']:5.1f}  {f['beat']:3.0f}  {f['notes']:4.2f}  {f['gap']:4.2f}{mark(f['gap'] > .42)}   {100 * f['waiting']:3.0f} %{mark(f['waiting'] > .42)}"
                  f"  {100 * f['onbeat']:3.0f} %{mark(f['onbeat'] > .65)}  {f['stretch']:4.1f}{mark(f['stretch'] < 4)} {100 * f['both']:3.0f} %{mark(f['both'] < .75)}")


if __name__ == '__main__':
    main()
