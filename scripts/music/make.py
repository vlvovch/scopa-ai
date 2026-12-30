"""
Works out the book of one opponent for build.ts, which packs it: the tones as raw samples, the pages as finished notes, and how loud
everything has to be. On its own:

  python3 scripts/music/make.py <score.py> <folder> [listen]

Writes <folder>/index.json and <folder>/tones.f32, and with `listen` every page as a WAV file.
"""
import importlib.util
import json
import math
import sys
from pathlib import Path

import numpy as np

sys.dont_write_bytecode = True
HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))

import instruments as I  # noqa: E402
import render as R  # noqa: E402
from bank import get, tell  # noqa: E402

LOUD = -23.0            # LUFS of the whole book; how loud it is at the table says LEVEL in src/table3d/music/Music.ts
KEYS = {'name', 'form', 'score', 'rest', 'needs', 'weight', 'opens'}
DAMPED = 0.02           # s: shorter is a click


def book_of(path):
    path = Path(path)
    sys.path.insert(0, str(path.parent))        # scores may use each other
    spec = importlib.util.spec_from_file_location(path.stem, path)
    score = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(score)
    return score.book()


def last_bar(d):
    """Seconds until the end of the bar in which the last note is let go."""
    meter = d.get('meter', 4)
    end = max(e['t'] + e['d'] for e in d['events'])
    return R.Clock(d)(math.ceil(end / meter - 0.02) * meter)


def one(pages, what, of):
    """What has to be the same on every page."""
    found = {json.dumps(of(p['score']), sort_keys=True) for p in pages}
    if len(found) > 1:
        raise SystemExit(f'the pages differ in {what}: {" / ".join(sorted(found))}')
    return json.loads(found.pop())


class Numbered(dict):
    """Gives everything new the next number."""

    def __missing__(self, what):
        self[what] = len(self)
        return self[what]


def main():
    path, folder = sys.argv[1], Path(sys.argv[2])
    listen = 'listen' in sys.argv[3:]
    folder.mkdir(parents=True, exist_ok=True)
    pages = book_of(path)
    for p in pages:
        if set(p) != KEYS:
            raise SystemExit(f'page {p.get("name")}{p.get("form")}: has {sorted(p)}, not {sorted(KEYS)}')
    venue, echo = one(pages, 'venue', lambda d: d['venue']), one(pages, 'wet', lambda d: d['wet'])
    names = sorted({e['i'] for p in pages for e in p['score']['events']})
    mixes = {n: one([p for p in pages if any(e['i'] == n for e in p['score']['events'])], f'the mix of {n}', lambda d: d['mix'].get(n, {})) for n in names}

    tones, manners, out, power = Numbered(), Numbered(), [], []
    for p in pages:
        d, title = p['score'], f'{p["name"]}{p["form"]}'
        x, notes, most, stolen = R.mixdown(d)
        blocks = R.powers(x)
        power.append(blocks)
        finished = []
        for s in notes:
            semis, loud, cut = R.finish(s)
            release = -1 if s['ring'] else max(DAMPED, round(s['release'], 4))
            note = dict(at=s['t'], held=s['d'], tone=tones[s['i'], s['key'], s['var']], cents=100 * semis, loud=loud, cutoff=min(cut, R.RATE * 0.46),
                        manner=manners[names.index(s['i']), round(s['pan'], 2), round(s['attack'], 4), release])
            if 'cut' in s:
                note['stop'] = dict(at=s['cut'], fade=s['fade'])
            if 'bend' in s:
                note['bend'] = [(t, 100 * semi) for t, semi in s['bend']]
            if 'swell' in s:
                note['swell'] = s['swell']
            finished.append(note)
        sec = last_bar(d)
        out.append(dict(name=p['name'], form=p['form'], opens=p['opens'], weight=p['weight'], needs=p['needs'], rest=p['rest'], seconds=round(sec, 3), notes=finished))
        print(f'  {title:6s} {sec:5.1f} s, {len(notes):4d} notes, at most {most} at once, {stolen} cut short for that, {R.lufs(blocks) :.1f} LUFS')
        if listen:
            R.write(str(folder / f'{title}.wav'), x)

    # One factor for the whole book: what is meant to be softer than the rest stays so
    gain = LOUD - R.lufs(np.concatenate(power))
    parts = []
    for n in names:
        motor = mixes[n].get('motor', I.ALL[n].motor)
        parts.append(dict(name=n, gain=10 ** ((mixes[n].get('db', 0) + I.ALL[n].level + gain) / 20), wet=mixes[n].get('wet', 1), motor=motor or None))
    rows, raw = [], []
    for what in tones:
        b = get(*what)
        raw.append(b['raw'])
        rows.append(dict(length=len(b['raw']), half=b['half'], loop=[b['from'], b['to']] if b['to'] else None, tau=round(b['tau'], 4), gain=round(b['gain'], 5)))
    np.concatenate(raw).astype('<f4').tofile(folder / 'tones.f32')
    (folder / 'index.json').write_text(json.dumps(dict(venue=venue, echo=echo, parts=parts, manners=list(manners), tones=rows, pages=out)))
    print(f'  {sum(p["seconds"] for p in out) / 60:.1f} minutes on {len(out)} pages; the whole book is made {gain:+.1f} dB louder')
    tell(set(tones))


if __name__ == '__main__':
    main()
