# The 3D table

An alternative view of both games: you sit at a table in Italy, the opponent
sits across from you with their cards in hand, looks at you, thinks, plays,
gloats and sulks. It is a *view*: rules, bots, statistics and multiplayer are
the games' own, exactly as with the 2D table. Only the steps of a turn take
their own time.

Status: not deployed. Nothing keeps it out of the iOS app: a build for it
contains the 3D table and its switch, and it has not been tried in the app's
web view.

## How it fits together

```
ScopaApp / BriscolaApp                  state machine, timers, handlers (shared with 2D)
  └─ ui/ScopaTable3D, BriscolaTable3D   game state → TableSnapshot (adapters/) and overlay texts (ui/hud.ts)
      └─ Table3D.tsx                    loading picture, way back to 2D
          └─ ui/TableView.tsx           lazy, through ui/load.ts: the overlay (DOM) around the canvas
              └─ TableEngine.ts         owns the parts below, one per page
                  ├─ stage/             renderer, camera, post-processing, quality tiers
                  ├─ venues/            backdrop, lights, props; table.ts is the table itself
                  ├─ cards/             the 40 physical cards: layout, choreography, picking
                  ├─ characters/        the opponents (Character interface)
                  ├─ effects/           broom, coins, confetti
                  └─ director/          snapshot diff → events → reactions, looks, camera, remarks
```

There are two sides, and `ui/` has files of both:

- **The games' side** is in the games' own bundles: `ui/ScopaTable3D.tsx`,
  `ui/BriscolaTable3D.tsx`, `ui/useTable3D.ts` (which view is on, the turn
  lengths), the small hooks and pictures these need, and behind them
  `Table3D.tsx`, `adapters/` (pure, tested) and `timing.ts`.
- **The lazy side** is whatever `ui/TableView.tsx` imports: three.js, the
  engine and the overlay (scores, names at the piles, whose turn it is,
  speech, the cards as buttons for the keyboard and for screen readers). The
  games' side must never import it statically.
- Types may cross: `contract.ts` and `ui/hud.ts` are there for that, without
  three.js. Code that both sides use at run time (`timing.ts`, the tables in
`contract.ts`) must be used by both games, or the build of one of them fails; `ui/sides.test.ts` finds it
  sooner.

The games describe what is on the table on every render (`TableSnapshot`); the
3D side finds the differences and animates. It must cope with skipped steps
(instant speed, a background tab, a reload in mid-game): whatever the snapshot
says is where the cards end up.

World units and proportions: `space.ts`. Turn lengths: `timing.ts`.

## Choosing the view

The setting `tableView` (`2d` is the default, also for everyone who has used
the site before) is offered on the start screen, in the settings and beside
the table, where it switches in the middle of a game. `?table=3d` and
`?table=2d` choose it by link; the parameter leaves the address bar at once.
The system's reduced-motion setting stills the camera and leaves out coins,
confetti and the broom.

`view3dQuality` is a fixed tier or `auto`. `auto` starts with a guess from the
device and watches the frame rate (`FrameRateGovernor` in `stage/quality.ts`):
below 45 a second it draws fewer pixels, then goes down a tier, and never up
again. Only if half the pixels do not help and the rate is about 30, it takes
that for a device saving power, gives the pixels back and is content with 30.
A change of tier in the middle of a game applies to resolution, bloom and
shadows at once; opponent and place keep the geometry they were built with
until they are made again.

**The cloth** is the setting `tableCloth`: `place` (the default) or one of six
by name (`ClothId`). `VENUE_CLOTH` in `contract.ts` says which one belongs to
which place, `clothIn` which one lies there. `tableStyle` is the classic
table's alone; the settings offer whichever belongs to the table on screen.
Another place gets its cloth in the dark, with a new table; chosen in mid-game,
the old cloth stays until the new one is ready and then fades out
(`venues/clothChange.ts`). Only the cloth in use is in memory: its `Dress` must
free everything it made. To add one: its name in `TableCloth` and
`TABLE_CLOTHS` (`useSettings.ts`), a `DressMaker` in `venues/table.ts` (another
colour of felt or check is one set of colours in `felt.ts` or
`checkedCloth.ts`), its name in `en.ts` and `it.ts`, a swatch in
`SettingsModal.module.css`, a colour in `LoadingTable.module.css`. Keep the
playing area calm and darker than the cards.

### Loading, and when it fails

three.js, the view, every opponent and every place are lazy chunks of their
own (`table3d-*.js`, and `TableView-*.css`; named in `vite.config.ts`). The
view is loaded when 3D is chosen or first shown, opponent and place when they
are needed. The service worker does not precache them; it keeps what has been
loaded until the next release.

