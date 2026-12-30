# The music at the 3D table

Somebody plays in the corner while two play cards. Each opponent has music of
its own, `src/table3d/music/packs/<persona>.music`, and it is made here from
scores, with one command. When it is played, how loud, and which page comes
next: `src/table3d/music/` and [docs/table3d.md](../../docs/table3d.md).

Every tune is made up, and every tone is computed: no recordings, no sounds that
come with a computer, no tune that exists already, not even a traditional one.
Keep it that way.

```bash
pip install -r scripts/music/requirements.txt    # numpy, scipy
npx tsx scripts/music/build.ts                   # everybody who has a score
npx tsx scripts/music/build.ts furbo --listen=/tmp/furbo   # one of them, and every page as a WAV file
npx vitest run scripts/music src/table3d/music
```

The dice are seeded: the same score makes the same pack, byte for byte. Listen to
the result at `lab3d.html?lab=music&who=furbo`, through the player of the game,
with the opponent talking into it.

| File | What it is |
|------|------------|
| `scores/<persona>.py` | The music. `book()` returns its pages |
| `scores/flow.py` | A shorter way of writing, for Gemini, OpenRouter, Apple and the masked guest: one line of text a bar for the accompaniment and one for the tune |
| `instruments.py` | Every instrument, computed: strings and bars as sums of partials that die away, reeds and pipes as loops |
| `bank.py` | The tones that go into a pack: one for five or six semitones |
| `render.py` | The language of the scores, and a player in numbers that does what `Band.ts` does in the browser |
| `feel.py` | `python3 scripts/music/feel.py furbo gpt`: does a page flow or does it plod? Numbers for every page, a `!` where one is outside what was liked |
| `make.py` | Works out a book: which tones it needs, its pages as finished notes, its loudness |
| `coder.ts` | Writes tones as ADPCM. It looks ahead and hides its noise under the note, which `encodeClip` of the card sounds does not: a note sounds on for seconds |
| `build.ts` | All of it, one after the other, and writes the packs |

## A book

In the game no score is computed. It chooses among finished pages, which can
follow each other in any order. `book()` returns a list of them:

| | |
|---|---|
| `name`, `form` | The section (`'A'`), and which form of it (0, 1, 2 ...). A name never comes twice running, nor the same form of it the next time |
| `score` | `Score.d`: begins at beat 0, holds only this page, and everything in it rings out by itself |
| `rest` | `[least, most]` seconds of silence after its last bar |
| `needs` | Seconds of silence it wants before it: 0, or more for another key |
| `weight` | How often compared with others, 1 as a rule |
| `opens` | Whether it may be the first at the table |

