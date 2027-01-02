# The 3D table

An alternative view of both games: you sit at a table in Italy, the opponent
sits across from you with their cards in hand, looks at you, thinks, plays,
gloats and sulks. It is a *view*: rules, bots, statistics and multiplayer are
the games' own, exactly as with the 2D table. Only the steps of a turn take
their own time.

Status: on both websites since 2026-12-30, as a choice; the classic table is the
default. The test version at playscopa.net/3d leads there now
([deployment.md](deployment.md#when-the-live-sites-get-the-3d-table)).

The iOS and Android apps have it since 2027-01-01 in the repository, not yet in the
stores (iOS up to 1.0.4 is without it). Their scripts, voices and music are inside the
app, so the table is made without a network too. `VITE_TABLE_3D=false` in `.env.ios` or
`.env.android` builds an app without it: no switch, `?table=3d` and a stored `3d` mean
2D, and `withoutTable3d` in `vite.config.ts` keeps all that (about 12 MB) out of the bundle.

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
                  ├─ sound/             what is heard of cards, coins and the broom
                  ├─ music/             who plays in the background: pages, instruments, when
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
the table, where it switches in the middle of a game (against the computer not on
phones narrower than 360px or showing the desktop site, where the classic table has no
room for the button). `?table=3d` and
`?table=2d` choose it by link; the parameter leaves the address bar at once.
The system's reduced-motion setting stills the camera and leaves out coins,
confetti and the broom; broom and coins are still heard.

On the start screens the choice has a row of its own above the start button, which is
as wide as the card, in every window and all three modes. (Beside the button it saved
a row on phones, but looked awkward.) So that the button stays on the screen, short windows
leave out the line under the game modes (up to 760px high) and the subtitle (700px);
builds without the 3D table have no such row and keep both.

**Returning players are told of it once**, by a small window on the start screens
(`ui/Table3DAnnouncement.tsx`): "Try 3D" chooses the 3D table, "Not now" (or Escape, or a
click outside) leaves the classic one, and neither starts a match. Who sees it is decided in
`ui/announced.ts`: whoever had played a match here before this visit and has never had
the 3D table on, by whatever way (`table3d-known` in the storage; on phones also what the
table found out about the chip). Not in the same visit as the notice about the other game (a
no holds for the visit, also when the page is loaded again), not offline or with data saving on
(the apps have the files at hand and tell of it all the same), not without WebGL 2. It lives on the start screens, so never over an invitation or a saved
match, and it is not shown to somebody with a seat in an online match. While it is open the
page is not loaded again for a new version (`hooks/useUpdateReload.ts`). The picture is the table itself with Furbo, without the
texts, cut to 16:10 and 880 pixels wide (`ui/announcement/`); it is fetched only by those who
are told, and the builds without the table leave it out (`withoutTable3d` in `vite.config.ts`).

**The opponent** is chosen by portraits, in either view of the table
(`ui/OpponentSeat.tsx`, in both start screens): the three CPU opponents are radio
buttons, a language model has its dropdowns and beside them its figure. At the 2D
table itself the opponents keep their emojis (`AIPlayerLabel.tsx`): at that size a
portrait was no clearer. The portraits (`ui/portraits/`, 304 x 216 pixels, less than 100 kB
together) are taken from the figures of the game by one command,
`npx tsx scripts/portraits/make.ts`: run it again when a figure has changed. The
light, and how each of them looks and is framed, are in `lab/portrait.lab.ts`.
Their files are called `table3d-*`. The three CPU ones (36 kB) are in the service
worker's precache, so that they are there without a network; those of the language
models are not, and are kept once loaded (`scripts/build/precache.ts`). The
place of a portrait is there before it is, and if it cannot be loaded the opponent's
emoji stands in.

The faces are what a visitor looks at first, so they do not wait for the rest:

- **Something of each is in the games' scripts** and appears with the start
  screen: `ui/portraits/previews.ts`, 38 x 27 pixels each, 3.5 kB together, shown
  softly until the portrait fades in over it (without fading if it comes in the first
  moment, or is there already). The same command writes them, from the
  finished portraits, and a test fails if a portrait has changed and its preview has
  not. Everybody loads them, so they have to stay that small.
- **The page itself asks for the three CPU portraits**, before the app's scripts
  (`scripts/build/portraitsAhead.ts`, a script in the head of the built page), but
  only where the 3D table is going to be on: `/3d`, `?table=3d`, a player who
  has chosen it before. It has to decide that as `useSettings.ts` does; its test
  compares the two. The app would ask a second later, together with sounds and the
  table's own files.
- With the classic table on, the start screen asks for them when it is drawn: nothing
  of the 3D table competes with them, and the app's own scripts do not wait.
- The big files of the table wait for portraits that are on their way
  (`portraitsFirst` in `ui/load.ts`), for 0.6 s at most, and not at all if there are
  none. The language models' portraits are fetched after the table, or as soon as one
  of them is chosen.

`view3dQuality` is a fixed tier or `auto` (`stage/quality.ts`). What the player
notices first is whether the cards are sharp, so a small window, on a phone,
gets more pixels for one of the page's than a large one, and the canvas always
has the screen's own pixels: if the scene is drawn with fewer, the last pass
enlarges it and keeps the edges crisp (`stage/enlarge.ts`). On an upright
phone of 412 x 727 with 2.6 screen pixels to one of the page's, the tiers draw
1.75, 2 and all of them.

**What `auto` begins with.** What the browser tells (cores, memory, touch) does not
say how quick the graphics chip is: of two phones with eight cores one takes five times
as long for a picture as the other. The governor can take back pixels, glow and rate, but
not the geometry and the light a table was made with. So on phones and tablets that may
or may not be able to do `medium`, the chip itself is asked (`stage/aptitude.ts`):

- The first table is made for `low`, on Apple's devices for `medium`. As soon as place,
  table and cards are there, still in the dark and before the opponent is done, they are
  drawn with medium's pixels, samples and glow for a quarter of a second
  (`Stage.examine`, a fence after every few pictures, and always more work waiting, for
  a chip that has a rest in between runs at a low speed). Without the opponent and with
  the light of the level it was made for that is less work than a whole picture at
  `medium`; how much less was measured on an M4 only (`WHOLE`).
- Up to 12 ms for such a picture the device gets `medium`, otherwise `low`, whatever that
  first table was made for. If it was the wrong one the table is made anew before anybody
  has seen it, for its light, its backdrop and its cards are those of a level as much as
  the opponent, and that one is stopped halfway. Up to there
  a made-up phone draws as many pictures a second at `medium` as at `low`, and still does,
  no less sharp than `low`, once heat has made its chip 1.3 times slower (`MAY_TAKE`). A
  phone with 60 or 90 pictures a second could take 15 or 16 ms, but how quick the screen
  is nobody knows yet when the chip is asked.
- A phone that stays at `low` waits about as long as before. A quick one that is not
  Apple's makes place, table and cards twice at the first visit. That takes about a third
  longer: 0.4 s on an M4, 0.6 to 1 s if the page is four times as slow. It is felt only if
  Start is pressed at once.
- Computers begin with `high` or `medium` and are not asked, for `low` would be seen on
  a large screen. A laptop that is a tablet as well is asked as a tablet only, and what
  it says then does not count for the laptop.

What was learnt is kept under a key of its own, `table3d-aptitude-2`: it is no setting, and
nobody sends it anywhere. It counts for the same chip and for 30 days. If the chip was too
slow it is asked again with the next visit, but only while nobody waits for the table: a
new iPhone that has taken over the data of an old one, too, for Safari calls the chips of
both the same. If it says nothing (no graphics chip, a hidden page, a lost context), the
table stays as it is, nothing is kept, and the governor does the rest. A level chosen by
hand is neither asked about nor changed.

A match changes nothing of that. To make the next table for one level less if the governor
was at its limit at the end of a match was tried and left out: ten slow seconds were
enough for that, whatever the reason, for the governor gives nothing back for five
minutes; and a laptop that showed all of its 60 pictures at `high` ended at `low`. A
made-up phone that needed no more than was allowed then never came to that limit, however
hot it got.

**How many pictures are drawn** follows what the device can do, whatever the
setting. Two files of `stage/` decide it:

- `Pacer.ts` draws every one of the screen's pictures, every second, every third
  and so on, because only an even share of the screen's rate looks even, and not
  many more than 60 a second: 60, 30, 20 on a screen with 60; 45, 30, 22.5 with 90;
  60, 40, 30, 24, 20 with 120. A screen with 75 keeps its 75, for half of them would
  be too few. How quick the screen is it sees after pictures that it has left
  out: only those come when the screen wants them, and not when the chip is done.
  A phone that shows 30 to save power is known by that, and is not a slow one.
  Many phones change the rate in mid-game: 60 while nobody touches them, 90 or 120
  under a finger. A quicker screen shows at once, because no chip makes pictures
  come sooner. A slower one looks like a tired chip, so if fifteen pictures in a
  row come equally late, some are left out again to see which of the two it is.
- `Governor.ts` chooses the rate and what is done without. A phone that draws as
  fast as it can draws unevenly, stutters at every scopa, never rests, gets hot
  and is slowed down by its system. So the chip has to be able to do a fifth more
  than is asked of it. What it can do shows only when it is asked for all of it:
  for two seconds after the first three of a match, after every step, and now and
  then when something might be given back. In between only pictures that come late
  count: more than one in eight for three seconds, twice in a row. What it has
  counted is worth nothing once the screen has another rate, and it starts anew. Nor
  does the gap count with which that was found out: pictures were left out for it, and
  a phone that goes from 90 to 60 when the finger leaves would be called slow for that.

What it gives up, one after the other, until that is enough:

1. With `auto` what is hardly seen (`extras`): the glow, and at `high` also half of the
   multisampling, the finer shadows and some of the layers of
   [Furbo's hair](#making-another-opponent). `low` has nothing of that kind.
2. Pixels: down to 1.75 on that phone, as sharp as `low` is there, then to about 1.5, where
   the cards are still easy to read; never further. The last ones only if there would be
   less than 40 pictures a second otherwise, and neither if it cannot be enough. One after
   the other, and each time the chip is asked anew: one that is slow in its first seconds
   only had 1.5 for the whole match when both could go at once.
3. The rate: the next even one. If the chip has room enough then, the pixels come
   back.
4. At 30 a second everything else goes before the rate does, with `auto` also all
   of the hair (`hairLevel`); and 27 not quite even ones look better than 20 even ones.

From the first step on there is half of the gold dust; if only the celebrations are
too much for the device, that is the only step. A step that does not make the
picture a tenth faster is taken back and not tried again: something else is slow
then. Where no more than a little can be expected, half of that is enough for it to stay:
at `medium` the glow is about a tenth of the work (`extras` in `QUALITY`), and from 2
pixels to 1.75 on a phone is a small step as well. The next step is tried all the same,
for a chip that gets a little slower meanwhile makes a small one look worthless. Without
these two rules such a phone drew 30 pictures a second in full instead of 45 with fewer pixels.

**On a phone Settings do not offer `high`** (`VIEW_3D_QUALITIES` in `useSettings.ts`), and
a stored one becomes `auto`: it asks for about 400 MB of graphics memory there, against
about 100 for `medium`, and a page that takes too much is ended by the phone. Tablets still
have it (counted for a 13-inch iPad: about 550 MB; not tried on one).

**A level chosen by hand** (low, medium, high) keeps what it shows: glow, shadows,
hair, geometry. Pixels, rate and dust follow the device all the same. It had been
otherwise: a phone set to low by hand drew 49 pictures a second at best and 32 at
worst, and nothing ever stepped in.

**What was saved stays saved** on a phone that has become warm: given back, it
would make it hot again. But perhaps only the start was slow, or the page had
something else to do while the cards were dealt. So after half a minute the device is
asked once whether it can do without saving:

- It draws all it can for two seconds. If that is a quarter more than it can have
  done when it was too slow, only the start was slow, on a screen with 90, 120 or 144
  as well. It gets everything back, or else what it would have if it had been so quick
  from the beginning: first the rate, then what it did without. What the steps of
  the start seemed to be worth does not count: whoever gets quicker while a step is
  judged takes that for the merit of the step.
- A screen that shows no more than is drawn anyway does not tell: 60 is all there is
  to be seen of a chip that could do 200. There every picture is drawn so many times
  over that it is as much work as one in full and a little more, up to about two and
  a half times (`Governor.strain`), for a second and a third at most. As soon as it
  is clear that the chip cannot do it, that is over: on a slow phone after about half
  a second to a second. Nothing of its look changes, but it shows fewer pictures
  meanwhile, 20 to 40 a second.

So that nobody sees that, it begins only when all cards have lain still for a good
second while the player thinks (`stage/moment.ts`; in watch mode, while the near seat
does): not while cards are dealt, played, taken or drawn, not with a card in the
player's fingers or one picked, and not while something flies about. If anything of
that begins meanwhile it is broken off, and goes on at the next such moment with what
it has heard so far, twelve times at most. If no such moment comes for half a minute, a
third of a second without a move is enough: two bots that are watched never take longer
than a second. The rate need not wait for it: if that is all a device does without, or
if its screen shows what it can do, everything is back after about 35 seconds.

Later it is asked after five minutes without trouble, then after ten, and so on, and
four times as late if that has only made it slow again; after a minute without the table
it has cooled down and is asked soon. If the screen does not tell then either, the
question is hidden again: whoever has always been slow, and slower still at the start,
would get everything back for three seconds and lose it again. A new target is made only
for pixels, glow and hair, never for another rate. `Governor.test.ts` plays matches of
twenty minutes on a made-up phone that gets hot (`fakePhone.ts`): no more than three
changes of the rate and two of the look after the first half minute.

Single hitches do not count, nor do returns from the background.

**A level chosen in the middle of a match** applies to resolution, glow, shadows and
hair at once. The geometry of opponent, place and table and the kind of light stay
those of the level they were made for (`madeFor` in `TableEngine.ts`) until the
next match or the next opponent: then all of it is made anew. A match that began
at `low` or `medium` keeps the small shadow map until then, for the short filter that
belongs to its light would show steps in a larger one.

- A match against the computer begins on the start screen, which makes the new table
  ready while the player is there. An online rematch, or a match begun anew, has no
  start screen in between: there `Table3D.tsx` lets the view come up anew if the level
  is another one than when the last match began. So the loading picture is up for some
  seconds, as before a first match, and the game waits. The other player waits as well,
  and the server's clock for a turn goes on. With the same level the table stays up.
- Whoever goes to the classic table and back in the middle of the match gets the new
  level in full as well: the table is loaded anew, with the loading picture, and the
  game waits meanwhile. Without a change of level the finished table comes back at once.

Everything moves at its true speed at every rate. Nothing moves on by more than
0.05 s at once, or springs would overshoot: with fewer than 20 pictures a second it
moves on twice for a picture, and only below ten it gets slower. So whatever is done
in `tick(dt)` has to go by `dt`, never by the picture.

To draw still fewer pictures while only the opponent breathes was tried and left
out: with limits that nobody can see it saves 5 to 11 % of the pictures on a screen
with 90, and the rate changes twenty to fifty times a minute.

`?stats=1` in the address (`/scopa?table=3d&stats=1`) shows a small line in the
corner of the table, for testers (`stage/Readout.ts`): pictures a second drawn /
asked for, and those of the screen (`44/45 fps of 90`); the tier and what is done
without (`-glow` for the whole of the first step, `-px`, `-px2`, `-hair`, `-dust`); pixels drawn / of the screen for
one of the page's, milliseconds of the page's own thread for a picture, and the
graphics chip, and what a picture at `medium` takes it if it was asked: `(medium 41 ms)`,
or `(medium ok)`, for a quick one is not heard out. If it draws as many as the screen
has, it is just finding out what the device can do. The line stays for as long as the
page is open, also when the choice of a game has taken it out of the address
(`asksForStats` in `ui/load.ts`), but a reload needs it again.

`?stats=2` shows the same line and above it a button, `measure`
(`stage/Measuring.ts`, a file of its own that nobody else loads). A tap on it
stops the game's pictures for about 25 seconds and draws the scene as it
stands, over and over: whole, and without the shadows, the opponent, his hair,
the place, the table, the cards, with half the pixels, without multisampling, and
with the broom and its sparks. Out of it comes a table for a screenshot. Each
row is measured next to the whole picture, in turns, because a phone gets slower
as it gets warm. Many pictures are drawn at once and then one pixel is read back:
that is there when all of them are done, however few the screen may show. The
second column, `chip`, is the chip's own clock where the browser lets us read it;
on an M4 it contradicts itself (a picture without shadows takes *longer*), so
believe the first. The chip runs at full speed in the test, in a game with rests
in between it is slower. Afterwards everything is as it was, also when the
player leaves in the middle. The numbers lie over the player's cards until the
wide `close` above them is tapped; then the button is back for another run.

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
line. A line that is heard has no speech bubble; `speechBubbles` brings it back, for
players who cannot hear what the page believes they hear: the phone on silent, no
loudspeaker, hard of hearing. It is on by default on iPhones and iPads, whose mute
switch silences the voices without the page knowing (`src/platform/device.ts`), and off
elsewhere. Settings offer it only
with `speech` and the sound on, for in all other cases the bubbles are there
anyway. See [How they speak](#how-they-speak).

**The music** is the setting `tableMusic`, on by default; `soundEnabled` off silences
it too. A change applies at once. See [Music](#music).

### What the levels are

`QUALITY` in `stage/quality.ts` says it in one place. `high` is the picture as it was
meant. `medium` is meant to look like it on a phone: it does without what hardly
anybody sees. `low` is for a phone whose chip is busy with every picture, and there one
sees it on a second look.

| | `low` | `medium` | `high` |
|---|---|---|---|
| pixels for one of the page's, in a large window | 1.25 | 1.75 | 2 |
| on a phone, at most | 1.75 | 2 | 3 |
| samples of a pixel | 2 | 2 | 4 |
| bytes for the light of a pixel | 4 | 4 | 8 |
| glow | none | yes | yes |
| shadow map | 1024 | 1024 | 4096 |
| light (`Light`) | least | less | full |
| triangles left out of figures, cards, Esperto's tubes | more | some | none |
| weave and fibre on what is sculpted | no | yes | yes |
| gold dust, and how finely things are meshed (`detail`) | 0.5 | 0.6 | 1 |
| layers of Furbo's fur | 4 | 10 | 14 |
| a picture with Furbo at 411 x 725 on an M4 | 1.35 ms | 2.25 ms | 7.5 ms |

- **Triangles.** Figures are meshed with cells of one size, as small as the
  finest detail wants them. `sculpt/simplify.ts` then moves points onto their
  neighbours as long as form, colours and shading stay within half a pixel
  (`trim`: 0.006 at `low`, 0.0047 at `medium`, where the pixels are smaller, and 0.0028
  there for the plates on the androids' hands, whose dark seams show every step), and makes
  a second, coarser form that only casts the shadow (`FigureMesh.shade`; layer
  `SHADOW_ONLY` in `space.ts`, which the lamp sees and the camera does not). It takes a
  tenth to a fifth of the sculpting time, in the workers: with Furbo a first table at
  `medium` is up 0.06 s later for it on an M4, and one from the cache at the same time.
  Because the triangles go afterwards, small parts can be meshed more finely, so
  their edges are smoother. A part that is written on point by point keeps all its
  points: `drawn`, for the heads of the androids. Cards and Esperto's tubes are made
  coarser from the start wherever there is a `trim`, the broom at `low` only.
- **Light.** `venues/simplerLight.ts` and `venues/softShadows.ts` put other ways into
  three.js's shaders, chosen by defines, so the programs of `high` have nothing of it.
  With less light the lamps behind the opponent light him alone (`outlined`), the shadow's filter reads the map 4 or 9 times instead of 18 or 26, and
  the cloth has no sheen. The least light has a short formula for what a lamp does
  besides. The short filter shows steps in a map larger than 1024, so the two
  belong together.
- **Shadows.** What stands on the table outside the picture casts none
  (`venues/casters.ts`, at every level), nor are colours written with them. That is
  decided once for a window, by `Stage.viewAtRest()` and not by where the camera is
  just then: at the end of a round it moves in, and under a summary aside.
- **Glow.** One for all levels. The first of its five layers costs the most, for it has to
  read a good part of the picture (`stage/Glow.ts`). It has 180 rows, like the second, and
  reads the picture 25 times for each of its pixels. What counts is that these readings lie
  side by side, each on the corner of four pixels: with gaps between them a string light
  goes on and off when the camera moves. So it flickers about as much as one with 360 rows
  and 49 readings did (a little more in a picture of more than 1800 rows, where the readings
  lie a little apart), and a picture at `high` takes 14 % less time than with that one.
- **The cards' own shadow.** Cards of few triangles have a second, simpler form that casts
  their shadow with a depth material of its own. three.js turns the side of such a
  material round with every picture unless `shadowSide` is set, and the shadow flickers
  (`cards/cardMeshes.test.ts`).
- **Samples and bytes.** The scene's light is kept in four bytes for a pixel
  instead of eight, and the chip is told that nobody will read the samples and the
  depth of a finished picture (`stage/samples.ts`, at every level). three.js says so
  in one browser only, for faults in others: here a small trial at the start
  finds out whether a picture survives it. On the chip of a phone these samples
  would otherwise be written to the memory, some 40 MB for each picture at `low`
  (reasoned, not measured). Apple's chips are told of the depth only: an M4 takes 5 %
  longer for a picture with four samples if it has to forget the colours as well. Light
  in four bytes cannot be read back: whoever waits for the chip reads the last layer of
  the glow (`Picture.caughtUp`).
- **Enlarging.** Where neighbouring pixels hardly differ, `stage/enlarge.ts` takes
  the mean instead of sharpening (at every level, whenever fewer pixels are drawn
  than the screen has).

Tried for `medium` and left out, because it is seen or saves next to nothing: the short
formula on the opponent, no weave, fewer layers of fur, cards that are less sharp at a
slant, fewer layers of glow.

`characters/budget.test.ts` says how many triangles a figure may have, and
`stage/Picture.test.ts` how many passes a picture may take. If a new part goes
over its budget, first try a larger `cell`; `furbo/cap.test.ts` shows how to look
for holes, which come when a cut is thinner than two cells: make it a furrow.

### Loading, and when it fails

three.js, the view, every opponent and every place are lazy chunks of their
own (`table3d-*.js`, and `TableView-*.css`; named in `vite.config.ts`). The
view is loaded when 3D is chosen or first shown, opponent and place when they
are needed; if 3D is the chosen view, all of it already on the start screen
(below). The service worker does not precache them, nor the voices, the music and
the sounds of the cards; it keeps what has been loaded until the next release.
`scripts/build/precache.ts` says what everybody gets, and stops the build at a
kind of file it does not know.

The opponent's voice is fetched meanwhile. A finished scene waits two seconds
for it at most (`VOICE_MS` in `TableEngine.ts`); until it is there, the opponent
murmurs. The 3D table never fails for want of a voice. The music is fetched only
when the table is up and the voice has come or failed: nobody waits for it.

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
  there by then: `useSound` makes it to decode the sounds (on Android the table's
  own one is made here, see [Sound](#sound)). It is not resumed here.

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
while offline (that would use up the only attempt) or with data saving on. In the
apps neither counts, for the files are there (`mayLoadAhead` in `ui/load.ts`). **In
2D nothing of the 3D table is loaded or made.**

- The engine builds without a view (`prepareTable` in `TableEngine.ts`): no
  frame loop, no game, no sound; only the voice pack and the card sounds are
  fetched. Its picture has the shape of the window, but a quarter of its size.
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
  what is on its way for this match. The downloads for an opponent or a place
  that is no longer the choice are stopped (`letGo`): they neither hold up the
  match nor share the line with it.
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

- Its name is a hash of the jobs (shapes, cell size, how many triangles may go, bones,
  morphs, where the parts sit), so each level has figures of its own, and of the code that computes them, for which the hash in the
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
  deal or while a trick is still shown waits until that is over (in Briscola
  in `multiplayer/onlineTable.ts`, for both tables). The Scopa server does not send the last
  move of a round, only its result; `ui/useOnlineLastMove.ts` works the move out
  and plays it before the summary.
- The summaries lie over the scene. While 3D is shown, `body` has
  `data-table3d`; with that, `Table3D.module.css` makes room for the opponent
  beside (upright: above) whatever is marked `data-summary`.
- The games go on asking for their own sounds, as in 2D, but nothing is heard of
  them while the 3D table makes its own ([Sound](#sound)); only the end of a
  match still sounds from there.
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
lie in one row up to three, then in two rows (2 x 2, 2 x 3, 2 x 4, 2 x 5),
and more than ten in 2 x 7 or 3 x 5, whichever leaves the far row larger to
look at. Cards keep their places while others come and go, so the table goes
back to one row only when it is empty; but where so many had to become small,
it goes back to larger rows as soon as eight or fewer are left and nobody is
playing (`TableSlots.relax`): all stay in their columns as far as there is
room. The strip between the near row and the hand holds one
line, "Your turn" or the moves on offer (`TurnPanel.module.css`); the win odds
stand on the hand's cards there, not above them.

**Wide**. The deck and the piles lie beside the cards. One row leaves room to
spare, so its cards are a little larger, all of them as large as the longest row
can have them (`ONE_ROW`): up to six cards none shrinks, they only close up (in an
almost square window, below about 1.05 : 1, only five fit in a row). From
the seventh on there are two rows, for which the table is not deep enough at that
size. The far one of them lies under the opponent's free hand, so the columns
move a little to the left and closer together (`besideHand`): the upper left
corner of the card under the hand stays in view beside the fingers.

**All cards on the table are one pack.** Face up, in the deck or in a pile,
they are truly the same size, and what lies further away looks smaller, as it
does on any table. Until 2026-12-27 they were made to look equally *wide*
instead: that took cards up to 15 % larger in the far row than in the near one
and piles 1.4 times as large behind as in front, and the eye, which allows for
the distance, saw exactly that. Each arrangement of rows has one `scale` now,
and the stacks keep theirs during a game. There is no allowance for distance
anywhere. Shares between the two rules were looked at on a phone as well: three
quarters of the way can hardly be told from the plain one, so it is the plain
one.

There are three exceptions. The stacks beside the player's hand are 12 % smaller
(`STACK`): the nearest cards of all, they would look larger than any other, on a
computer larger than those in the hand, and on a phone they need the room. So
each pile looks about as wide as the row it lies next to. And in a wide window
the stacks lie between the few and the many (`STACK_WIDE`), so that the
opponent's pile, the furthest card, can still be made out on a phone held
sideways. The third is the deck of Briscola on a phone (below). All this takes
room on a phone held upright, so:

- The deck and the piles lie in the corners of the table: behind and beside
  the far row, and beside the player's hand.
- The cards could be larger if they filled the table, but look laid out rather
  than crammed with some cloth round them: `AT_EASE`, and `WIDEST`, which goes
  by the near row (`NEAR_ROW`). The far row follows from it.
- In Scopa the edge of a narrow window may cut a stack at the side, but no
  more than about a quarter of it (`MOST_CUT`, measured at a stack of
  `CUT_CARDS`; of the top cards of a whole deck, which is high, a little more).
  A pile that lies partly out of the picture is what one sees of a real table
  from a chair, and says as much as a whole one; the cards face up between the
  stacks would else be smaller. The stacks lie only as far out as those need:
  on tablets all of them stay whole, on short phones the two far ones, on long
  phones the two near the player. Those two lie a little further out than that
  (`HUMAN_OUT`), so that a scopa fits in beside "Your turn".
- Briscola leaves the middle of the table free, so the piles are not cut there.
  The deck and its trump lie at the side, halfway between the piles. Until
  2026-12-31 the deck was as large as all other cards and all of it in view:
  with the trump it took up half the width of a phone, and pushed the trick far
  out of the middle ("takes way too much space"). It is only drawn from and
  counted, so now it is a fifth smaller there, the window cuts off a part of it,
  and the cards of the trick are 12 % larger (`NARROW`), as large as in the hand
  on short phones, but no larger. The deck and its trump now take a third of the
  width. All of that goes by how far the trick would be pushed aside else (`PUSHED`): on tablets
  it is little, in an almost square window nothing.
- What a pile won in a scopa lies across it, face up, square to the pile however
  that is turned (`scopaPose`), its head end out on the cloth and towards the
  middle of the table, where it covers no card. The player's sticks out to the
  right of the pile, and on a phone ends before "Your turn". The foot end stays
  under the pile and does not come out on its other side, for later ones either
  (`WIDE_NEXT`, `HUMAN_NEXT_X`), with up to ten cards on the table; after a scopa
  there are hardly ever more. The opponent's
  sticks out to the left. In a wide window it lies in the far half of its pile
  (`WIDE_SCOPA`), behind the end of a single row, and the label of the pile keeps
  to the other side. On a phone, where the window cuts the pile on the right, it
  lies in the near half, clear of the label at the far end
  (`CPU_SCOPA`). It lies in the pile and not before its end, where more
  of it would be seen but it would look put down beside the pile. The pile hides
  all of it but the head end: about 35 to 45 % of its picture are seen on a phone, as
  crookedly as it happens to lie, and about 45 % of the player's own. Each further one lies a little further back
  (`CPU_NEXT`), over those before it, of which an edge looks out towards the
  player.
- The player's scopas lie across the middle of their pile, or on short phones and
  tablets a little nearer to the player, as close to it as the near row lets them
  (`HUMAN_GAP`). High up in a tall pile they are seen further up in the window, and
  then may cover the white edge of a card, but not its picture. Until 2026-12-31
  they lay at the near end of the pile, and on a short phone stuck out as far as 70
  to 80 %, only so as to be seen beside the label of the pile, which the window's
  edge keeps from lying in the middle of it. Now it is the label that makes room:
  with a scopa in the pile it moves up, above the card (`labelByScopa`). It must not
  cover a card on the table either, and where the near row reaches down beside the
  pile it goes up only as far as it can, and covers the upper part of the scopa: half
  to three quarters of its height on short phones with four to six cards on the
  table, about a third on tablets with five or six (with the bars of the browser up
  to eight), and up to two thirds on phones that unfold. How large the label is
  depends on the window, on the size of text in the settings and on what it says, so
  the page tells the table (`setPileLabel`).
- Only a card at the end of the far row, next to the pile, is in their way
  (`TableSlots.atPile`). So once the opponent has a scopa that place is taken
  last, and a single row becomes the near one of two, not the far one, or its last
  card would lie there (on a phone the third). That way they stay where
  they are about 97 % of the time (3000 rounds of the heuristic bot against
  itself; half of the time without that). For a card that does lie there they make
  room as it is laid down (`SlotGrid.scopa`, worked out by `besideRows`): with
  six on the table they go further into the pile, on a phone until about 20 to
  30 % of the picture are seen. Where their middle would have to go past that of
  the pile (`CROWDED`), they come out in front of it instead, held only by its end
  (`CPU_CROWDED`), and about 20 to 50 % are seen: on phones when a card lies at the
  end of a far row of four or more, usually the eighth and the tenth on the table.
  So they do, too, where their foot end would be seen on the other side of the pile
  (`COMES_OUT`): on wider phones (390 x 664) already with six, on tablets with eight.
  On the others the window cuts the pile there and hides it.

| Cards on the table | 1 to 3 | 4 to 6: far, near | 7, 8: far, near | 9, 10: far, near | Piles: far, near |
|---|---|---|---|---|---|
| Phone, 360 x 640 | 67 x 85 | 60 x 71, 69 x 93 | 58 x 66, 65 x 85 | 48 x 55, 53 x 68 | 59, 71 |
| Phone, 390 x 664 | 70 x 88 | 65 x 77, 75 x 101 | 60 x 69, 68 x 88 | 48 x 56, 54 x 69 | 61, 73 |
| Phone, 411 x 725 | 76 x 96 | 69 x 81, 79 x 107 | 65 x 75, 74 x 96 | 53 x 61, 59 x 76 | 66, 80 |
| Phone, 390 x 844 | 76 x 95 | 70 x 81, 79 x 103 | 70 x 81, 79 x 103 | 58 x 67, 63 x 82 | 66, 81 |
| Phone, 430 x 932 | 84 x 105 | 77 x 90, 87 x 113 | 77 x 90, 87 x 113 | 63 x 74, 70 x 90 | 72, 89 |
| Tablet, 768 x 1024 | 107 x 135 | 100 x 118, 115 x 156 | 92 x 106, 104 x 135 | 85 x 98, 96 x 124 | 94, 113 |
| Computer, 1280 x 720 | 92 x 84 | 92 x 84 | 76 x 65, 85 x 82 | 76 x 65, 85 x 82 | 81, 97 |

(CSS pixels in Scopa: width and height of a card, and the width of the two
piles. 411 x 725 is what Chrome leaves of the phone of the player who reported
most of this.) `cards/layout.test.ts` holds the sizes there and sees to it that
all cards on a table are truly the same size, or nearly so in a stack, that the
far row looks smaller than the near one, but not much, that no window falls far
behind what it had before, that no card on the table looks larger than those in
the hand, and how much of the stacks the window may cut.

What follows from cards of different sizes:

- The hands, the rows and the stacks have a `scale` each, and a card changes
  size on its way from one to the other. One that the opponent plays grows from
  the moment it is out of the fan (`CardPlay.cardScale`), held by its upper
  edge all the time; one that is won takes on the size of the pile as it is
  turned over (`cards/gather.ts`). Its glow grows with it, so a glowing card is
  raised by its scale as well (`CardTable`), and coins fall on stacks as large
  as they are (`getStacks`).
- The tall table is deeper than an arm is long (`ARM_ENDS`). The opponent lays
  new cards into the far row (`TableSlots.assign`); if only the near row has a
  free place, it lays the card there where the arm just reaches (2 x 4 on short
  phones) and throws it where it does not (`beyondReach`). One that takes a card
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
  picture: deep, wet, with a clear highlight. Large ones have more to them, see
  Eyes and looks below.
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
| `claude` | Claude | The kind one. A broad ivory visor with amber eyes that curve in a smile, a terracotta wrap with copper trim and a rising sun with seven coral rays | terracotta | terrazza |
| `gemini` | Gemini | The dreamer. A tapered midnight-blue visor with stars, one cyan eye and one violet. Twin faceted stars on a cobalt and pearl wrap match the eyes | blue-violet | terrazza |
| `gpt` | GPT, the Free AI too (GPT-6.2 Sol since 2026-12-31) | Sol wears ivory porcelain and brass with a mint trefoil knot. Mint eyes follow the cards behind a curved visor. Three enamel cards at the temple light up in sequence while thinking. A fine ribbon follows the voice | mint | terrazza |
| `openrouter` | any model | Relay, the switchboard operator. Violet and amber eyes behind an asymmetric smoked visor, six swept fibre-optic cables, an ivory and teal wrap with copper trim and a three-way switch | teal / copper | terrazza |
| `apple` | on-device model | The small one. Smooth shells of satin pearl with light of all colours gliding under the surface, one lit spiral groove on the skull. Quiet, friendly, a little shy | pearl | terrazza |
| `maschera` | a person online | Rialto wears a teal Venetian half-mask with gold trim, a plumed tricorn and a cape. A smile, a wave and a nod greet the player. The guest stays silent | gold | piazza |

The places: `piazza`, a small town's square on the evening of a feast;
`osteria`, a brick-vaulted wine bar; `studio`, a scholar's library at night;
`terrazza`, a terrace above the sea just after sunset. The place follows from the opponent (`HOME_VENUE` in `contract.ts`); there is
no setting for it.

The language models are played by **androids**. Their shoulders, hands and
fingers share a rig so that each can reach for the same cards. The dark
mechanism shows through where the porcelain has to bend.

- Claude, Gemini, Sol and Relay are the ceramic ones (`characters/ceramic/`).
  The heads have distinct profiles. Glass, metal rims and expressive eyes
  are drawn on the same surface in `Visor.ts`. The chest inlays in
  `inlays.ts` are original designs drawn in the coordinates of the unposed
  shell. They follow the existing heartbeat and brighten during reactions.
  Before a store page or an app shows them: [opponent-rights.md](opponent-rights.md).
- The kit's hands at the head are made for the narrower sculpted face. Whoever
  touches the head in another place has it in `clips.ts`, and
  `ceramic/hands.test.ts` fails if a finger reaches into the glass.
- Relay cups a hand to one ear while thinking. A pulse travels over a
  cable and down one branch of the switch to the amber hub. A glance
  towards a new caller advances the pulse to the next cable. Both parts
  of the effect share the route tracked in `openrouter/Voices.ts`.
- Keep the eyes easy to read from across the table. Check motion with a
  full hand of cards and at low quality before regenerating the portraits.

Apple has a sculpted face (`android/AndroidHead.ts`). For it, and for whoever
else gets one:

- The build of a slim grown-up person (`characters/android/plan.ts`), not of a
  toy (`apple` is a tenth smaller): neck, shoulders, slender arms, long fingers.
- A human face as a smooth faceplate: brow, nose, cheekbones, lips, chin, real
  eyelids. Friendly and calm; stylised far enough that nobody mistakes it for
  skin.
- Light shells over a dark mechanism. Fine even seams divide the shells; the
  mechanism shows where a body has to bend.
- The skull is part of the machine, not headgear. A crown in one contrasting
  matte colour with an edge across the forehead reads as a bathing cap, one
  dark field or raised waves up there as hair. Judge the skull with the head
  bowed over the cards: that is how it is seen whenever a card is played.
- Light as the sign of life: luminous irises, a ring at the temple, a core in
  the chest, thin lines. One colour each, used sparingly. The eyes come first.

For all five: no clothes, hats or letters, no company's logo, and no likeness of
a known robot, a film character or a real person.
They move with precision and calm: quick starts, exact stops, small asymmetries.
The feelings are real.

### What they feel

The director (`director/`) turns what happens into acts. `Reaction`s answer
the event itself (`events.ts`); `Feeling`s answer what it means after the moves
before it (mostly `plot.ts`): the card just laid down is taken (`robbed`,
`robbedAgain`, `robbedDespair`, `resigned`), it takes the player's (`snatched`),
something lies there for the player to take (`nervous`, then `relieved` or
`gloat`), a very good move (`respect`), a trick lost by one rank (`byAHair`).

- **Nothing hidden may show.** `plot.ts` gets an `OpenTable`: the table without
  the hands. No act, mood or look may depend on the opponent's cards.
- The camera stays where it is while cards are played, at a scopa and a sette
  bello too (`CAMERA` in `Director.ts`). It used to close in on the face for two
  seconds, to shake at a scopa and to lean in whenever the opponent thought: the
  player found that it distracts from the cards and looks scripted. Only at the end of a round it
  moves in slowly, behind the summary.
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
  follows within a second or two. The masked guest has neither lines nor a voice:
  a real person sits there.
- **A remark is to stay something special** over a whole match. `Sayings.ts` knows
  what was said: no line of a cue comes again before all its others were, and then
  it rests, 8 minutes after the first time, 16 after the second. If all are
  resting, the act has to do without a line. Exempt (`REST` in `Director.ts`) are a
  scopa and the end of a round; the sette bello rests half as long, the answer to a
  poke about a minute. Small talk (a card taken, laid down, spared) is left out
  within 12 seconds of any other word. So two lines are enough for a cue that comes
  often: before recording more, ask whether it has to speak that often.
- **Sounds without words** (`noises.ts`): a laugh, a groan, a hum, a sigh, each with
  the acts it goes with, spelled the way one reads it in a bubble ("Ha ha ha!", in
  Italian "Ah ah ah!"). They take the place of small remarks and do not come on top:
  whenever the opponent would say something about a card, 85 times in 100 it is a
  sound (`WORDLESS` in `Director.ts`), or, if none is due, nothing but the act. Only
  a poke gets its answer in any case, unless the last one was a moment ago: everybody
  has two sounds for it that are no laughs. So as much is heard as with words alone, give
  or take a tenth: in ten minutes with the monkey or the fox 7 to 9 sounds, with the
  others 3 to 6, and 13 to 14 sentences in Scopa instead of 22, 6 to 7 in Briscola
  instead of 14. What weighs as much as a sette bello has its words first; a
  greeting, a scopa and the end of a round never have anything else, and after the
  last move of a round there is neither. Nothing of it while the player chooses,
  except as the answer to a poke, or right at the start of the turn about a card
  nobody overlooks (below). A trick worth nothing in Briscola is no reason to
  laugh or to groan, nor is a player who takes something else than was feared a
  reason to laugh; and whoever is losing does not giggle when poked.
- Which sound answers what is a matter of the lists in `noises.ts`: the laugh out
  loud is kept for the good moments and the groan for the bad ones, so that each is
  heard in most matches, and what happens at every turn has the small sounds.
- **A card nobody overlooks** always has its sound (`noted` in `plot.ts`,
  `Director.marvel`): the sette bello when it is dealt to the table or laid down by
  either side, and in Briscola the ace and the three of trumps when one is turned up as
  the trump card or played. The opponent chuckles when the player has to leave the sette
  bello there and sighs when it has to itself, laughs with its own great trump and is
  surprised at the player's: whoever leads one lets it get rid of a small card
  (`trumpSpent`, with the wide eyes of `respect`). It groans only if that trump takes an
  ace or a three from it, or once there is nothing left to draw and every point counts
  (`oppTrump`); the act at the end of the trick goes by the same rule (`lossOf`). It
  happens once in two rounds of Scopa and twice in one of Briscola, so it needs no
  silence before it; it waits until a line has been said (3 seconds at most, and only as
  long as the card lies there), and the sentences are as many as without it. The act
  that goes with it waits for the end of a greeting, or of anything else that weighs as
  much (`WEIGHT`), and gives way to whatever the next move calls for; a trick that is
  won with such a trump has its own act at the usual moment, even if the cards are gone
  at once, as at the highest speed. In ten minutes it is one or two sounds more in Scopa
  and five or six more in Briscola than given above. Everybody has two sounds for each
  of these moments, all of them recorded for other acts as well. Nothing for a three
  thrown under the ace, nor after the last card of a round. Whether the opponent can
  take the card, or has the other one, makes no difference: a chuckle must not give its
  hand away.
- Their rhythm is in `Outbursts.ts`: 12 seconds of silence before one, after a word
  as after another sound (after a poke only the other sound counts); the same one
  not within two minutes (15 seconds will do after a poke, 20 for a card nobody
  overlooks), and never twice running.
  A sound does not begin while a line is being said, and a line that is due during a
  sound waits for its end, 1.6 seconds at most (`packs.test.ts` holds them to that).
- A player who takes long (`Patience.ts`, `Director.watchTheClock`) is spoken to
  after `patience` seconds of the persona, 9 to 18, or twice as long as this player
  usually takes, if that is more: whoever always thinks for half a minute is not
  taking long. Give or take 15 %. First comes a line of `impatient`, then, in the
  same turn, of `stillWaiting`, after pauses two, three and four times as long; from
  the third time on the first may be of either kind. After three remarks in a turn,
  four from a talkative one, it only looks and sighs. Whoever has been told is left
  in peace in the next turns: the patience is three times as long then, and comes
  back within about seven turns. All of it in real seconds, whatever the animation
  speed; only below 10 pictures a second it takes longer, because no picture counts
  for more than 0.1 s.
- It does not hurry anybody who is at it (`Attendance.ts`). A touch, a key, a
  card picked or held, a return to the tab begin a new wait of half the pause,
  and whoever has picked a card has at least 7 s to choose what it takes. A moving
  mouse holds the remark up for 4 s at most, and it waits until a line, an act or
  a card on its way is over. Under a dialog or a summary it says nothing: it asks
  the page what lies in the middle of the table, and only when it is about to
  speak. A new dialog needs nothing for that, as long as it covers the window.
- While it thinks itself (`Musing.ts`, `Director.ponder`; a language model may take
  a minute for every card) most turns pass in silence. It says a line of `thinking`
  after 13 to 17 seconds, the talkative ones sooner, give or take 20 %, and a second
  and last one after a pause two and a half times as long. Then it is silent for at
  least three turns, later in the match for eight. The bots of the three animals
  answer within a second or two, so theirs are hardly ever heard.
- Watch them at `lab3d.html?lab=feel&scene=robbed&n=3&who=furbo` (the scenes
  are listed at the top of `lab/feel.lab.ts`), single ones with
  `lab=character&persona=claude&reaction=snatched&take=1`.

### Eyes and looks

Furbo, Esperto, the masked guest and Scimmietta have the eyes of
`characters/face/Eyes.ts`. The androids use `android/eyeBalls.ts` or
`ceramic/Visor.ts`. All of them look around with `face/Gaze.ts`. The larger an eye, the sooner it
turns uncanny. What was done for Scimmietta's:

- **Depth** (`EyeLook.socket`): the ball lies in the shade of its socket and of
  the lid, the iris is a bowl with fibres in it, one soft window is mirrored, and
  lamps behind the head do not shine through it.
- **No white above the iris** except in a moment of surprise: her iris is free of
  the upper lid from `lidL` 0.82 on. `scimmietta/eyes.test.ts` checks moods, pauses
  and performances.
- **No squint and no fixed stare** (`EyeManner`): each eye turns a few degrees
  outwards; now and then she looks elsewhere for half a second, with the eyes, not
  the head; a blink shuts them altogether and lets the lids up more slowly, and the
  next one waits until they are open; the pupils are never quite still
  (`scimmietta/eyes.ts`).

Whoever has neither `socket` nor a `manner` looks and moves as without them.

### How they speak

Every line was recorded beforehand with a speech model on the developer's
computer: one invented voice for each opponent, in English and in Italian.
Players only load the recordings. The visors read the rig's gaze and lids for
the eyes and the jaw channel weighted by `speechBlend` for the speech ribbon. A
silent gesture can open the jaw without lighting it.

On the dev server, try `/scopa?table=3d&preview=claude`, changing `claude`
to `gemini`, `gpt` or `openrouter`. Choose **Furbo (Medium)**. The CPU
makes the moves and keeps its name and scores while the chosen portrait,
animations and voice load. To see the silent online guest without a second
player, use `/scopa?table=3d&preview=maschera` or
`/briscola?table=3d&preview=maschera` with the same Medium CPU.
Production builds ignore the preview parameter.
`/lab3d.html?lab=voices&who=claude&lang=en` plays individual lines with their
gestures. Change `who` for each opponent or use `lang=it` for Italian.

- **The voice packs** are `speech/packs/<persona>.<en|it>.voice`: a list of the
  lines and an MP3 for each, in one file (the format is at the top of
  `speech/pack.ts`). `packUrls.ts` finds them. The build puts them under
  `/assets/` with hashed names, so that a voice made again reaches everybody. A
  player loads the pack of the opponent at the table, in the language of the
  interface. The service worker does not precache them. The Android app has
  them in Opus: made during its build, `docs/android.md`.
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
  back, but does not laugh on without a sound. For a sound without a vowel in it
  ("Hmmm…", "Hmpf!") it stays nearly shut: to the ear a hum is an "o". A laugh
  (`laugh` in `noises.ts`) shakes the whole body in time with the recording
  (`Talk.shake`), instead of the act's own laughing, and brings its smile along.
- **The place** is heard as well: `speech/room.ts` has a quiet echo for each.
- **The music** gets softer as long as something of all this is heard (`onVoice`).
- **Silence** is there within 0.2 s, the echo included, when the player goes back
  to 2D or to the start screen, changes the setting, turns the sound off or
  leaves the page in the background.
- **The bubble** is for lines that are not heard. The director knows
  (`SpeechLine.heard`: the recording is playing), `ui/SpeechBubble.tsx` only
  follows: no bubble for a line that is heard, unless the player wants them all.
  With the sound off, a murmur, a silent opponent or a sound the browser holds up
  there is one. If a recording fails after all (it cannot be decoded, has not
  begun after 1.2 s, the browser or the player stops the sound in the middle of
  it), the same line comes once more with `heard: false`: the bubble is there at
  once, the mouth goes on by itself, and the rest is not heard later.
- A screen reader gets every line, bubble or not: what is heard is in the page as
  hidden text, in the same place. A sound without words that is heard is not
  (`SpeechLine.wordless`): there is nothing in it to be read.
- The bubble stays until the line has been said, unless the summary covers the
  table first: then the voice finishes without it.

**When a line changes** in `director/lines.ts`, or the spelling of a sound in
`director/noises.ts`, also by a comma, its recording no longer fits, and
`speech/packs.test.ts` names the voice packs to make again:
record the line and pack the voice as
[scripts/voices/README.md](../scripts/voices/README.md) describes. Until then
this line is murmured, with a bubble. The test also refuses packs that were only
made to try things out (`"made": "placeholder"`), more than 900 kB in one of them
and more than 9.6 MB in all. Listen to the result at `lab3d.html?lab=voices&who=furbo&lang=it`: every
line with its act, and every sound with each of its acts, one by one or all in a row; with `close` the camera is near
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
- A card let go after the opponent has forced a move (online, when the time has
  run out) goes back into the hand: `canAct` counts at the drop, not only when
  the card is taken.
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
about 0.2 s (`Tail.pin`). His glasses hang far out before his face, just where the
tail draws a card up and carries it past: `overThings` in `esperto/Snake.ts` keeps
their lower edge above the table, the cards in the stand and the tail at work
(`ABOVE`), so he bends his head only that far, looks down on the rest with his
eyes, as far as those turn, and draws back his head for a card that comes up. He
makes room quickly and comes back slowly (`room`): what is in the way can be gone
from one picture to the next, such as his last card, and his head must not jump.
And when he looks up while he still makes room, his chin must not fly up (`back`);
`esperto/glasses.test.ts` measures it. `slide` needs a free way over the cloth
(`cards/slideWay.ts`), not under the hand with the fan nor over a scopa, and a
place to begin that is not right beside one, for the card comes down there turned
a little (`ASKEW`); otherwise it becomes `lay`. `slide` and `show` take longer,
and so does every card that takes others, so the games must ask for
`turnMs('move')` when that step begins, not before.

A card that takes others has a way of its own in each manner (`TAKING` in
`playPath.ts`): out of the fan it turns its face to the player at once, held by its
corner from beside it, stays in front of the cards it is going to take until these
have been seen, and then comes down on them without lingering. Nothing else may
show or say before that what it takes. In the lab:
`lab3d.html?lab=cards&scene=cpu&who=furbo&manner=toss&seed=0.4`.

Nothing goes through the cards of a figure with hands (`holdsFan`).
`cards/throughCards.test.ts` measures it on whole figures at a real card table:
the middle lines of fingers, palms and forearms against the cards, and card
against card. Whoever changes a hand, a pose or a way sees there what it does
to the others. What keeps them apart:

- The fan stands on the roots of the fingers: these lie along the backs, the
  thumb on the faces, the wrist below the lower edge and before it (`fan` in
  `rig/hand.ts`, the wrist's place in `Humanoid.ts`).
- The other hand takes a card by its corner or its long edge, never across the
  fan (`gripPoint` in `playPath.ts`, the finger pose `hold`). For that the card
  it asks for comes up a little (`RAISE` in `CardPlay.ts`), those behind it give
  way to the owner's side (`openedFanPose` in `cards/layout.ts`), and the fan
  comes to meet the arm, further for a short one (`offerCards` in `Humanoid.ts`).
- The card leaves the fan sideways and in its own plane, without turning until
  it is out (`level` in `playPath.ts`). Straight up, the arm would come before
  the face (`rig/playing.test.ts`).
- A card that comes into the fan is first in line above its place, on the open
  side, and goes down along the others (`slip` in `cards/motion.ts`).
- A card is put down with its upper edge a little up, because there are fingers
  under it (`PROPPED`), and a hand that is not at a card keeps its fingertips
  above the cloth (`FLOOR` in `Arm.ts`).
- While an arm reaches across, the hand with the cards makes room for it, for
  what it carries and for the head that comes down with it: out to its own side
  and back (`ROOM` in `Humanoid.ts`), until the head is up again.
- Cards dealt at that moment swing out towards the player, around the head
  (`AROUND` in `cards/motion.ts`). After a scopa of its own the opponent is bent
  over its pile for longer than the game waits, and too low for that: then the
  first card leaves the deck when the head is on its way up (`CardTable.stoops`).
- The other hand goes to the chin, to think, only when the body is upright
  again: before, its way there leads through the fan (`moveHands`).

A tail that hangs on springs (Furbo's, `rig/Dangle.ts`) is still over the table
when he sits up again after taking cards, and swinging back it would go through
his sleeve and come out of the waistcoat. So it goes along with a part of that way
(`ALONG` in `Humanoid.ts`), and `rig/behind.ts` says for each of its joints how far
to the front it may come. At rest neither does anything. A bone that points straight
at the player is not held back (`Dangle.keepBack()`): it would jump from one side to
the other. `furbo/tail.test.ts` looks from the player's place whether the tail ever
stands out before him.

### Whose turn it is, in words

`ui/turnText.ts` makes the text beside the hand from the snapshot, for both
games; `ui/TurnPanel.tsx` shows it. (The 2D tables write their own.)

- "X is thinking…" stands there as long as `snapshot.thinking` says so, like the
  opponent's pose (`setThinking`), and gives way to "X plays…" when the game
  announces the move, before the card leaves the fan. That stays until the
  cards are away. "Your turn" means `snapshot.canAct`, nothing else.
- With the animations set to fast one of the three CPU bots has decided after
  0.3 s: then "X plays…" comes at once, and "is thinking…" only after 0.9 s. Not
  so for a language model (`companyFor` in `adapters/persona.ts`), which needs
  longer. With the animations off nothing is written that does not last 0.15 s.
- Two bots that are watched, and a person online, have "X's turn" until their
  cards are away.
- "X takes it" (Briscola) waits until the second card lies there.
- The line keeps its place when it is empty: buttons and the timer do not jump.
- A screen reader hears "Your turn", who takes a trick, and that a round is over;
  that somebody is thinking only after 2.5 s. The visible text is hidden from it.

### How cards are taken

First the player sees which card is played, then which ones it takes, and only
then it comes down on them (`CardTable.claims`). The card gets a copper-coloured
rim and glow as soon as its face is turned to the player's eyes, about 0.5 s after
it was chosen. When it has been seen for 0.28 s (`CLAIMED.known`), those it will take
light up as well and come up a little, and they are in full view for about another
half a second before the card is over them. The clock of the glow runs by what is
seen (`facing`), not by the plan of the gesture, so the order holds for every manner,
figure and speed, and at few and uneven pictures a second. Each goes out as the
packet takes it along. Most of the time for this is found inside the gesture; it
makes the move at most 0.25 s longer (`TAKING_MS` in `timing.ts`), and one that takes
nothing not at all. `cards/cardFirst.test.ts` measures both intervals on whole figures.

The card comes to rest **on** the ones it takes and stays there until they are gathered
(`cards/onTop.test.ts`). Two things see to that. Whatever is raised on the table, the
player's own choice too, lies flat again 0.3 s before a card lands (`LIE_FLAT` in
`CardTable.ts`); its light stays on. And the game's clock may take the cards while the one
that is played still falls, or has just been let down: it goes on with the speed it has,
but no corner of it gets below the place where it was going to lie (`onto` in `motion.ts`).
Before that it went through the others down to the cloth and came up again after a tenth
of a second.

Copper, because gold is the player's own choice (`CardLook.mark` and `glow`). In
watch mode the near seat has it too, and so has a card that nobody's hand brings;
but the player's own captures do not: they were chosen with a glow already. In
Briscola there is one card to beat, and the winning one glows when both lie there.

Esperto's tail draws the cards along. Its loop round them is kept short (`LOOP` and
`ALONG` in `TailSweep.ts`): the farther from its end, the thicker the tail, and
the more of the other cards it hides.
Meanwhile, and on the way home from the pile, all of it stays before the holder
with his cards (`beforeFan` in `Tail.ts`), or it would come out through them.

`cards/gather.ts` lays out one movement for the cards and for the hand on them.
The hand turns the packet well past its edge before it lets go; at a scopa it
tips the others onto the pile, keeps the card that was played and holds it out
over the table. Then it lays it down beside the pile and pushes it in under the
others, across the pile. So the card lies face up under those it has taken and on
everything won before, as at a real table, and in the order in which the games
list the cards.

It is laid down flat, at the height at which it will lie in the pile (`beside`,
`down`), and moves along at that height until it is there (`laid`): a card that
is pushed between the layers goes through none. It comes from the side its
owner's hand is on, where it will stick out: the player's from the right and the
opponent's from the left. Only a card that will stick out over one end of the pile
(`OVER_THE_END`) comes from that end: the player's in an almost square window,
from behind. The fingertips lie on the
card's outer end meanwhile (`GatherHand.pushes`), as does the end of Esperto's
tail, and keep away from the pile (`FINGERS`): where the outer end goes under the
others, too, the card slides the last bit by itself (`lets`). From taking the card
up until it lies there it is about a second.

On the way the cards keep clear of those that stay on the table, of the pile and
of its scopas, but not of the deck: in a wide window what the player takes from
the row's end next to the deck is drawn through its edge. The packet passes above
the cards that stay (`others`), above the pile and above the scopas that stick
out of it (`across`), which lie right where the hand draws it: `Gather.passes`
says how high it has to be, with all its corners, and it begins to rise more than
a card's width before. The card of a scopa has the others on its back when the hand has
turned them over, so it first slides out from under them (`SLIPS`) and then turns
back. A card that takes others comes to rest on a side of the first of them
where no stack and no scopa is in the way (`CardTable.takingPose`).
`cards/gather.test.ts` measures all this card against card, with low and high
piles, also from one moment to the next, for a card that sinks through another one
cuts none of its edges; `cards/throughCards.test.ts` with hands and arms.

At instant speed and in a hidden tab `CardTable.update` performs nothing: the
cards are simply where they belong.

### Sound

At the 3D table every sound belongs to something one sees, at the moment and
the place where it touches something. `cards/CardTable.ts` and
`effects/Effects.ts` say so (`TableSounds`), `sound/CardSounds.ts` plays it.

- **When.** A flight has `departs` and `touches` (`cards/motion.ts`), a card in
  the opponent's hand the moments of its gesture, a capture those of `Gather`.
  What is called off is not heard. A card drawn over the cloth hisses as loud and
  as bright as it is fast in that frame. Forty cards that are gathered make two
  sounds and the tap that squares the pack, a burst of coins six at most. A card
  that is let go without being played is heard when it is back in the hand.
- **What is silent**: cards on the table that move up to make room. Nobody's hand
  does that, so a sound would only ask who did.
- **How.** Another variant than the last time, a little louder or softer, higher
  or lower; to the left or right by its place, softer from the far side, in a
  trace of the room of the voice. At most nine at once.
- **How loud.** All clips of the pack are at -23 dB (K-weighted, the loudest
  eighth of a second), and `LEVEL` says what each is worth. On that scale the
  voices are at -16.5 dB (median of all lines; from one opponent to the other -15.5
  to -17.5), the games' own sounds around -18.5, a card laid in the middle of the
  table at about -25 and one that is dealt at -27.
- **Late loudspeakers.** A sound starts in the frame that shows the contact. Where
  the browser states a delay of more than 40 ms for the loudspeaker (Bluetooth),
  it is asked for that much earlier, up to 0.2 s: `ahead`.
- **Android has a sound connection of its own for the table**
  (`getTableAudioContext` in `hooks/useSound.ts`: voices, cards and music). The one
  of the games computes 2.7 ms ahead there, and music and a voice are late for that
  now and then: it crackled. Counted on a Pixel 7 (web view 159, `playbackStats`,
  2026-12-30) with Furbo's music and voice while the table was drawn: 26 and 36
  gaps in 9 s, 115 with four cores kept busy; with `latencyHint: 'balanced'` (20 ms)
  none, in 40 s altogether. It is heard about 40 ms later, which the lips and the
  cards allow for. `'playback'` is no better: 0.28 s late, and 8 gaps. The 2D table
  keeps the quick one, and everywhere else there is only that. A browser that shows
  the desktop site (Chrome does so by itself on large tablets) says it runs on
  Linux; its touch screen gives it away (`isAndroidDevice` in `platform/device.ts`).
- **Animations off**: one sound for the whole move.
- **Silence** within 0.2 s, as for the voice, and nothing is kept for later: not
  in a hidden tab, nor while the browser holds the sound up.
- **The games' own sounds** (`hooks/useSound.ts`) are silent only while the table
  is up and its sounds are there (`hearTable`). Until the pack has come, or if it
  does not, they are heard as in 2D. `play` stays the same function all the while:
  turn timers depend on it. One of them is heard in 3D as well: the chips at the
  end of a match (`victory`). They come with the summary that lies over the table,
  not from the table.

The pack is `sound/cards.pack` (format: `sound/kit.ts`), less than 300 kB, made by
`scripts/sounds/`, loaded with the table and only with the sound on. To see what
is played, put a function into `__cardSounds`: it is told the name, time, loudness,
side, pitch and length of every sound.

### Music

Somebody plays in the corner while two play cards, for each opponent something
else: music of our own, computed from scores. Furbo has a guitar and a mandolin that let
each other finish, Scimmietta a street organ across the square, Esperto a vibraphone over
a soft piano. The language models sit at a felt or an electric piano or with a guitar, each
with tunes of its own. The masked guest, a person online, has a guitar that rocks like a boat.
It is meant to sound like somebody who plays with ease: a quiet accompaniment that runs on
by itself, and above it one tune in real phrases.

- **Pages.** A pack (`music/packs/<persona>.music`, format: `music/pack.ts`) holds
  the tones of two to four instruments and 14 to 19 pages of finished notes, 21 to 41
  seconds each, together 7.6 to 9.1 minutes; 92 to 176 kB, all nine 1.27 MB. A page can
  follow any other, so it never simply goes round: `Programme.ts` chooses the one that has
  not been heard for longest, more or less. Two others come before a name returns, and
  then in another form; the same page returns only when two thirds of the book have been
  played since, after 9 to 11 minutes as a rule and never before 5. Between two pages
  there is a rest of 3 to 8 seconds.
- **`Band.ts`** makes a note sound: a tone that goes round and dies away, a low-pass, a
  side, the echo of the place (`speech/room.ts`). At most twelve at once. Notes are
  handed over 1.5 s ahead, from a timer; the frame loop knows nothing of it.
- **When** (`Music.ts`). It comes up softly about 6 seconds after the table, but not into a
  word: if the opponent speaks before its first note is heard, it begins 1.5 seconds after
  the last word. It goes on through the results of a round. It fades within
  a second when the player goes to 2D or to the start screen or somebody else sits
  down, and within 0.25 s when it is turned off or the tab is hidden. Whoever comes back
  hears a new page after two seconds, never the middle of one. While the browser holds
  the sound up nothing is kept for later.
- **How loud.** Every pack is at -23 LUFS and `LEVEL` takes 9 dB from it: 14 dB below the
  voices (-18 LUFS). While the opponent is heard, speaking or murmuring, it is 5 dB
  softer: down with a time constant of 0.12 s, and up again with 0.9 s, 0.35 s after the
  last word. `Speaker.onVoice` says when that is, so it follows what is really heard and
  not what was to be said.
- **When it fails** there is a line in the console and no music; the next change of an
  option, or the next view of the table, asks for the pack again.

**To change a tune**, change its score and run one command:
[scripts/music/README.md](../scripts/music/README.md). `lab3d.html?lab=music&who=furbo`
plays every page through the player of the game, also with the opponent talking into it.
To see what is played, put a function into `__tableMusic`: it is told every page and
when it begins.

### Making another opponent

1. `contract.ts`: its name in `PersonaId` and `PERSONA_IDS`, its place in
   `HOME_VENUE`. The compiler then asks for the next three.
2. `characters/<id>/<id>.ts` exports `create`; one line in
   `characters/index.ts` loads it.
3. `director/personas.ts`: accent, patience (seconds before it speaks to a player
   who takes long), temper, and `voice`, which is how
   it murmurs (`null`: it makes no sound at all, and does not speak either).
4. `director/manner.ts`: how it likes to play its cards.
5. `director/lines.ts`: its remarks in English and Italian. Without them it
   says nothing. `director/noises.ts`: its laugh, its groan and the like.
6. Its voice: a description in `scripts/voices/cast.py`, then record and pack it
   in both languages (`scripts/voices/README.md`). Until the packs are there it
   murmurs, and `speech/packs.test.ts` fails.
   Its music: a score in `scripts/music/scores/`, then
   `npx tsx scripts/music/build.ts <id>`. `music/packs.test.ts` asks for it.
7. How far it opens its mouth: the kit's figures do that by themselves
   (`talkOver` in `rig/Humanoid.ts`). One with a rig of its own, like Esperto,
   calls `Talk.update` and `Talk.lead` in its `update`.
8. `adapters/persona.ts`: which bot it plays for.
   Its portrait for the start screen: how it sits in `lab/portrait.lab.ts`, a line
   in `ui/portraits.ts` and in `scripts/portraits/make.ts`, then run that.
9. Its performances into `characters/feelings.test.ts`, or
   `characters/android/clips.test.ts` for an android.

**An animal** or anybody else with a head and two arms is sculpted with
`characters/sculpt/` and moved by `characters/rig/`; the head of
`rig/Humanoid.ts` has the steps, `furbo/` is the example.

**Furbo's fur** is his own (`furbo/coat.ts`): the sculpture has only the big
locks, and his copy of the shared material draws finer ones that are combed the
way the hair grows. Borders between orange, cream and dark are painted wide and
soft (`TONE` in the `glow` channel, which only androids use as light); each lock
then decides on which side of the border it is, so the colours interlock in
tufts. Nobody else's material or shader changes. The combing is worked out on
every visit, after the sculpture has come from the cache or the workers.

Over that stands real hair (`furbo/pelt.ts`), which is what makes him fluffy: a
coarser copy of the furry skin is drawn 14 times at high quality, 10 times at
medium and 4 times at low, each time a little further out and bent the way the hair is combed, and
each layer keeps the cross-sections of the hairs, looked up in one small 3D
texture at the place of their root. At the outline, where one would look between
the layers, thin fins stand up and show the hair from the side. `lengthFor` in
`furbo.ts` says how long it is where: velvet on the muzzle and round the eyes,
longer on the brows and inside the ears, long on the cheeks, the chest and the
tail, none on the lids, the lips, under the cap and on the paws, which have to
show the cards. Where furry skin has none at all it looks like clay at once. It
follows bones and faces like the skin, casts no shadow, and its tips stay a
little behind when he moves.

What it may cost decides how it is made. The outermost layer is drawn first and
the skin after all of them, so hardly a pixel is painted twice; short hair uses
fewer layers; the lamps are worked out for the points and not for the pixels.
High costs about 0.7 ms of a frame on an M4 at 2560x1440, medium 0.4. It grows
while the figure is still being made (`growPelt`): the hairs from the start, the
skin of each mesh as soon as the sculptor has it (`finished` in
`SculptOptions`), when the page would only wait for the workers. With a
processor slowed 6 times the table is up some 0.2 s later for it. At low
quality the skin under the layers is coarser still (`coarser` in `furbo.ts`), and
the hair takes a tenth of a picture on an M4; what it takes on a phone,
`?stats=2` tells, and `LAYERS.low = 0` in `pelt.ts` would leave him the
sculpted locks alone, exactly as before there was any. So does the last step of
the governor (`hairLevel` in `stage/quality.ts`, `none`). No earlier step takes
it: those may be on trial for some seconds, and a fox who loses his fur in the
middle of a match and gets it back is worse than a slow one. For hair on another figure, see `grow` in `HumanoidSpec`. Such
hair writes into alpha how much of itself is to be drawn (`alphaToCoverage`), so
whoever needs to know what a figure covers must not ask alpha: the film of the
portraits takes a hairy one on black and on white.
Where a pixel has two samples, below `high`, that is all, half or nothing: a quarter
made a pattern of dots on an M4.

**An android** is a set of values for `characters/android/`; the heads of
`android.ts` and `AndroidHead.ts` have the steps. See `apple/` for a
sculpted face, `ceramic/ceramic.ts` for a visor and `openrouter/Mane.ts`
for the cables. The kit's parts that are not plain from their names:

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

The zone around the opponent's head has to be calm, or it competes with the face.
In the piazza the feast is at the sides: a veil of haze in the set is densest behind
the head, and lamps, lanterns and pennants are dimmer towards the middle (`unrest`
in `piazzaStrings.ts`). Both are in the photograph or in the colours, so they cost
nothing per frame. An upright phone sees only that middle: there the veil is less
than half as dense (`hazeIn`), or nothing of the feast would be left.

Look at it with `lab3d.html?lab=venue&venue=<id>`, and with an opponent in
`lab=character&persona=furbo&venue=<id>`.

## Working on it

`npm run dev`, then `/lab3d.html` lists the workbench scenes
(`src/table3d/lab/*.lab.ts`, dev only, not in any build); the head of each file
lists its options. For all of them: `t=2.5` freezes the scene at 2.5 seconds for
repeatable screenshots, `quality=low|medium|high|auto` (default `high`),
`nopanel` hides the buttons.