The opponent is sculpted in web workers and the place photographed in the
browser, which takes a few seconds. `ui/LoadingTable.tsx` covers that, and
offers the way back to 2D after six.

If a file cannot be downloaded, there is no WebGL 2, the view breaks or the
graphics context is lost, the game goes on in 2D with a notice
(`ui/Table3DNotice.tsx`). The next match tries 3D again. But a file that failed
needs a reload of the page (`ui/load.ts` says why): until then there is no 3D
at all if it belongs to the view, and none with that opponent if it is theirs.

## What the games have to do

- **2D stays as it is.** Every turn timer is written
  `turnMs('move') ?? <the 2D value>`: `turnMs()` returns null while the 2D
  table is shown.
- **Nothing is played in the dark.** `table3d.waiting` is true while the scene
  is being built, also for a change of opponent: dealing and bots' turns do
  not begin. Work that was already under way when the view was switched (a
  model's answer, a card that is just being turned over) asks `whenLaid()` and
  waits for the promise, if there is one.
- **Online** the other player's move waits for the table the same way, and the
  one after it behind it. The server knows nothing of this: its turn timer
  runs on. The 3D table keeps to normal speed, whatever the setting, but the
  other player may sit at a quicker 2D table: a move that comes in during a
  deal or while a trick is still shown waits until that is over
  (`ui/useMoveInTurn.ts` in Briscola). The Scopa server does not send the last
  move of a round, only its result; `ui/useOnlineLastMove.ts` works the move out
  and plays it before the summary.
- The summaries lie over the scene. While 3D is shown, `body` has
  `data-table3d`; with that, `Table3D.module.css` makes room for the opponent
  beside (upright: above) whatever is marked `data-summary`.
- Card sounds are the games' own, from their timers, as in 2D.
- The engine outlives its view by 30 s, so that the next game or a return from
  2D is there at once. A view that comes up takes a running round as it is;
  only a deal is news to the opponent.

## Art direction

**An evening of cards in Italy, told with handmade figures.** Think of
stop-motion animation: tactile figurines with visible character, photographed
with a long lens in warm light. Not realistic people, not flat cartoons, not
plastic game assets.

- **Shape**: big readable silhouettes, large heads, small precise details
  (stitching, buttons, whiskers). Soft, sculpted forms that flow into each
  other; no visible primitive shapes stuck together.
- **Material**: matte clay, felt, fur suggested by sculpted tufts, brushed
  brass, glazed ceramic, worn wood. Eyes are the glossiest thing in the
  picture: deep, wet, with a clear highlight.
- **Light**: a warm key from above over the table, cool dusk behind, a rim
  light that separates the opponent from the background. The background is
  out of focus with soft bokeh; the cards are always crisp and evenly lit.
- **Colour**: warm wood, cream, terracotta, olive, bottle green, brass; one
  accent per opponent. The cards' printed colours must stay true.
- **Motion**: weight, anticipation, overshoot, settle. Nothing ever stands
  still, nothing jitters. Blinks, breathing, small glances. Reactions read in
  half a second from the player's chair: big shapes first, face second.

The picture is judged from the game camera (`stage/framing.ts`), at 1280x720
and on a phone held upright, not from a close-up.

### Opponents

| Persona | Bot | Who | Accent | Home venue |
|---|---|---|---|---|
| `scimmietta` | Scimmietta (random) | An organ-grinder's little monkey: red felt fez, gold-trimmed red waistcoat. Playful, distracted, delighted by everything, no idea what it is doing | warm red | piazza |
| `furbo` | Furbo (heuristic) | A sly fox: tweed flat cap (coppola), waistcoat, neckerchief. Smirks, raises one eyebrow, thinks he is smarter than he is | burnt orange | osteria |
| `esperto` | Esperto (expert) | An old snake: gold-rimmed round glasses, burgundy bow tie, dark borsalino. Unhurried, courteous, slightly menacing. Its cards stand in a wooden holder; it plays them with the tip of its tail | emerald | studio |
| `claude` | Claude | The kind one. Warm ivory shell, copper seams, a soft rounded face, amber eyes, an ember-coloured light in the chest that breathes while it thinks. Curious, thoughtful, happy for you | terracotta | terrazza |
| `gemini` | Gemini, the free one too | The dreamer. A pearl face whose forehead fades into a skull of midnight-blue glass, in which a small night sky turns and has its weather: dawn, storm, a falling star. One blue eye, one violet. Quick | blue-violet | terrazza |
| `gpt` | GPT | The perfectionist. Gloss white and black, square and broad, a row of black glass piano keys over the white skull that light up one by one while it thinks, mint light. Composed, polite, exact | mint | terrazza |
| `openrouter` | any model | The one put together from many: panels of different colours over an open gunmetal frame, a brass-coloured face with a petrol panel round one eye, a mane of thick light-guiding cables, six status lamps. Busy, chatty | brass / violet | terrazza |
| `apple` | on-device model | The small one. Smooth shells of satin pearl with light of all colours gliding under the surface, one lit spiral groove on the skull. Quiet, friendly, a little shy | pearl | terrazza |
| `maschera` | a person online | A masked guest at the carnival: white bauta mask, black tricorn, cape. The face never moves; everything is in the tilt of the head and the hands | gold | piazza |

The places: `piazza`, a small town's square on the evening of a feast;
`osteria`, a brick-vaulted wine bar; `studio`, a scholar's library at night;
`terrazza`, a terrace above the sea just after sunset. The place follows from the opponent (`HOME_VENUE` in `contract.ts`); there is
no setting for it.

The language models are played by **androids**, as films and book covers have
taught everyone to imagine them, at home in the same handmade world:

- The build of a slim grown-up person (`characters/android/plan.ts`), not of a
  toy (`apple` is a tenth smaller): neck, shoulders, slender arms, long fingers.
- A sculpted human face as a smooth faceplate: brow, nose, cheekbones, lips,
  chin, real eyelids. Friendly and calm; stylised far enough that nobody
  mistakes it for skin.
- Light shells over a dark mechanism. Fine even seams divide the shells; the
  mechanism shows where a body has to bend (neck, behind the jaw, shoulders,
  elbows, wrists, knuckles, waist).
- The skull is part of the machine, not headgear: shells in the colour of the
  face (or dark glass, or an open frame) divided by swept seams, with dark
  mechanism between them at the sides and the back. A crown in one contrasting
  matte colour with an edge across the forehead reads as a bathing cap, one
  dark field or raised waves up there as hair. Judge the skull with the head
  bowed over the cards: that is how it is seen whenever a card is played.
- Light as the sign of life: luminous irises, a ring at the temple, a core in
  the chest, thin lines. One colour each, used sparingly. The eyes come first.
- No clothes, hats, logos or letters, and no likeness of a known robot,
  a film character or a real person. Their shells are what they wear.
- They move with precision and calm: quick starts, exact stops, small
  asymmetries. The feelings are real.

### What they feel

The director (`director/`) turns what happens into acts. `Reaction`s answer
the event itself (`events.ts`); `Feeling`s answer what it means after the moves
before it (mostly `plot.ts`): the card just laid down is taken (`robbed`,
`robbedAgain`, `robbedDespair`, `resigned`), it takes the player's (`snatched`),
something lies there for the player to take (`nervous`, then `relieved` or
`gloat`), a very good move (`respect`), a trick lost by one rank (`byAHair`).

- **Nothing hidden may show.** `plot.ts` gets an `OpenTable`: the table without
  the hands. No act, mood or look may depend on the opponent's cards.
- One move, one act: the weightiest (`WEIGHT` in `Director.ts`), a lesser one
  never cuts off a greater one, nothing queues up. What happens all the time is
  left out now and then (`Restraint.ts`).
- A greedy player takes the card just laid down two or three times in a round.
  `Grievance.ts` decides how much of a scene that is worth: the big collapse
  comes once in a match at most, from the third time on, and only for a loss
  that hurts (in Scopa coins, a seven, a big capture, or any card when it is
  behind); afterwards a shrug has to do.
- The lasting mood comes from the score and from the last moves (`Fortune.ts`);
  `sensitivity` and `temper` in `personas.ts` say how much of it shows, and how
  it feels to be beaten.
- Performances (in `characters/`): `rig/clips.ts` (reactions) and
  `rig/feelings.ts` have one or more for every act; `android/clips.ts` replaces
  the reactions for the androids, and a figure's own `clips` replace either.
  Several for one act take turns (`rig/Repertoire.ts`). The shared feelings keep
  the hands off head and chest, because all androids use them. Esperto has no
  hands, and a complete set of his own.
- Remarks: `lines.ts`, in English and Italian, each short enough for a small
  bubble (about 28 characters). `voice.ts` murmurs along without words, made
  with Web Audio from the persona's `voice`, unless the sound is off. The masked
  guest has neither lines nor a voice: a real person sits there.
- Watch them at `lab3d.html?lab=feel&scene=robbed&n=3&who=furbo` (the scenes
  are listed at the top of `lab/feel.lab.ts`), single ones with
  `lab=character&persona=claude&reaction=snatched&take=1`.

### How the player plays a card

Taps, double taps and drops end in the handlers of the 2D table; the gestures
are in `cards/input.ts`.

- **Mouse**: a dragged card is played when its centre is over the table.
- **Finger or pen**: it is played when the finger has gone up by 8 % of the
  window's height (at least 40 pixels), wherever it took the card, or with a
  quick flick upwards. Coming down again takes that back.
- While the card would be played it lies flat over the table and the cloth
  glows; otherwise it is held up like the others.
- A card on its way into the hand can be taken once it has come half the way
  and shows its face.

### How the opponent plays a card

`director/manner.ts` chooses one of five manners for every card of the
opponent: `lay` (most of the time), `slide`, `toss`, `snap` and `show`, by what
the card does, the mood and the character; it sees only what both players see.
`rig/playPath.ts` is the card's way in each manner, `rig/CardPlay.ts` puts the
hand (or Esperto's tail) on it, `rig/stoop.ts` leans the body over so that the
arm reaches. A card leaves a hand sideways, in its own plane: straight up, the
arm would come before the face (`rig/playing.test.ts` measures that on whole
figures). `slide` needs a free way over the cloth (`cards/slideWay.ts`) and
otherwise becomes `lay`. `slide` and `show` take longer, so the games must ask for
`turnMs('move')` when that step begins, not before. In the lab:
`lab3d.html?lab=cards&scene=cpu&who=furbo&manner=toss&seed=0.4`.

### How cards are taken

`cards/gather.ts` lays out one movement for the cards and for the hand on them.
The hand turns the packet well past its edge before it lets go; at a scopa it
tips the others onto the pile, keeps the card that was played, holds it out
over the table and lays it across the pile. At instant speed and in a hidden
tab `CardTable.update` performs nothing: the cards are simply where they belong.

### Making another opponent

1. `contract.ts`: its name in `PersonaId` and `PERSONA_IDS`, its place in
   `HOME_VENUE`. The compiler then asks for the next three.
2. `characters/<id>/<id>.ts` exports `create`; one line in
   `characters/index.ts` loads it.
3. `director/personas.ts`: accent, patience, temper, voice.
4. `director/manner.ts`: how it likes to play its cards.
5. `director/lines.ts`: its remarks in English and Italian. Without them it
   says nothing.
6. `adapters/persona.ts`: which bot it plays for.
7. Its performances into `characters/feelings.test.ts`, or
   `characters/android/clips.test.ts` for an android.

**An animal** or anybody else with a head and two arms is sculpted with
`characters/sculpt/` and moved by `characters/rig/`; the head of
`rig/Humanoid.ts` has the steps, `furbo/` is the example.

**An android** is a set of values for `characters/android/`; the heads of
`android.ts` and `AndroidHead.ts` have the steps, `claude/` is the example. The
kit's parts that are not plain from their names:

- `plan.ts` proportions; `bodyLook.ts` what may differ from body to body.
- `shoulder.ts`: the arm ends in a ball that turns in a ring on the chest. The
  ends of the chest go along with the collar bones, so that it never leaves it.
- `pelvis.ts`: when the figure gets up to reach a far card, the shell of the
  pelvis stops at the table's edge and sinks behind it.
- `flank.ts`: a dark panel under the arm. Without it, two pale round shells lie
  side by side when the figure bends far over the table.
- `faceForm.ts`: the form of the face, with the numbers that make another
  person (`FaceShape`); `faceMorphs.ts` its expressions, `headShell.ts` the
  lines drawn on it.
- `light.ts`: seams, and the light inside the shells; `works.ts`: the light in
  the chest.

### Making another place

1. `contract.ts`: its name in `VenueId`, its cloth in `VENUE_CLOTH`.
2. `venues/<id>.ts` exports by default a factory that gives a recipe to
   `buildVenue` (`venues/kit/VenueScene.ts`): the light, the things on the table,
   the floor on the player's side, and a set. One line in `venues/index.ts` loads it.
3. `venues/<id>Set.ts` builds the set: a scene in metres, photographed once into
   blurred layers and thrown away. `osteria.ts` and `osteriaSet.ts` are the
   example.
4. `contract.ts`, `HOME_VENUE`: who is at home there.

Look at it with `lab3d.html?lab=venue&venue=<id>`, and with an opponent in
`lab=character&persona=furbo&venue=<id>`.

## Working on it

`npm run dev`, then `/lab3d.html` lists the workbench scenes
(`src/table3d/lab/*.lab.ts`, dev only, not in any build); the head of each file
lists its options. For all of them: `t=2.5` freezes the scene at 2.5 seconds for
repeatable screenshots, `quality=low|medium|high|auto` (default `high`),
`nopanel` hides the buttons.
