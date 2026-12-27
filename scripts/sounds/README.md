# The sounds of the cards at the 3D table

`src/table3d/sound/cards.pack` holds every sound of the 3D table that is not a
voice: cards, coins, the broom. It is made here, with one command. When which one
is played, how loud and from where: `src/table3d/sound/CardSounds.ts` and
[docs/table3d.md](../../docs/table3d.md). The 2D table has its own files in
`public/sounds`; nothing here changes them.

```bash
pip install -r scripts/sounds/requirements.txt   # numpy, scipy; kit a needs ffmpeg as well
npx tsx scripts/sounds/build.ts
npx vitest run scripts/sounds src/table3d/sound
```

The dice are seeded: the same sources make the same pack, byte for byte.

| File | What it is |
|------|------------|
| `build.ts` | Makes a kit, packs it, takes it out of the pack again, measures that, and only then writes the file |
| `recorded.py` | Kit **a**, the one that ships: single touches cut out of the recorded cards in `public/sounds` |
| `modelled.py` | Kit **b**: every sound computed |
| `make.py` | How many variants there are, and how loud; writes a kit as WAV files |
| `dsp.py` | Filters, noise, the measure of loudness |
| `measure.py` | Start, length, spectrum, loudness, DC, clicks at the ends and in loops; fails if something is wrong |
| `render.py` | A soundtrack for a film of the table, from a list of what was heard |

## Two kits

```bash
npx tsx scripts/sounds/build.ts --kit=b                       # ships the other one
npx tsx scripts/sounds/build.ts --kit=b --out=/tmp/b.pack --listen=/tmp/b   # only to listen to it
```

To make the other one the default, change `SHIPS` in `build.ts`.

- **a** is cut from *Casino Audio* by Kenney (CC0). Of those recordings only the
  instants are used in which a card touches something (`TICKS`, `HITS`, `SLIDES`
  in `recorded.py` say where they are), without the boom of the air that hit the
  microphone, and with one microphone of the two. A card that comes to lie is an
  edge, then a hit, then a trace of air and table. The broom and the coin of the
  2D table are left alone: where they come from is not written down anywhere. The
  broom here is made of sliding cards, and the coin rings when a recorded chip
  strikes it.
- **b** is computed from what happens: contacts that make a sheet of cardboard buzz
  for a millisecond, air pressed out under the card, a table below that hardly
  answers, fibres that catch.

Both take what the recorded cards show when they are measured: a touch is 20 dB
down after 5 to 20 ms, and friction is hardly rougher than plain noise. The rest
comes from the sound classifier built into macOS (`SNClassifySoundRequest`),
which was asked what it makes of them. A flick has to be over as soon as the card
is free: with a tail, or a wide sweep, it was taken for a coin. Much of the table
below, and a card was somebody knocking; a broom that is loud at once was
fireworks. It is a hint and no judge: it has no word for a playing card.

## What a sound has to be like

- It is there at once: no silence in front. Only the broom comes nearer, and is
  loudest after about 0.4 s. `square` is a rattle that ends in a tap; its `at` in
  the pack says when.
- **All are equally loud**, -23 dB (`LOUD` in `dsp.py`): the loudest eighth of a
  second, weighted like the ear (ITU-R BS.1770). So `LEVEL` in `CardSounds.ts`
  says how loud each one is heard against the others, and the kits can be
  exchanged. The opponents' voices are at -16.5 dB, measured the same way (the
  median of all lines).
- No peak above 0.8: `LEVEL` goes up to 1.25, and full scale is the end.
- `rub` is a loop: its last sample is followed by its first.
- Less than 300 kB together (`MOST_BYTES` in `kit.ts`). Four bits a sample, no MP3:
  that begins with a silence of its own, different in every browser.

`--surfaces=cloth,wood,stone` makes what falls on a bare table as well. Every
table has a cloth so far, so the pack leaves them out. All three together are too
large with this many variants: take some away in `VARIANTS` in `make.py`.

## A film with sound

`CardSounds` tells `__cardSounds` of everything it plays. Collect that into a JSON
list, and

```bash
npx tsx scripts/sounds/build.ts --out=/tmp/kit.pack --listen=/tmp/kit
python3 scripts/sounds/render.py /tmp/kit heard.json sound.wav --room=osteria --seconds=12
```

Times count from the beginning of the film: take the clock of the audio context
at the first picture away from `t` and `from`.

The numbers only find faults. After a change, listen.
