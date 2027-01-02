# Android app (Capacitor)

The Android twin of the iOS app ([ios.md](ios.md)): the same web app, packaged
with Capacitor 8 from the same code. Both games, the CPU bots, every card deck
and the sounds are inside the app, so everything but online games and cloud AI
opponents works without a network from the first launch on.

It is meant to replace the first Android app on Google Play, a Trusted Web
Activity (`android-twa/`, git-ignored, [twa-setup.md](twa-setup.md)), which
opens playscopa.net in Chrome and can play offline only once the service worker
has saved its copy, for as long as Chrome keeps it. It has the same id, `net.vovchenko.scopaai`, and a higher
version code, so Google Play delivers it as an update.

Status: **not released**. See "Before the first release".

## Build and run

Needs the Android SDK (its folder in `ANDROID_HOME`, or as `sdk.dir` in the
git-ignored `android/local.properties`) and a JDK 21 (`android/gradle.sh` finds an installed one,
or the one inside Android Studio, whatever `java` is on the PATH).

```bash
npm run android:sync       # web bundle (mode "android", .env.android → dist-android/) + copy into android/
npm run android:build      # debug build → android/app/build/outputs/apk/debug/app-debug.apk
npm run android:install    # the same, installed on the connected phone or emulator
npm run android:open       # Android Studio
npm run android:release    # signed bundle for the Play Console (asks for the keystore password)
```

A debug build is called "Scopa debug" and has an id of its own
(`….scopaai.debug`), so it sits next to the app from the store and shares
nothing with it. It can be inspected at `chrome://inspect`.

Always name the platform when calling Capacitor by hand (`npx cap sync
android`): `capacitor.config.ts` picks the id and the bundle by it.

## What differs from iOS

| Piece | Android |
|---|---|
| Build mode | `.env.android`: `VITE_NATIVE=true` and `VITE_NATIVE_PLATFORM=android` (`NATIVE_PLATFORM` in `src/platform/native.ts`) |
| Address of the page | `https://localhost` (iOS: `capacitor://localhost`). The free AI's proxy has to allow it, see below |
| Settings, statistics, saved game | the same plugins: `shared_prefs/ScopaAI.xml` and `files/scopa-data/` |
| API keys | `SecureStoragePlugin.java`: AES-GCM with a key in the Android Keystore |
| Moving to a new phone | Android's backup takes settings, statistics and the saved game along, never the API keys (`res/xml/data_extraction_rules.xml`, `backup_rules.xml`) |
| Back button | closes the dialog opened last (`src/platform/backButton.ts`, `useBackButton` in the dialogs), one step back in the online lobby, otherwise the app goes to the background with the game as it is. A new dialog needs the hook as well |
| Bars of the system | the page draws under them and pads with `env(safe-area-inset-*)`. A web view older than 140 cannot do that: there Capacitor keeps the page between the bars, on the green of the window (`res/values/styles.xml`) |
| Sounds | the website's MP3s as they are (`VITE_NATIVE_SOUND_FORMAT=mp3`), so the bundle can be built without a Mac |
| Language | the first of the player's languages that is English or Italian, or the one picked under App languages (Android 13+, `res/xml/locales_config.xml`) |
| Rating prompt | `ReviewPlugin.java`, Google Play's in-app review; same rules as on iOS (`src/platform/review.ts`). Google decides whether it appears, and it never does in a copy that is not from the store |
| Vibration | `VibrationPlugin.java`, the system's own touches: no permission, and none where the player has turned touch feedback off ([ios.md](ios.md#vibration) has the list) |
| The player's own music | `OtherAudioPlugin.java`: the table music is silent while another app plays ([ios.md](ios.md#the-players-own-music)) |
| Invite a friend | `InvitePlugin.java`: Android's share sheet |
| Menu of the icon | `src/main/iconMenu` (Android 8 and later; the build puts in the app's id), the same three entries and links as on iOS. They go through `ShortcutActivity`: Android clears the task such an entry opens in, and with `MainActivity` there the game on screen would start over |
| Themed icon | `drawable/ic_monochrome.xml`, the three cards as a shape (Android 13 and later, if the player has chosen themed icons) |
| On-device AI | none |
| Analytics | `platform: android`, as the first app. Only a release build on a real phone sends anything (`BuildInfoPlugin.java`, [analytics.md](analytics.md)) |
| Permissions | internet, and the state of the network: without that one the page believes to be online in airplane mode. Neither is asked for |
| Icon on the home screen | starts `LauncherActivity`, an alias of `MainActivity` in the manifest: the first app's name, so that icons already on home screens survive the update. Do not rename it |
| Android version | 7.0 or later (the first app: 5.0). Older phones keep the version they have |

The 3D table is in the app, as on iOS (`VITE_TABLE_3D=true` in `.env.android`;
`false` leaves it out). The app carries all opponents' voices, in Opus at
24 kbit/s instead of the website's MP3s at 48 (`VITE_NATIVE_VOICE_FORMAT=opus`):
4.6 MB instead of 9.4. The build makes them from the packs in the repository
(`scripts/build/nativeVoices.ts`), so there is nothing to do when a line is
recorded again, but it takes ffmpeg with libopus. The release APK is 14.5 MB
(2027-01-01); without the 3D table it was 8.5 MB.

## Invitations

`https://playscopa.net/join/…` and `https://playbriscola.com/join/…` open the
app (`AndroidManifest.xml`), `playscopa://join/CODE` too. Android asks both
sites for `/.well-known/assetlinks.json`, which names this id with the
certificate Google Play signs with. That was there for the first app and stays
as it is; copies that are not from the store fail the check, and their links
open in the browser. To try one there:

```bash
adb shell am start -a android.intent.action.VIEW -d playscopa://join/SCOPA-AB12
```

The first app opened every page of playscopa.net, this one only invitations.

An invitation counts once (`src/platform/openedLinks.ts`, [ios.md](ios.md),
Invitations and deep links): when the page is loaded again while the app runs,
as after the hand-over below, one that was answered stays answered, and one still
open stays open.
When Android starts an app again that it had closed in the background, it
repeats the first intent; `MainActivity.java` drops that one.

## What players had in the first app

The first app was playscopa.net in a browser, so its statistics, settings, API
keys and saved match are that browser's data for the site, which this app
cannot read. It has them brought over once:

1. After the update, on the first start with a connection, the app offers it.
   It knows from the first app's own file (`TrustedWebActivityLauncherPrefs`,
   which the update keeps) that there was one, and in which browser it ran. A new
   installation is never asked. After "Not now" a link stays in the footer of the
   start screens until it is done.