All pages have the same `mix`, `wet` and `venue` (the opponent's own). The last bar
is the one in which the last note is let go. Seven to nine minutes of different
music, at least five names with two to five forms each, pages of 20 to 45 seconds, rests of
3 to 8 seconds, 155 kB of tones at most and
200 kB together (`MOST_TONES`, `MOST_BYTES` in `pack.ts`), twelve notes at once, also
where one page still rings when the next begins.
`src/table3d/music/packs.test.ts` holds the packs to that. The build makes the whole
book as loud as every other (-23 LUFS) with a single factor: what is softer than the
rest stays so.

What there is now:

| | Instruments | Pages / names | Minutes | New notes a second, in a page / rests included | kB |
|---|---|---|---|---|---|
| `scimmietta` | street organ (two stops made in the score itself), mandolin, a little celesta | 19 / 6 | 8.2 | 3.5 / 2.8 | 140 |
| `furbo` | nylon guitar, mandolin, bass | 18 / 6 | 7.7 | 2.9 / 2.4 | 136 |
| `esperto` | vibraphone, felt piano, bass, accordion | 15 / 5 | 7.6 | 3.2 / 2.7 | 176 |
| `claude` | electric piano, nylon guitar | 17 / 5 | 8.6 | 2.1 / 1.7 | 123 |
| `gemini` | electric piano, vibraphone, guitar | 14 / 5 | 8.8 | 2.6 / 2.3 | 170 |
| `gpt` | felt piano, a speck of celesta | 18 / 6 | 9.1 | 3.1 / 2.7 | 92 |
| `openrouter` | guitar, felt piano, vibraphone, mandolin | 15 / 5 | 8.2 | 3.0 / 2.5 | 162 |
| `apple` | felt piano, vibraphone, a speck of celesta | 14 / 5 | 7.6 | 3.1 / 2.6 | 128 |
| `maschera` | nylon guitar, mandolin, accordion | 15 / 5 | 8.3 | 3.2 / 2.7 | 144 |

What `opens` is the first impression: not the busiest page of a book.

## A score

```python
from render import Score
s = Score(bpm=88, venue='osteria', swing=0.0, seed=1, wet=2.0, human=1.0, meter=4)
```

`venue` is the room: `osteria`, `studio`, `piazza`, `terrazza`. `swing` 0..1 (1 = triplets). `seed`: another seed, another evening of the same player. `wet`: factor on
the echo of the room. `human` 0..1.5: how much time and strength wander (1 = some ms, about 1 dB). `meter`: beats of a bar (the first beat gets 0.5 dB).
Times and lengths are in **beats**, counted from 0. Every method returns the score, so calls can be chained.

| Method | |
|---|---|
| `tempo((beat, bpm), ...)` | the tempo moves in straight lines between the points; replaces `bpm` |
| `mix(name, db=, pan=, bright=, wet=, motor=)` | per instrument: dB, -1..1, factor on the low-pass (0.6 = darker), factor on the echo, `[Hz, depth]` or 0 |
| `play(name, t, n, d=1, v=0.6, **more)` | a note (`'A4'`, `'Bb3'`, 69) or a list of notes together. `v` 0..1 is strength: loudness goes with v^1.5 (0.5 = -9 dB, 0.25 = -18 dB) and the tone gets brighter |
| `strum(name, t, notes, d=1, v=0.55, spread=0.035, up=False, **more)` | a chord string after string, over `spread` seconds |
| `tremolo(name, t, n, d, v=0.45, swell=((0,-5),(0.35,0),(1,-6)), rate=11.5, **more)` | alternating strokes (mandolin); `swell`: (0..1 of the length, dB) |
| `phrase(name, start, end, lift=2.5, wait=0.03, top=0.6)` | one breath for all notes of `name` that begin in it: louder towards `top`, the last ones up to `wait` s late. **Use it for every phrase** |
| `render('/tmp/x', loud=-23.0)` | `/tmp/x.wav` at that many LUFS, to listen to while you write; prints loudness, notes at once and kB |

`more` for a single note: `pan`, `late` (s, may be negative), `ring=True` (is not damped at its end), `bend=[(beats after the start, semitones), ...]`,
`swell=[(0..1, dB), ...]` (bellows; `play` and long notes), `attack`, `release` (s), `bright`.

A note is damped after `d` beats: for a guitar that rings through the bar give the length to the end of the bar, not the distance to the next note.
At most 12 notes sound at once; a 13th cuts the quietest ("cut short for that": should be 0). The same pitch struck again within 3 s takes the neighbouring note of
the bank if it is at most 4 semitones away, so repeated notes differ.

## Instruments

kB is the whole range; a book pays only for the tones it uses, so three or four
instruments. On a phone nothing below about 250 Hz is heard: the last column is
what a note low in the range loses there.

| Name | Range | kB | How it likes to be played | Phone |
|---|---|---|---|---|
| `guitar` | D2 (38) - A#5 (82) | 65 | Nylon, fingers. Broken chords, thumb 0.5-0.6, inner notes 0.3-0.45, tune on top 0.5-0.65. Best E2-E5. `strum` with spread 0.05-0.1 | -6 dB |
| `mandolin` | G3 (55) - F6 (89) | 73 | Short phrases G4-E5 at 0.4-0.55; stay below B5, and from F5 up softer (0.06 less) and darker (`bright=0.7`): that is where the opponent speaks. `tremolo` only for a long note now and then, 0.3-0.4: alone and loud it is nagging | -2 dB |
| `bass` | E1 (28) - A3 (57) | 35 | Upright, one finger. Few notes, 0.45-0.6, with ends (`d` shorter than the distance). Best A1-D3 | -9 dB |
| `feltpiano` | C2 (36) - E6 (88) | 67 | Soft and close, 0.3-0.55. Open chords (tenths, not thirds below C3), long lengths as with the pedal | -6 dB |
| `epiano` | E2 (40) - D#6 (87) | 62 | Chords of four notes C3-C5 at 0.35-0.5; above 0.7 it barks | -5 dB |
| `vibraphone` | F3 (53) - E6 (88) | 43 | One or two notes at a time, long, 0.35-0.55, C4-C6; the motor turns (`motor=0` stops it) | -12 dB at G#3, 0 from B4 |
| `accordion` | C3 (48) - E6 (88) | 58 | Tune legato C4-E5 with `swell` on each long note, chords short and soft (0.25-0.3) behind the beat. Never bare held thirds or fifths: a horn. `mix(bright=0.6..0.8)` if the opponent speaks much | -1 dB |
| `organ` | E3 (52) - D#6 (87) | 48 | Street organ. Short notes with gaps, mezzo, waltz figures; every key a little out of tune on purpose | -2 dB |
| `pad` | A#2 (46) - A5 (81) | 65 | Only as a cloth under others: 2-3 notes, 4 beats and longer, 0.25-0.4, `mix(db=-6)`; comes in over 0.9 s | -4 dB |
| `celesta` | C5 (72) - E7 (100) | 32 | Weak: alone it is a doorbell. At most a single soft note (0.25-0.35) below C6 as a colour | 0 |
| `brush` | `'tap'`, `'sweep'`, `'swish'` | 29 | Weak: alone the taps are crackle. `'sweep'` at 0.2-0.35 under a full band, no taps on every beat | |
| `shaker` | `'soft'`, `'long'` | 12 | Weak: barely, 0.2-0.3 | |
| `snap` | `'snap'` | 4 | Weak: dry like a knock on wood. Better not | |

For the noises the name stands in place of the pitch: `s.play('brush', 0, 'sweep', .5, .3)`.

## What it has to be

Somebody who plays with ease in the corner of the room. A quiet accompaniment runs on by
itself, 6 to 9 dB below the tune, and above it there is one tune in real phrases, strength
0.28 to 0.62; no second one, and nothing that answers every bar.

What was liked: Furbo's guitar and GPT's piano as they are now. What was not: a first
version of Furbo, too busy because several tunes talked at once, and after it slow pages with
much air, "very slow, like when you learn to play piano". Air inside a phrase is what makes
it plod: the rests belong between the pages. `feel.py` measures that. In the two that were
liked the median from one beginning to the next is 0.34 and 0.38 s (in the slow pages it was
0.6 to 0.9), less than half of the time is spent in gaps over 0.6 s, something begins at
least every 0.45 s for more than 4 s on end, about half of the notes fall beside the beat,
and tune and accompaniment are nearly always there together. Outside the bounds on purpose:
Scimmietta's organ, a waltz that beats time, and Claude, who leaves more air than the
others and in `ponder` has no tune at all.

Nothing nagging, no hook that annoys the tenth time; no drums that mark the time; tunes
mostly below E5, little between 1 and 3 kHz, where the opponent speaks.
The harmony has to be complete without the bass (phone). Each page begins and ends so
that any other can come after it, and none leans on the end of the one before. A tune
is played once on most pages: a page that repeats it is heard twice as often as it seems.

A tune can become one that exists without anybody meaning it. Four notes are enough if both
begin with them: `G C Eb D` in C minor was The Godfather, `G Bb D C` The Sound of Silence.
Look for the steps between the notes, in any key, not for the notes.

## How close the game is to the file

Pages were played by `Band.ts` in an `OfflineAudioContext` in Chrome and by
`render.py`: the same loudness within 0.1 dB, octaves of the spectrum below 2.5 kHz
within 0.5 dB, the loudness in steps of 0.1 s within 0.15 dB (median; 1 dB for 95 % of
them). Above that `render.py` does not know the noise of the coding: with Esperto's
accordion the game has up to 6 dB more there, some 50 dB below the music.
Whoever changes one of the two changes the other. The echo has the same noise in
both: with another one single bands are 1 dB off.

The numbers only find faults. After a change, listen.
