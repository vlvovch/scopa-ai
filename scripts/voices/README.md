# The opponents' voices

What the opponents at the 3D table say (`src/table3d/director/lines.ts`), and
the sounds they make instead (`noises.ts` beside it: a laugh, a groan, a hum), is
recorded beforehand with a speech model on your own computer and shipped as
sound files. Nothing is synthesised while somebody plays, and no text leaves the
player's device. How the game plays them: [docs/table3d.md](../../docs/table3d.md).

Every voice is invented. The model makes it from a description in words
(`VOICES` in `cast.py`); nobody's recording is used, and no known voice is
imitated. Keep it that way.

| File | What it is |
|------|------------|
| `cast.py` | The casting: the description of each voice, its moods, which cue is said in which mood, its colour (ffmpeg filters), exceptions for single lines |
| `samples/` | One sample for each opponent, language and mood. **They are the voices**: every line is recorded from them, so a new line sounds like the old ones |
| `render.py` | Records, proofreads and finishes the lines |
| `noises.py` | Records the sounds without words, measures them and finishes the chosen ones |
| `lines.ts` | Prints the lines as JSON, or with `--noises` the sounds |
| `pack.ts` | Turns what is finished into `src/table3d/speech/packs/*.voice`. What it is not given stays as it is in the packs |

## What you need

A Mac with Apple silicon and 16 GB of memory, `ffmpeg`, Python 3.12, and about
7 GB for the models. They are on huggingface.co, under the names in `MODELS` in
`render.py`:

- `mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-8bit` (Apache 2.0): only to
  invent a voice
- `mlx-community/Qwen3-TTS-12Hz-1.7B-Base-8bit` (Apache 2.0): speaks the lines
- `mlx-community/whisper-large-v3-turbo-4bit` (MIT): proofreads them. If it
  complains about a missing processor, add the tokenizer and preprocessor files
  of `openai/whisper-large-v3-turbo` to its folder

```bash
python3.12 -m venv ~/voices/env
~/voices/env/bin/pip install -r scripts/voices/requirements.txt
```

The models go into `~/voices/models/<name>`. `~/voices` stands for any folder
outside the repository; everything in between lands there.

## A line was changed or added

```bash
npx tsx scripts/voices/lines.ts > ~/voices/lines.json
cd ~/voices
env/bin/python <repo>/scripts/voices/render.py lines  . furbo
env/bin/python <repo>/scripts/voices/render.py match  . furbo
env/bin/python <repo>/scripts/voices/render.py proof  . furbo
env/bin/python <repo>/scripts/voices/render.py report . furbo
env/bin/python <repo>/scripts/voices/render.py master . furbo
cd <repo>
npx tsx scripts/voices/pack.ts ~/voices/master
npx vitest run src/table3d/speech
```

- A pack always holds all lines of a voice, so without the takes of last time
  the whole voice is recorded again: about 100 lines, ten minutes.
- `lines` makes two takes of each line, `match` compares them with the samples
  (now and then the model slips into another voice), and `proof` writes down what
  a speech recogniser hears in them. Run the three again, up to twice: lines
  without a good take get more.
- `report` lists the lines the recogniser did not understand. For a laugh or a
  sigh that means nothing: listen to it.
- Run one step at a time. Two speech models at once do not fit into 16 GB, and
  the computer slows to a crawl.

Then **listen**, in the workbench: `/lab3d.html?lab=voices&who=furbo&lang=it`.
The recogniser notices wrong words, but not a wrong stress or a dull reading.

A line that goes wrong: write it the way it sounds in `SPOKEN` in `cast.py`
(the speech bubble keeps the text of `lines.ts`) and delete its takes, or pick
another take by its number in `TAKE`.

Takes do not know which mood they were recorded in. After a change to
`CUE_MOOD`, `CUE_MOOD_OF` or `SAMPLE_INSTEAD`, delete the takes of those lines.

## A sound without words

```bash
npx tsx scripts/voices/lines.ts --noises > ~/voices/noises.json
cd ~/voices
env/bin/python <repo>/scripts/voices/noises.py takes  . furbo
env/bin/python <repo>/scripts/voices/noises.py design . furbo
env/bin/python <repo>/scripts/voices/noises.py rank   . furbo
env/bin/python <repo>/scripts/voices/noises.py master . furbo
cd <repo>
npx tsx scripts/voices/pack.ts ~/voices/noises/master
npx vitest run src/table3d/speech
```

- The text in `noises.ts` is for the bubble. What the model is given to read is
  in `NOISES` in `cast.py`: two spellings of each sound, the samples to try, and
  what it is to do.
- The model reads aloud, and only now and then it really laughs. So there are a
  dozen takes of each: `takes` in the voice of the samples, `design` invented
  anew from the description of the voice. The second kind laughs better, for too
  long, and not always in the same voice: take one only if its pitch fits and
  nothing of the first kind will do, and cut it.
- `rank` knows what to look for (`KINDS`): a laugh has three to seven bursts,
  four to six of them in a second, and falls; a groan is one sound that falls and
  is rough; a hum has no overtones to speak of. With Pillow installed it also
  draws the best six of each into `noises/furbo.png`: a word that slipped in, a
  "k" at the end or a breath before a laugh are easy to see there.
- The best take is used unless `noises/chosen.json` names another one, or a part
  of one in seconds: `{"furbo": {"heh": ["design0.en.0", 0.27, 1.4], "argh": "base1.it.2"}}`.
- Both languages have the same recording, each under its own spelling, unless it
  is chosen for each: `{"ow": {"en": "base0.en.0", "it": "base1.it.1"}}`.
- A part that is cut out is faded at both ends. What a hum has above 500 Hz is
  made louder (`for_phones`): the loudspeaker of a phone has nothing below that,
  and without it a "Hmmm…" would be heard on a computer only.
- Whisper is a good judge at the end: it writes down "Ha ha ha!", "Phew!" and
  "Mm-hmm" where that is what one hears, and some word where a hiss or a very soft
  chuckle is all there is. Then listen: `/lab3d.html?lab=voices&who=furbo`,
  "play sounds".

## A new voice

Describe it in `cast.py` (`VOICES`, where it lies in `PITCH`, `LETTERS_PER_SECOND`,
`COLOUR`), then

```bash
env/bin/python <repo>/scripts/voices/render.py samples . newcomer
env/bin/python <repo>/scripts/voices/render.py choose  . newcomer
```

`samples` lets the model invent six candidates for each mood and language, and
`choose` takes those that sound most like one and the same person. It prints how
much they do: a sample no more like the others than a stranger is needs more
candidates (`CANDIDATES=12 MOODS=cross` before `samples`), or another mood's
sample in its place (`SAMPLE_INSTEAD`). Then go on as above.

`choose` overwrites the samples of the voices it is run for, and moves the lines
recorded from the old ones aside. Never run it for a voice that is to stay.