2. "Bring them over" opens `https://playscopa.net/move-to-app.html` in that
   browser, with a key made for this one time in the fragment of the address,
   which is not sent to the server (`PreviousAppPlugin.java`).
3. The page (`public/move-to-app.html`) lists what it found. Its button packs
   it, encrypts it with the key and opens `playscopa://import/…`, addressed to
   this app's package. It sends nothing over the network and deletes nothing.
4. The app decrypts it, puts it in place before the first screen is drawn
   (`src/platform/previousAppStart.ts`, `movedData.ts`) and says what came. Games
   are added to those played here meanwhile; a setting, key or match the player
   already has here is kept. An import nobody asked for
   in the last hour is ignored. If the browser had nothing, the link stays. It
   counts as done only when everything is on the disk: if a write fails (no
   space left), the app says that it did not work and offers it again. What has
   arrived already is not counted twice.

One hand-over carries about 5,000 games; of more, the newest come along and the
player is told. Online matches in progress are not moved.

The page must stay at that address as long as players may still update from the
first app, and keep sending version 1. The list of keys is in the page and in
`movedData.ts`; `scripts/build/moveToApp.test.ts` compares them and runs the
page's script.

To try the update from the first app, build with the store's id
(`sh android/gradle.sh assembleDebug -PstoreId`, after `npm run android:sync`)
and install it with `adb install -r` over a copy of the first app signed with
the same key.

## Release

1. Raise `versionCode` in `android/app/build.gradle` (the first app ended with 10, version 1.3).
2. `npm run android:release`. It needs `android/keystore.properties`
   (git-ignored) with `storeFile` and `keyAlias` of the upload key, asks for
   the password and does not store it.
3. Upload `android/app/build/outputs/bundle/release/app-release.aab` in the
   Play Console, first to the internal testing track.

Unlike the first app, which showed whatever was on the website, this one
changes only with a release.

## Before the first release

- Review the [opponent emblems](opponent-rights.md).
  The older Play app can pick up changes from the website before this release.
- **The free AI's proxy** allows the app's address since 2026-12-30:
  `https://localhost` in `ALLOWED_ORIGIN` of the `scopa-proxy` systemd unit
  (comma-separated). Whoever sets the server up again must keep it, or the
  Free AI fails in the app.
