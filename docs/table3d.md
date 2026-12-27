# The 3D table

An alternative view of both games: you sit at a table in Italy, the opponent
sits across from you with their cards in hand, looks at you, thinks, plays,
gloats and sulks. It is a *view*: rules, bots, statistics and multiplayer are
the games' own, exactly as with the 2D table. Only the steps of a turn take
their own time.

Status: online only as a test version, playscopa.net/3d
([deployment.md](deployment.md#the-3d-test-version-at-3d)). Nothing keeps it out
of the other builds. One for the iOS app contains the 3D table and its switch
too, with the voices of all opponents (about 7 MB), and it has not been tried in
the app's web view.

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
                  ├─ speech/            the opponent's voice: recordings, lips, the echo of the place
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
  three.js. Code that both sides use at run time (`timing.ts`, `ui/load.ts`, the
  tables in `contract.ts`) must be used by both games, or the build of one of
  them fails; `ui/sides.test.ts` finds it sooner.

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

`view3dQuality` is a fixed tier or `auto` (`stage/quality.ts`). What the player
notices first is whether the cards are sharp, so a small window, on a phone,
gets more pixels for one of the page's than a large one, and the canvas always
has the screen's own pixels: if the scene is drawn with fewer, the last pass
enlarges it and keeps the edges crisp (`stage/enlarge.ts`). On an upright
phone of 412 x 727 with 2.6 screen pixels to one of the page's, the tiers draw
1.75, 2.25 and all of them.

`auto` starts with a guess from the device and watches the frame rate
(`FrameRateGovernor`). It gives up what is hardly seen first: below 45 pictures
a second the glow, half of the multisampling and the finer shadows; below 33
pixels, down to about 1.8 on that phone; below 27, and only if fewer pixels
have already made it a quarter faster, down to about 1.5, and never further. A
step that does not make the picture an eighth faster is taken back and not
tried again: a phone that shows 30 pictures a second to save power gets them
sharp. The first three seconds of a scene and single hitches do not count. After
half a minute of smooth play (57 and more) the last saving is given up again to
see if it is still needed, twice at most: perhaps only the start was slow. A
change in the middle of a game applies to resolution, glow and shadows at once;
opponent and place keep the geometry they were built with until they are made
again.

`?stats=1` in the address (`/scopa?table=3d&stats=1`) shows a small line in the
corner of the table, for testers (`stage/Readout.ts`): pictures a second, the
tier and what `auto` does without (`-glow`, `-px`, `-px2`), pixels drawn / of
the screen for one of the page's, milliseconds of the page's own thread for a
picture, and the graphics chip. It counts for as long as the page is open, also
when the choice of a game has taken it out of the address (`asksForStats` in
`ui/load.ts`), but a reload needs it again.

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

**The voices** are the setting `opponentVoice`: `speech` (the default),
`murmur`, a voice without words, or `off`. It is about the 3D table's opponents
only; `soundEnabled` off silences them too. Voices are only fetched for
`speech`, with the sound on. A change applies at once, also in the middle of a
line. See [How they speak](#how-they-speak).

### Loading, and when it fails

three.js, the view, every opponent and every place are lazy chunks of their
own (`table3d-*.js`, and `TableView-*.css`; named in `vite.config.ts`). The
view is loaded when 3D is chosen or first shown, opponent and place when they
are needed; if 3D is the chosen view, all of it already on the start screen
(below). The service worker does not precache them; it keeps what has been
loaded until the next release.

The opponent's voice is fetched meanwhile. A finished scene waits two seconds
for it at most (`VOICE_MS` in `TableEngine.ts`); until it is there, the opponent
murmurs. The 3D table never fails for want of a voice.

The opponent is sculpted in web workers and the place photographed in the
browser, which takes a few seconds. `ui/LoadingTable.tsx` covers that, and
offers the way back to 2D after six.

If a file cannot be downloaded, there is no WebGL 2, the view breaks or the
graphics context is lost, the game goes on in 2D with a notice
(`ui/Table3DNotice.tsx`). The next match tries 3D again. But a file that failed
needs a reload of the page (`ui/load.ts` says why): until then there is no 3D
at all if it belongs to the view, and none with that opponent if it is theirs.

### Without holding up the page

All of this happens while the player may be using the start screen, so nothing
may keep the page busy for long (aim: under 100 ms at a time).

- **In the dark nothing is drawn.** While the picture is black (`fade` 0) `Stage`
  goes on with time and callbacks only. `warmUp()` draws the first picture, once
  everything is there.
- **What shows only later is drawn along in that first picture** (`unveiled()` in
  `stage/programs.ts`): coins, dust, broom, confetti, whatever is hidden or
  outside the view. A linked program is only half of it. Buffers, textures with
  their mipmaps, and what the driver makes of a program for this very target come
  with the first drawing, and used to come all together in the frame in which the
  coins jump up. When `auto` or the settings change the samples of the target in
  the middle of a game, it is done once more, a few things with every picture, in
  a single pixel under it (`Stage.tryOut`): all at once would be a hitch on the
  very device that is slow already. So a new effect has to be in the scene when
  the table is warmed, hidden, and not be added at its moment. Hidden lights stay
  hidden: their number is part of every program. Shadows of hidden things cannot
  stay behind: the lamp's shadow map is drawn anew with every picture, and what
  is drawn only once (backdrop, environment) has scenes of its own.
- **Shader programs are started ahead and side by side** (`stage/programs.ts`):
  the browser links them on threads of its own, and whoever draws too early
  waits, and the page with them. `prepare()` starts what an object needs,
  `rehearse()` goes through a drawing without drawing. A program depends on the
  number of lights, the fog and where the picture goes, so the engine waits for
  the lights of the place (`lit` in `VenueOptions`) before it starts any. A light
  that is added later, or a visible one that is switched off, makes every program
  again. The passes over the finished picture are made for every step `auto` may
  take (`Picture.rehearse`), so that none of them holds up a game.
- `shaderTexture()` gives its texture at once and fills it when its program is
  ready: wait for `texturesDrawn(renderer)` before you show it or photograph
  with it.
- Long loops give way through `Pace` (`venues/kit/pace.ts`). A new set should call
  `pace.turn()` between its larger things. That is also where building ends when
  the engine has been put away meanwhile.
- Shader errors are looked up in development only: asking for them waits.
- The room of the voice (its echo is computed) is made with the scene
  (`Speaker.furnish`), not with the first line. The audio context it needs is
  there by then: `useSound` makes it to decode the sounds. It is not resumed here.

### While something is going on

The page must not add its own work to the frames of a capture, a sette bello or
a scopa. What lies over the canvas is painted once and then only moved and
faded, by the style sheet, so that the compositor does it alone
(`ui/Celebration.module.css`: the spring is a `linear()` curve, the stroke is
uncovered by two transforms instead of drawn). No framer-motion there: it sets
`x`, `y`, `scale` and `pathLength` from a script in every frame. A banner is
taken away at the end of its animation, or by the clock where that is not told
(hidden tab, animations switched off). And whoever follows `onLabels` gets the
size of the canvas with it: asking the page for a size in that callback makes it
lay itself out again, in every frame in which the camera moves. (The speech
bubble still asks for its own size, while there is one.)

A picture letter that is in no other text is dear as well: the browser looks
through its fonts for it, and the broom in the pile's label took longer than all
else in the frame of the first scopa. So `PlaceLabels` has one laid out from the
start, out of sight.

### Made on the start screen

While 3D is chosen and no match is on, the table is made for whoever would sit
there: the opponent selected, in watch mode the second one, for an online game
and in its lobby the masked guest. `ui/usePreparedTable.ts` begins in the first
idle moment; a choice made on the start screen rests for half a second before.
It leaves a hidden tab alone until the visitor comes back to it, and does nothing
while offline (that would use up the only attempt) or with data saving on. **In
2D nothing of the 3D table is loaded or made.**

- The engine builds without a view (`prepareTable` in `TableEngine.ts`): no
  frame loop, no game, no sound; only the voice pack is fetched. Its picture has
  the shape of the window, but a quarter of its size.
- The options come from `ui/engineOptions.ts` for the start screen and the view
  alike. If they differed the scene would be made twice.
- An opponent nobody waits for any more is skipped, and if it is just being
  sculpted the workers stop. Choosing 2D stops everything that is not finished,
  also in the middle of a match, when the player gives up on the loading picture.
  A table that is ready goes after five seconds, in the middle of a match after
  thirty: the player may come back to it.
- Another cloth or deck chosen while nobody looks is waited for like an opponent:
  the match begins with it, not with the one before.
- A table nobody comes to is let go after three minutes. It is made again only
  for a reason: another opponent, another setting, the return to the tab.
- The scripts and the style sheet are fetched before they are imported
  (`fetchAhead` in `ui/load.ts`). Safari asks for a script that failed to arrive
  only once per page when it is imported, but as often as you like with
  `fetch()`. Only the build knows the names of the files, so it writes them into
  the page (`scripts/build/table3dFiles.ts`): by the name of the script, which
  has to be the `PersonaId` or `VenueId`; otherwise it is simply imported. The
  browser's cache makes one download of the two, except in a private window of
  Safari, which has none on disk; and a view that comes up meanwhile waits for
  what is on its way.
- A failure shows nowhere. The view makes its own attempt when the match begins.
- If the scene is ready when the view comes up, there is no loading picture, not
  even for a moment, and the table fades in at once: the view asks `isUp` before
  its first picture, which is why `ui/useEngine.ts` works in a layout effect.
  If it is still being made, the progress goes on from where it is.
- A reload in the middle of a match brings the view up at once, as ever: there
  is no start screen on which anything could be made.

### Sculptures from earlier visits

What the workers have computed is kept in the browser (`sculpt/keep.ts` in
`characters/`, in IndexedDB through `src/platform/computedCache.ts`), so the same
figure is there at once on the next visit. In high quality an opponent takes
6 to 8 MB; the last four stay.

- Its name is a hash of the jobs (shapes, cell size, bones, morphs, where the
  parts sit) and of the code that computes them, for which the hash in the
  worker's file name stands. Nothing has to be raised by hand when a figure or
  the sculptor changes, and the old one is not found any more.
- **In development nothing is kept**: what you see in the dev server and in the
  workbench has always just been computed.
- It is written a few seconds after the table is up, in an idle moment. If the
  database is missing, full, broken or does not answer within half a second, the
  figure is sculpted as if there were none.
- This is a cache, not the player's data: that is in `src/platform/storage.ts`.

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
- The engine outlives its view by 30 s, so that a return from 2D is there at
  once, and longer if the player is back on the start screen (see
  [Made on the start screen](#made-on-the-start-screen)). A view that comes up takes a running round as it is;
  only a deal is news to the opponent.

## Camera and cards in every window

`stage/framing.ts` says where the camera sits for a window's shape, and
`cards/layout.ts` works out from that alone where every card lies. The first
rule is that the cards on the table can be read at a glance; there are two
arrangements.

**Tall** (higher than wide: phones held upright, tablets). The camera is close
and high above the table, with a wide lens: it sees the cards from above,
hardly squashed, and the opponent, who sits further away, still from the front
and with the place behind. Further away and steeper would give cards of the
same size, but only the top of a head before a floor. The cards on the table
lie in one row up to three, then in two rows (2 x 2, 2 x 3, 2 x 4), then in
three (3 x 4, 3 x 5). Cards keep their places while others come and go, so the
table goes back to one row only when it is empty; but where so many had to
become small, it goes back to two rows as soon as eight or fewer are left and
nobody is playing (`TableSlots.relax`): all stay in their columns as far as
there is room. The strip between the near row and the hand holds one
line, "Your turn" or the moves on offer (`TurnPanel.module.css`); the win odds
stand on the hand's cards there, not above them.

**Wide**. The deck and the piles lie beside the cards; up to five cards are a
little larger, because one row leaves room to spare. With two rows the far one
lies under the opponent's free hand, so the columns move a little to the left
and closer together (`besideHand`): the upper left corner of the card under
the hand stays in view beside the fingers.

**All cards on the table are one pack.** Face up, in the deck or in a pile,
they look about equally wide in every window (a stack is 6 % narrower than up
to six cards beside it), and the stacks do not change size during a game. On a
phone held upright that takes room, so:

- The deck and the piles lie in the corners of the table: behind and beside
  the far row, and beside the player's hand.
- The cards could be larger if they filled the table, but look laid out rather
  than crammed with some cloth round them: `AT_EASE`, and `WIDEST`.
- In Scopa the edge of a narrow window may cut a stack at the side, but no
  more than about a quarter of it (`MOST_CUT`; a little more of the top cards
  of a whole deck, which is high). A pile that lies partly out of the picture
  is what one sees of a real table from a chair, and says as much as a whole
  one; the cards face up between the stacks would else be smaller. The stacks
  lie only as far out as those need: on most tablets all of them stay whole,
  and on long phones the two near the player.
- Briscola leaves the middle of the table free, so nothing is cut there. The
  deck and its trump lie at the side, halfway between the piles.
- What a pile won in a scopa lies across it, face up, its head end out on the
  cloth: the player's to the right of the pile, the opponent's in front of
  it, where neither covers a card on the table. On a phone the player's ends
  before "Your turn".

| Cards on the table | 1 to 3 | 4 to 6 | 7, 8 | 9 to 12 | Stacks |
|---|---|---|---|---|---|
| Phone, 360 x 640 | 70 x 88 | 70 x 82 | 63 x 73 | 53 x 60 | 65 to 67 |
| Phone, 412 x 727 | 79 x 99 | 79 x 93 | 72 x 84 | 60 x 69 | 74 to 76 |
| Phone, 390 x 844 | 78 x 98 | 78 x 91 | 70 x 83 | 61 x 69 | 73 to 74 |
| Phone, 430 x 932 | 86 x 108 | 86 x 100 | 77 x 92 | 67 x 76 | 80 to 82 |
| Tablet, 768 x 1024 | 112 x 140 | 112 x 132 | 104 x 122 | 85 x 97 | 104 to 107 |
| Computer, 1280 x 720 (6: 84 x 76) | 97 x 89 | 97 x 89 | 81 x 69 | 81 x 69 | 88 to 91 |

(CSS pixels in Scopa: width and height of the smallest card, and the width of
the deck and the piles.) `cards/layout.test.ts` holds the sizes on the
second phone and sees to it that no window falls behind what it had before,
that no card on the table looks larger than those in the hand, that the stacks
look like the other cards, and how much of them the window may cut.

What follows from cards of different sizes:

- Every place has its own `scale`, and a card changes size on its way there.
  One that the opponent plays grows from the moment it is out of the fan
  (`CardPlay.cardScale`), held by its upper edge all the time; one that is
  won takes on the size of the pile as it is turned over (`cards/gather.ts`).
  Its glow grows with it, so a glowing card is raised by its scale as well
  (`CardTable`), and coins fall on stacks as large as they are (`getStacks`).
- The tall table is deeper than an arm is long (`ARM_ENDS`). The opponent lays
  new cards into the far row (`TableSlots.assign`); if only the near row has a
  free place, it throws the card there (`beyondReach`). One that takes a card
  from the near one of two rows it lays further up on it (`takingPose`). With
  three rows it would come to lie on the wrong card like that, so it is thrown
  onto the right one, and the hand comes for them after that.
- From close by, a small move of the camera goes a long way: `Framing.moves`
  is the share it takes of the moves the director asks for.

A change of the camera has to be looked at with every opponent (hats, ears), in
every place, and with nothing but a phone's width of table: what the venues put
beyond |x| = 5 is out of the picture there. The stacks lie further out than
the cards, so whatever stands on the table keeps to the places they leave
free; `venues/clearOfCards.test.ts` looks from the camera's place, in every
window, and finds what stands on or before a card, a stack or a scopa.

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
  hands, and a complete set of his own. The cards come first: they take the
  playing hand out of any performance, and a thing in it has to be let go
  (`atCards` in `rig/Humanoid.ts`; the hat of the masked guest goes back on).
- Remarks: `lines.ts`, in English and Italian, each short enough for a small
  bubble (about 28 characters). A remark never cuts off one of greater weight:
  it is left out then, bubble and all, and only the act is performed. One of the
  same or a greater weight takes over. The end of a round has the last word: what
  the last move calls for is performed without a line, for the closing one
  follows within a second or two. The masked guest has neither lines nor a
  voice: a real person sits there.
- Watch them at `lab3d.html?lab=feel&scene=robbed&n=3&who=furbo` (the scenes
  are listed at the top of `lab/feel.lab.ts`), single ones with
  `lab=character&persona=claude&reaction=snatched&take=1`.

### How they speak

Every line was recorded beforehand with a speech model on the developer's
computer: one invented voice for each opponent, in English and in Italian.
Players only load the recordings.

- **The voice packs** are `speech/packs/<persona>.<en|it>.voice`: a list of the
  lines and an MP3 for each, in one file (the format is at the top of
  `speech/pack.ts`). `packUrls.ts` finds them. The build puts them under
  `/assets/` with hashed names, so that a voice made again reaches everybody. A
  player loads the pack of the opponent at the table, in the language of the
  interface. The service worker does not precache them.
- **`speech/Speaker.ts`** says the lines, one at a time; the next one lets the
  one before it fade out. Without a recording it murmurs (`director/voice.ts`,
  made with Web Audio from the persona's `voice`): a line that is not in the
  pack, a pack that is missing, damaged or late, a browser that cannot decode
  MP3 (the app's web view on a Mac). A pack that could not be loaded is asked for
  again when an option changes or a view of the table comes up, not with every
  line.
- **The mouth** follows the recording. `speech/lips.ts` reads from the sound how
  far it is open and how round, and `rig/Talk.ts` leads jaw and lips with that,
  whatever a reaction does with them. It is ahead of the sound by as much as the
  springs of the jaw are behind (`MOUTH_LAG`) and counts in the delay the browser
  states for its loudspeaker. After the last word the reaction has the mouth
  back, but does not laugh on without a sound.
- **The place** is heard as well: `speech/room.ts` has a quiet echo for each.
- **Silence** is there within 0.2 s, the echo included, when the player goes back
  to 2D or to the start screen, changes the setting, turns the sound off or
  leaves the page in the background.
- The bubble stays until the line has been said, unless the summary covers the
  table first: then the voice finishes without it.

**When a line changes** in `director/lines.ts`, also by a comma, its recording no
longer fits, and `speech/packs.test.ts` names the voice packs to make again:
record the line and pack the voice as
[scripts/voices/README.md](../scripts/voices/README.md) describes. Until then
this line is murmured. The test also refuses packs that were only made to try
things out (`"made": "placeholder"`), more than 900 kB in one of them and more
than 9 MB in all. Listen to the result at `lab3d.html?lab=voices&who=furbo&lang=it`: every
line with its act, one by one or all in a row; with `close` the camera is near
enough to watch the lips.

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
arm reaches. Esperto's tail lies on the table and bends round its edge by its
own thickness (`overTable` in `esperto/Tail.ts`), and it is long enough to go
around cards in the row nearest to the player with its end still hidden
(`TAIL_AT`); `esperto/Tail.test.ts` measures both for the near row of every
grid. While it draws cards along it rises over the deck and the piles
(`CollectPlan.stacks`; the cards' way does not depend on it), and it always lies
around the player's side of them (`TURNS` in `TailSweep.ts`), or it would lie
across itself. From one hold to the next (hat, glasses, card) it catches up in
about 0.2 s (`Tail.pin`). A card leaves a hand sideways, in its own plane:
straight up, the arm would come before the face (`rig/playing.test.ts` measures
that on whole figures). `slide` needs a free way over the cloth (`cards/slideWay.ts`) and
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
3. `director/personas.ts`: accent, patience, temper, and `voice`, which is how
   it murmurs (`null`: it makes no sound at all, and does not speak either).
4. `director/manner.ts`: how it likes to play its cards.
5. `director/lines.ts`: its remarks in English and Italian. Without them it
   says nothing.
6. Its voice: a description in `scripts/voices/cast.py`, then record and pack it
   in both languages (`scripts/voices/README.md`). Until the packs are there it
   murmurs, and `speech/packs.test.ts` fails.
7. How far it opens its mouth: the kit's figures do that by themselves
   (`talkOver` in `rig/Humanoid.ts`). One with a rig of its own, like Esperto,
   calls `Talk.update` and `Talk.lead` in its `update`.
8. `adapters/persona.ts`: which bot it plays for.
9. Its performances into `characters/feelings.test.ts`, or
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

1. `contract.ts`: its name in `VenueId`, its cloth in `VENUE_CLOTH`; its echo in
   `speech/room.ts`.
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