- **The page that hands over the players' data** has been on playscopa.net since
  2026-12-30, uploaded alone. If it changes, it has to be there again before the
  app that needs the change: with a deploy of the Scopa site, or as one file into
  the site's folder. `curl -s https://playscopa.net/move-to-app.html | shasum -a
  256` must match the local file (a missing page is answered with the game,
  status 200, so the status says nothing).
- **Play Console**: the data safety form, if the answers change, and a look at
  the internal testing copy on a real phone (invitation links, the rating
  prompt and Play's signature can only be checked there).
- **The privacy page** (`public/privacy.html`) says where API keys are kept on
  iPhone and iPad; add the Android app when it is out.

## Checked on 2026-12-30

On an emulator with Android 15, except where a real phone is named:

- Installed and first opened in airplane mode: both games start, and a full
  round of each was played by touch to its summary (Scopa on web view 124 and
  159, Briscola on 124).
- Web view 124 and 159 (older and newer than 140): bars, keyboard, a match in
  portrait; landscape on 159.
- The screen stays on while a match is watched, and only then.
- The hand-over from the first app, with Chrome 124 and 159 and data made up for
  it: a match in progress, 1,200 to 9,000 games, nothing at all, settings, two
  keys; the app closed by Android meanwhile; a match begun offline before; "Not
  now"; a link nobody asked for; a new installation. Those runs used a local copy
  of the page. The main path was repeated with the page on playscopa.net, through
  the site's service worker (release build, Chrome 124). A release build logs
  none of the data.
- With the 3D table switched on: the web view (124) decodes all 948 voice clips
  offline, each as long as its MP3 was, and Furbo spoke from them in a Scopa game
  at the 3D table. The emulator draws with software, so this says nothing about
  speed; its log had WebGL errors (`GL_INVALID_VALUE`, `glGenerateMipmap`). One of them,
  looked into on 2027-01-01, is the emulator's: it refuses a layered texture of
  6246 × 1 × 7, though its own limit is 8192.
- On a real phone, a Pixel 7 with Android 16 and web view 159: the 3D table is
  drawn 90 times a second. Its sound crackled, because it was computed only 2.7 ms
  ahead: 1,075 gaps in 326 s of a match. With the table's own connection
  (`docs/table3d.md`, Sound) there were none in the same match.
- For such a test: Chrome writes a large change to localStorage to disk late
  (1,200 games put in at once were lost when Chrome was stopped 15 seconds later,
  and there after 45). Data of ordinary size survived the same stop.
- The match is there after the app was killed; the back button; invitations
  from a cold and a warm start; the invitation link is copied.
- API keys: stored encrypted, survive a restart, a damaged one reads as absent.
- A release build installs over version 1.3 (10), both signed with a test key,
  and the icon keeps its name.
- The four AI providers accept requests from the app's address (preflight only,
  no key used).
- Both multiplayer servers accept the connection.

### Again on 2027-01-01, with the 3D table in the app

On the emulator with Android 15 and web view 159, a debug build:

- First opened in airplane mode: with 3D chosen the table is made on the start
  screen, and Scopa against Furbo is played at it. Briscola against Esperto too
  (with a network). Sol's ceramic figure is made without an error, but was not
  looked at: a match against the Free AI was not begun.
- Saving (`nativeStores.ts`): a match in 3D goes on after the app was killed. Put
  there by hand, as an app stopped while saving leaves them: only the new file (it
  takes its place), the old one and half a new one (the old one counts), only half
  a new one (no match, no error, and the half is gone).

### Vibration, invitation, icon menu (2027-01-01)

On the same emulator, which lists every vibration (`dumpsys vibrator_manager`)
but cannot say how one feels:

- A card of one's own gives a tap in Scopa (2D and 3D) and in Briscola (2D), the
  opponent's none; a scopa the strong one, a match won the small pattern.
  Turning the switch on gives a sample (that it stops them: `vibration.test.ts`).
- The icon menu opens each game and the lobby, from a closed app and a running
  one, without loading the page again; it asks first during a match and in a
  waiting room. The app id must be written into the menu (`src/main/iconMenu`):
  as a reference to a text Android took the number for the name.
- "Invite a friend" opens the share sheet; the themed icon on the home screen.

### Briscola's saved match, the player's own music (2027-01-01)

- A match of Briscola is on the table again after the phone has closed the app, in
  2D and in 3D, with the same cards, opponent and score.
- With sound playing in Chrome the table music stays silent; it begins some seconds
  after Chrome has let go of its player (about ten seconds after a pause), and
  again after each return without other sound. In the background the app has no
  player running any more.

Not tried: how the vibration feels, the ceramic figures on a real phone, the hand-over from another browser than Chrome, Android older than 15, a whole online match, a game
against a cloud AI, invitation links verified by the store's signature, the
rating prompt.
