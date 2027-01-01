# App Store release checklist (iOS app)

**Status: version 1.0.4 (build 10) released on 2026-11-09** (submitted
2026-11-08, approved and released automatically the next day; see "Version
1.0.4" below, which also lists two things left for the next version).
1.0.3 (build 9) was approved on 2026-11-08, 1.0.2 (build 8) released on
2026-10-27.
1.0.3 brought (see "Version 1.0.3" below): the Italian name,
subtitle and keywords, captioned screenshots in both languages, the
preview videos, and a lead on "no ads". The product page's "Languages"
line now reads "English and Italian" in every storefront checked (IT, US,
GB, DE; lookup API `languageCodesISO2A: ["EN","IT"]`), after 1.0 and
1.0.1 had read "English" only (see "Version 1.0.2" below). Version 1.0.1
(build 7) was released on 2026-10-06; version 1.0 (build 6) on 2026-09-29
(submitted 2026-09-19, one rejection on 2026-09-24 for OpenAI/GPT metadata
references on the China storefront, resolved by deselecting China
mainland). Store page: https://apps.apple.com/app/id6812582287

The packaged app is `ios/App` (Capacitor), bundle id `net.vvlabs.scopa`
(the company's id; not the prototype's `net.vovchenko.scopaai`, which the
free Personal Team had registered on 2026-09-13 — Apple keeps App IDs
unique across teams, so the paid team VV Labs LLC (Team ID 62L74J562X)
could not use it — and not the interim `net.vovchenko.scopa`, registered
under VV Labs on 2026-09-15 and never uploaded; the id is permanent once a
build has been uploaded),
display name "Scopa AI", both games inside (`docs/ios.md`). This page is the
release runbook: what the repository already carries, the steps that need
the Apple Developer account, and the listing content.

## Done in the repository (2026-09-15)

- `Info.plist`: `ITSAppUsesNonExemptEncryption = false` (HTTPS only, so no
  export-compliance questionnaire on each upload), `UIRequiredDeviceCapabilities`
  = `arm64` (App Store Connect flags the obsolete `armv7`), custom URL scheme
  `playscopa://`, all orientations, iPad multitasking allowed.
- `App.entitlements`: Associated Domains `applinks:playscopa.net`,
  `applinks:playbriscola.com` (Universal Links for invitations), wired through
  `CODE_SIGN_ENTITLEMENTS` in the project. Needs the **paid team**: the free
  Personal Team cannot sign this capability. `ios/Signing.local.xcconfig`
  (git-ignored) carries `DEVELOPMENT_TEAM = 62L74J562X` (VV Labs LLC).
- Universal Links are live: both domains serve
  `/.well-known/apple-app-site-association` as `application/json` for
  `62L74J562X.net.vvlabs.scopa` (`public/.well-known/`, Caddy `@aasa`
  rule on the VPS); Apple's CDN mirror at
  `https://app-site-association.cdn-apple.com/a/v1/playscopa.net` shows
  what devices will see (it re-fetches on its own schedule).
- `PrivacyInfo.xcprivacy`: no tracking; collected data = Product Interaction,
  Coarse Location, Performance Data (analytics, not linked to the user);
  required-reason APIs UserDefaults `CA92.1`, file timestamps `C617.1`.
- App icon: single 1024×1024 PNG without alpha (Xcode single-size icon).
  Launch screen: storyboard with the felt-green splash.
- Version `MARKETING_VERSION 1.0`, build `CURRENT_PROJECT_VERSION 1`
  (`ios/Signing.xcconfig`). Bump the build number for every upload.
- The free-AI proxy allows the app's origin (`capacitor://localhost`) — the
  systemd unit `scopa-proxy` on the VPS, `ALLOWED_ORIGIN` comma-separated.
- Phone layout: the game's top row (scoreboard, controls, opponent pile,
  token badge) fits at 440 / 402 / 375 / 360 pt with a cloud model playing;
  the opponent picker's selects leave room for their arrow.
- "Sign in with OpenRouter" is hidden in the app (its web view cannot be a
  callback target); pasted keys go to the Keychain.
- Screenshots at the required sizes, from the web build at device
  viewports: `local/appstore/screenshots/iphone-6.9` (1320×2868) and
  `ipad-13` (2064×2752) — chooser, Scopa start, Scopa game with AI
  reasoning, Briscola start, Briscola game with AI reasoning. Regenerate
  with the session's `store_shots.py` pattern (Playwright, OpenRouter mocked).
- AI data notice (App Review Guideline 5.1.2(i), sharing with third-party
  AI): `AIConsentModal` opens before the first game against the free AI or
  own-key opponent, in both games and in watch mode, naming what is sent
  (the game's cards, scores and moves, and no other data) and where
  (our proxy then Google for the free AI; straight to the chosen provider for
  a key). "Allow" is remembered through the storage seam
  (`src/ai/consent.ts`, key `ai-data-consent`); "Not now" seats a CPU
  opponent. Settings shows the answer and can show the notice again. The
  website shows the same notice. `public/privacy.html` describes both
  paths. CPU bots and Apple Intelligence need no notice.
- App Store build from the command line: `npm run ios:release`
  (`ios/release.sh` with `ios/ExportOptions.plist`) builds the web bundle,
  archives Release unsigned, stamps `App.entitlements` in with an ad-hoc
  signature and exports through Xcode's automatic distribution signing;
  `-- --upload` sends the build to App Store Connect instead. Verified
  2026-09-15: `ios/build-release/export/App.ipa` (1.0 (1), 10 MB) is signed
  "Apple Distribution: VV Labs LLC" with the store profile and carries the
  Associated Domains entitlement. Product → Archive in Xcode needs a
  registered device in the team (Xcode signs archives for development and
  re-signs them at export); the team has none and the App Store needs none.
  Manual distribution signing is not available either: the certificate is
  cloud-managed (no local private key) and the store profile Xcode-managed.

## Account-side steps (in order)

1. Done: the paid team (VV Labs LLC, `62L74J562X`) is signed in in Xcode
   and set in `ios/Signing.local.xcconfig`.
2. Done: Universal Links file live on both domains (see above).
3. **App Store Connect → My Apps → + → New App**: platform iOS only (iPad
   is part of iOS; Mac and Vision Pro availability are per-app settings
   later, not platforms here); Company Name (asked once, for the team's
   first app: the developer name shown under every app's title on the
   store, not changeable afterwards; the legal entity "VV Labs LLC" is
   shown separately as the seller) — `VV Labs`; name (below); primary
   language English (U.S.) (Italian is added as a localization of the
   version later); bundle id `net.vvlabs.scopa` (the export in
   `npm run ios:release` registers the App ID under VV Labs with the
   Associated Domains capability; Xcode labels it "XC net vvlabs scopa"
   in the menu — reload the page if it is missing); SKU `scopa-ai-ios`
   (internal, never shown, not changeable); User Access: Full Access.
4. **Build and upload**: bump `CURRENT_PROJECT_VERSION` in
   `ios/Signing.xcconfig` if this build number was uploaded before, then
   `npm run ios:release -- --upload` (the team must be signed in in Xcode;
   the upload goes through Xcode's account session). If that session has
   expired the export step fails with "exportArchive Failed to Use
   Accounts": sign in again in Xcode → Settings → Accounts, or give the
   script an App Store Connect API key (App Store Connect → Users and
   Access → Integrations → App Store Connect API → generate a key with the
   App Manager role, download the `.p8` once) in the git-ignored
   `ios/AppStoreConnect.local.env`: `ASC_KEY_PATH=/path/AuthKey_KEYID.p8`,
   `ASC_KEY_ID=KEYID`, `ASC_ISSUER_ID=<issuer uuid>`; xcodebuild then
   authenticates with the key instead of the session. Without
   `--upload` the build lands in `ios/build-release/export/App.ipa`, which
   the Transporter app can upload. The script archives *Release* (the
   analytics gate only enables sending in a Release build on a real
   device). Processing takes a few minutes; the build then appears under
   TestFlight and in the version's build picker. Done for 1.0 (1) on
   2026-09-15 ("Upload succeeded", straight from the archive with the
   export options switched to `destination = upload`);
   `CURRENT_PROJECT_VERSION` is already 2 for the next upload.
5. **TestFlight** first: an internal group ("Scopa testing", automatic
   distribution on, so every upload reaches it without Beta App Review;
   testers are App Store Connect users, invited by e-mail, and install
   through the TestFlight app). External testers (anyone with an e-mail
   or the public link) need Beta App Review once per version: TestFlight →
   Test Information (description, feedback e-mail, privacy policy URL)
   and the build's "What to Test" text, e.g.: "Play Scopa and Briscola
   against the CPU (Esperto), the free AI opponent and, if you have a key,
   an AI model. Check the notice before the first AI game, the reasoning
   bubble, online multiplayer with a friend (or against the website), and
   an invitation link from Notes. On iOS 26 devices try the Apple
   Intelligence opponent. Please report anything that looks wrong in the
   layout on your device, in English or Italian." For build 4 (2026-09-19)
   add: "New since build 3: links such as the privacy policy open inside
   the app (please try the one in the notice before an AI game), the
   opponent categories are CPU / AI (free) / Apple AI / AI (your key), the
   scoreboard shows short model names on phones, Briscola shows its quick
   rules on phones, and the default AI models changed (Gemini 3.8 Flash,
   GPT-5.6 Luna, Claude Sonnet 5)." Install on the iPad and an iPhone, play a CPU game,
   a free-AI game (proxy), an AI game with a pasted key, a multiplayer game
   against the website, and open a `https://playscopa.net/join/…` link from
   Notes (Universal Link) plus a `playscopa://join/…` link.
6. **App Privacy** (App Store Connect → App Privacy): "Yes, we collect data".
   - Product Interaction — Analytics — not linked to the user — not used for tracking
   - Coarse Location — Analytics — not linked — not used for tracking
   - Performance Data — Analytics — not linked — not used for tracking
   - No other types (API keys never leave the device except to the provider
     the user chose; the multiplayer nickname is transient game state).
   Privacy policy URL: `https://playscopa.net/privacy.html`.
7. **Age rating**: none of the questionnaire items apply (no gambling with
   money, no contests, no user-generated content beyond a nickname; the
   2025 questions on messaging/chat, social media features, unrestricted
   web access and advertising are all "no": multiplayer has a nickname and
   no chat) → 4+.
8. **Pricing**: free; availability all territories EXCEPT China mainland
   (review 2026-09-24, guideline 5 Legal: any metadata mention of OpenAI /
   GPT needs Chinese DST permits or the storefront deselected; Hong Kong
   and Macao are separate storefronts and stay); no in-app purchases.
9. **Trader status (EU Digital Services Act)**: App Store Connect →
   Business → Trader Status (Account Holder or Admin). Without it the app
   is not distributed in the EU, and App Store Connect shows the banner
   until it is answered. A company distributing apps counts as a trader:
   Apple verifies name, address, email and phone and shows them on the EU
   product page.
10. **Submit for review** with the notes below; expect questions about the
   BYOK keys (answer: the app never sells API access; users optionally
   bring a key from a provider they already pay).

## Listing copy (drafts)

- **Name** (30): `Scopa & Briscola AI` (the record's name since 2026-09-15;
  both game names in the strongest search field; changeable with a later
  version, unlike the SKU and the Company Name). The home-screen label
  stays "Scopa AI" (`CFBundleDisplayName`).
- **Subtitle** (30): `Classic Italian card games` (26; changed 2026-09-19 from `Italian card games vs AI`: most players use the CPU bots and the name already says AI)
- **Promotional text** (170): `Play Scopa and Briscola against smart CPU
  opponents, your own AI models (GPT, Claude, Gemini, OpenRouter) or friends
  online. Offline, ad-free, with six traditional decks.`
- **Description** (4000 max; 3626 characters; the user's 2026-09-19 edit of the Play Store text, proofread):

```text
Scopa & Briscola AI brings two beloved Italian card games to your iPhone and iPad with smart opponents, beautiful authentic card decks, and modern analysis tools.

CLASSIC GAMEPLAY
Scopa: capture cards from the table by matching values or combining cards that sum to your played card. Score points for most cards, most coins, the precious Sette Bello (7 of Coins), the best Primiera, and every Scopa (a capture that clears the table).
Briscola: the trick-taking game with a trump suit. Win tricks with the highest card of the suit led or with a trump. Aces and 3s are worth the most, and whoever collects more than 60 of the 120 points wins the round. Play a single round or a best-of match.

MULTIPLE OPPONENTS
• Three CPU levels in each game: the playful Scimmietta, the crafty Furbo, and Esperto, an advanced bot (Monte Carlo tree search in Scopa, look-ahead search over sampled hands in Briscola)
• Free AI opponent (Google Gemini): no API key needed, a few games per day
• AI models with your own API key: Google Gemini, OpenAI GPT, Anthropic Claude, or hundreds of models through OpenRouter, with token usage and the estimated cost of every game shown as you play
• Apple Intelligence: an offline, on-device opponent on supported iPhone and iPad models
• Online multiplayer: play a friend via a room code or an invitation link, with an optional turn timer
• Watch mode: sit back and let two bots or AIs battle it out

GAME ANALYSIS — LEARN AS YOU PLAY
• Live expected-margin estimate: your projected point advantage for the round, computed by Esperto self-play simulation
• Per-card analysis: see the expected margin under each card in your hand — and, in Scopa, for every capture option — then compare your instinct with the engine's pick and sharpen your game hand after hand
• Curious how the AI thinks? Open its reasoning after every move

AUTHENTIC CARD DECKS
Choose from six beautiful regional Italian deck designs (Napoletane, Piacentine, Siciliane, Sarde, Bergamasche, Romagnole).
Plus two table styles: classic green felt or a homey tablecloth.

FEATURES
• No account, no sign-in — just open and play
• Clean, intuitive touch controls with drag-and-drop
• Per-opponent statistics and game history
• Available in English and Italian
• Adjustable text size for comfortable reading
• Sound effects
• Works offline against CPU opponents and Apple Intelligence
• No ads, no in-app purchases
• Dark theme optimized for comfortable play

HOW TO PLAY SCOPA
1. Each player receives 3 cards, and 4 cards go on the table
2. On your turn, play one card from your hand
3. Capture table cards that match your card's value, or cards that sum to it
4. Clear the table for a "Scopa" bonus point
5. Score points at the end for cards, coins, Sette Bello, and Primiera

HOW TO PLAY BRISCOLA
1. Each player receives 3 cards. The next card is turned face up and its suit is the trump (briscola)
2. The leader plays a card and the opponent answers with any card
3. A trump beats any other suit. Otherwise, the higher card of the suit led wins the trick
4. The winner draws first, then leads the next trick
5. Count your points: Ace 11, Three 10, King 4, Knight 3, Knave 2. Whoever gets more than 60 wins the round

Scopa and Briscola have been enjoyed in Italy for centuries. Now experience these timeless classics with modern AI opponents that provide a challenging and fun experience for players of all skill levels.

Perfect for quick games on the go or longer sessions at home. Whether you're learning the games for the first time or you're a seasoned player, Scopa & Briscola AI offers the authentic Italian card game experience.
```

- **Keywords** (100): `carte,napoletane,siciliane,gioco,online,multiplayer,offline,gpt,claude,gemini,trick,settebello` (94 chars; no spaces, and none of the words
  already in the name "Scopa & Briscola AI" or the subtitle "Italian card
  games vs AI", which Apple indexes on their own)
- **Support URL**: `https://playscopa.net/support.html` (public/support.html, added 2026-09-19:
  contact email, GitHub issues + repo, four FAQ entries; served by both domains; the
  GitHub issues page was the fallback before it existed)
- **Marketing URL**: `https://playscopa.net`
- **Copyright**: `2026 VV Labs LLC`
- **Category**: Games → Card (secondary: Games → Board)
- **What's New** (1.0): `First release: Scopa and Briscola with CPU, AI and online opponents.`

## Review notes (paste into "Notes" for App Review)

App Review Information also needs a contact (name, phone, e-mail) and
has "Sign-in required" unchecked: the app has no accounts. Apple expects
working credentials for any feature a reviewer cannot exercise otherwise
(guideline 2.1). The app has four key fields, each a separate code path
(Gemini, OpenAI and Claude call their vendor directly; OpenRouter is its
own provider), so the notes carry one test key per field, each capped:
Google AI Studio key from a separate *paid* project (the free tier allows
20 requests a day for the Flash models, less than one game; cap the
project by lowering its daily request quota in Cloud Console, the
prepaid balance is the outer ceiling), OpenAI key (project with a monthly
budget on a prepaid account), Anthropic key (workspace spend limit),
OpenRouter key (credit limit set on the key). A review game costs cents.
Delete all four after the review.

> Scopa & Briscola AI is a card game with no account, no purchases and no ads. Everything except the online opponents works offline. Sign-in is not required anywhere.
>
> How to test:
> - CPU opponents (offline): any game against Scimmietta, Furbo or Esperto, in Scopa or Briscola.
> - "AI (free)" category: the "Gemini 3 Flash Preview" entry uses our own Gemini proxy, no key needed, with an allowance of 3 games per day per device and a shared daily cap for all players. Before the first game against any AI service the app shows a data notice and asks for permission (guideline 5.1.2(i)); only the current game's cards, scores and moves are sent, and no other data.
> - "AI (your key)" category: users paste their own API key from OpenAI, Anthropic, Google or OpenRouter in Settings. The app never sells or resells API access; the key stays in the device's Keychain and is sent only to that provider. Test keys for the review, each with a small spending cap and valid during the review, to paste in Settings → API keys:
>   OpenRouter: sk-or-v1-XXXX
>   Google Gemini: AIzaXXXX
>   OpenAI: sk-XXXX
>   Anthropic Claude: sk-ant-XXXX
>   Each unlocks the "AI (your key)" category for that provider; the OpenRouter key also lists its models.
> - Apple Intelligence: an on-device opponent that appears only on devices with iOS 26 and Apple Intelligence enabled; it needs no key and sends nothing.
> - Online multiplayer needs a second player. The app and the website share the same game servers, so one reviewer can play both sides: tap Multiplayer in the app to create a room, then join that room as the second player either from the app on another device (open the invitation link, or enter the room code) or from any browser at https://playscopa.net (https://playbriscola.com for a Briscola room) via Multiplayer → Join.
>
> Privacy policy: https://playscopa.net/privacy.html
> Support: https://playscopa.net/support.html

## Marketing after release (Apple's marketing guidelines)

Source: https://developer.apple.com/app-store/marketing/guidelines/ (read
2026-09-29). What applies here:

- **Badge**: only Apple's artwork, unmodified (no recolouring, angle,
  animation), the black badge, at least 40px tall on screen with clear
  space of a quarter of its height, one per layout, subordinate to the
  content. "App Store" is never translated; Apple provides the localized
  "Download on the" badges. The two files in `public/badges/`
  (`app-store-badge-en.svg`, `app-store-badge-it.svg`) were downloaded
  2026-10-01 from Apple's marketing toolbox
  (`toolbox.marketingtools.apple.com/api/v2/badges/download-on-the-app-store/black/<locale>`)
  and are self-hosted so the page makes no request to Apple.
- **On the site**: `StoreBadges` (`src/components/UI/StoreBadges.tsx`,
  until 2026-11-07 `AppStoreBadge`) under the quick rules of both start
  screens: Apple's badge linking to `APP_STORE_URL` and, since 2026-11-07,
  Google's "Get it on Google Play" badge (`public/badges/google-play-badge-
  {en,it}.png`, from Google's badge generator, unmodified) linking to
  `GOOGLE_PLAY_URL` (`src/platform/links.ts`, package `net.vovchenko.scopaai`),
  with each store's credit line in the footer (`StoreCredits`).
  `showsAppStoreBadge()` hides Apple's badge inside the app and on Android;
  `showsGooglePlayBadge()` hides Google's inside the app, for iPhone and
  iPad visitors, and when the page runs as an installed app (display-mode
  standalone: the Play Store app itself, a home-screen PWA). `index.html` carries the Smart App Banner tag
  (`apple-itunes-app`, app id 6812582287), which Safari on iPhone and iPad
  turns into Apple's own banner. The support page links the store too.
- **Wording**: "available on the App Store", "Scopa & Briscola AI for
  iPhone and iPad"; never "iPhone app", "Apple App Store", "at the App
  Store". Credit line once per page with Apple marks: "App Store is a
  trademark of Apple Inc., registered in the U.S. and other countries."
- **Images and video**: device frames only from Apple's design resources,
  latest devices, never the Home Screen; a clip with cut waiting time needs
  a "sequences shortened" note.
- **Next levers**: a Featuring Nomination in App Store Connect (not done;
  angles: the on-device Apple Intelligence opponent, Italian localization).
  The Italian product page and the native rating prompt come with version
  1.0.1 (below; the prompt's rules are in `docs/ios.md`, "Rating prompt").

## Version 1.0.1 (prepared 2026-10-01)

What the build changes for players (`ios/Signing.xcconfig`: version 1.0.1,
build 7):

- With an Italian interface the cloud AI opponents write their reasoning
  in Italian (free Gemini, Gemini, GPT, Claude, OpenRouter). Checked with
  the free Gemini through the proxy: both games answered in Italian with
  Italian card names. The on-device model stays English.
- The remaining English texts of the Italian interface are translated
  (the capture row, watch-mode Pause/Resume, the multiplayer turn timer,
  Briscola's reconnect screen and round history, the empty table).
- The bundle declares English and Italian (`CFBundleLocalizations`), and
  the app starts in the language iOS picks from the device's language list
  (`docs/ios.md`, "Language"). Version 1.0 already started in Italian on a
  phone whose FIRST language is Italian; the change covers phones with
  another first language and Italian ahead of English. (The declaration was
  expected to make the store page list both languages as well. It did not:
  the store reads the `*.lproj` folders, see "Version 1.0.2".)
- The rating prompt after a won game (`docs/ios.md`, "Rating prompt").

Steps in App Store Connect:

1. The + next to "iOS App" → version 1.0.1.
2. Build and upload build 7: `npm run ios:release`, then
   `open ios/build-release/App.xcarchive` and Distribute App in the
   Organizer (the command-line upload still fails on Xcode's expired
   session, see above).
3. On the 1.0.1 page, English (U.S.): fill "What's New" (below) and select
   build 7.
4. Language menu at the top right → add Italian, fill the Italian fields
   and upload the Italian screenshots (below). Name and subtitle are per
   language under App Information.
5. Add for Review → Submit to App Review.

**What's New, English**:

```text
Better Italian support: AI opponents now explain their moves in the app's language, and the interface is fully translated.
Small fixes.
```

**What's New, Italian**:

```text
• Gli avversari IA ora spiegano le loro mosse in italiano.
• Traduzione dell'interfaccia completata.
• Piccole correzioni.
```

**Italian screenshots**: `local/appstore/screenshots-it/` (git-ignored),
the same seven views and four sizes as the English set
(`iphone-6.9` 1320×2868, `iphone-6.5` 1284×2778, `ipad-13` 2064×2752,
`ipad-12.9` 2048×2732), with the Italian interface and Italian reasoning.
Rendered like the English set: the web build at device viewports, the
model mocked, the website's App Store badge hidden (the app has none).
To regenerate: start the dev server, then
`caffeinate -i python3 local/appstore/shots_it.py` (Playwright; the start
and reasoning views plus scored board candidates from scripted games land
in `local/appstore/store-it/`) and `python3 local/appstore/assemble_it.py
local/appstore/screenshots-it <device>:<game>=<board file> …` to pick the
boards and derive the two smaller sizes. No source edits while it runs:
a hot reload resets the games. `local/appstore/screenshots-it-overview-*.png`
are contact sheets for a quick look, not for upload.

## Italian localization of the product page (drafted 2026-10-01)

How: localizable metadata of a RELEASED version is locked (only the
promotional text stays editable), so Italian ships with the next version
(1.0.1, above): on its page use the language menu at the top right
(English (U.S.)) → add Italian, and fill the fields below; name and
subtitle are per language under App Information. Screenshots are optional
per language (the English set is used when a language has none). The
store's "Languages" line comes from the language folders (`*.lproj`) in
the bundle, not from `CFBundleLocalizations`: build 7 declared English and
Italian there and the store kept saying "English" in every storefront
(fixed in build 8, see "Version 1.0.2").

- **Name (30)**: `Scopa & Briscola AI` (19)
- **Subtitle (30)**: `Giochi di carte italiani` (24) — **never reached the
  store**: on 2026-11-07 the Italian product page still showed the English
  subtitle "Classic Italian card games" (the page shows Italian subtitles
  where they exist: WhatsApp's and Scopa Più's do), so the Italian subtitle
  under App Information is empty; the Italian keywords probably are too
  (see "Version 1.0.3").
- **Promotional text (170)**: `Gioca a Scopa e Briscola contro la CPU, i tuoi modelli IA (GPT, Claude, Gemini, OpenRouter) o gli amici online. Offline, senza pubblicità, con sei mazzi tradizionali.` (166)
- **Keywords (100)**: `napoletane,siciliane,piacentine,sarde,gratis,online,multigiocatore,offline,settebello,primiera,gpt` (98; no words from the name or the subtitle)
- **What's New (4000)**: the 1.0.1 text above
- **Description** (3847 characters):

```text
Scopa & Briscola AI porta su iPhone e iPad due dei giochi di carte italiani più amati, con avversari intelligenti, mazzi regionali autentici e strumenti di analisi moderni.

IL GIOCO CLASSICO
Scopa: prendi le carte dal tavolo con una carta dello stesso valore, oppure più carte la cui somma è pari al valore della tua. Si fanno punti con le carte, i denari, il Sette Bello (7 di denari), la primiera e ogni scopa (una presa che ripulisce il tavolo).
Briscola: il gioco di prese con un seme di briscola. La presa va alla carta più alta del seme giocato per primo o alla briscola. Asso e 3 sono le carte che valgono di più, e chi supera 60 dei 120 punti vince la mano. Si gioca una mano secca o al meglio di più mani.

TANTI AVVERSARI
• Tre livelli di CPU in ogni gioco: la giocosa Scimmietta, l'astuto Furbo ed Esperto, un bot avanzato (ricerca Monte Carlo ad albero nella Scopa, ricerca in avanti su mani campionate nella Briscola)
• Avversario IA gratuito (Google Gemini): senza chiave API, alcune partite al giorno
• Modelli IA con la tua chiave API: Google Gemini, OpenAI GPT, Anthropic Claude o centinaia di modelli tramite OpenRouter, con i token usati e il costo stimato di ogni partita mostrati mentre giochi
• Apple Intelligence: un avversario che gira sul dispositivo, anche offline, sui modelli di iPhone e iPad compatibili
• Multigiocatore online: gioca con un amico tramite un codice partita o un link di invito, con timer del turno opzionale
• Modalità Osserva: mettiti comodo e guarda due bot o due IA sfidarsi

ANALISI DELLA PARTITA — IMPARA GIOCANDO
• Stima in tempo reale del margine atteso: il tuo vantaggio previsto in punti per la mano, calcolato simulando partite di Esperto contro sé stesso
• Analisi carta per carta: vedi il margine atteso sotto ogni carta della tua mano — e, nella Scopa, per ogni presa possibile — poi confronta il tuo istinto con la scelta del motore e migliora mano dopo mano
• Vuoi sapere come ragiona l'IA? Apri il suo ragionamento dopo ogni mossa

MAZZI AUTENTICI
Scegli tra sei splendidi mazzi regionali italiani (Napoletane, Piacentine, Siciliane, Sarde, Bergamasche, Romagnole).
E due stili di tavolo: il classico panno verde o una tovaglia di casa.

CARATTERISTICHE
• Nessun account e nessun accesso: apri e gioca
• Controlli touch semplici e intuitivi, con trascinamento delle carte
• Statistiche per avversario e cronologia delle partite
• Disponibile in italiano e in inglese
• Dimensione del testo regolabile
• Effetti sonori
• Funziona offline contro gli avversari CPU e Apple Intelligence
• Nessuna pubblicità, nessun acquisto in-app
• Tema scuro pensato per giocare comodamente

COME SI GIOCA A SCOPA
1. Ogni giocatore riceve 3 carte e 4 carte vanno sul tavolo
2. Al tuo turno giochi una carta della tua mano
3. Prendi le carte del tavolo con lo stesso valore della tua, oppure quelle la cui somma è pari
4. Ripulisci il tavolo per un punto di "Scopa"
5. A fine mano si contano i punti per carte, denari, Sette Bello e primiera

COME SI GIOCA A BRISCOLA
1. Ogni giocatore riceve 3 carte. La carta successiva viene scoperta e il suo seme è la briscola
2. Il primo di mano gioca una carta e l'avversario risponde con una carta qualsiasi
3. La briscola batte ogni altro seme. Altrimenti vince la carta più alta del seme giocato per primo
4. Chi vince la presa pesca per primo e apre la presa successiva
5. Conta i punti: Asso 11, Tre 10, Re 4, Cavallo 3, Fante 2. Chi supera i 60 vince la mano

Scopa e Briscola si giocano in Italia da secoli. Ora puoi vivere questi classici senza tempo con avversari IA moderni, per un'esperienza divertente e impegnativa a ogni livello di gioco.

Perfetto per una partita veloce fuori casa o per sessioni più lunghe sul divano. Che tu stia imparando o sia un giocatore esperto, Scopa & Briscola AI offre l'autentica esperienza dei giochi di carte italiani.
```

## Version 1.0.2 (prepared 2026-10-26)

Why: on 2026-10-26, three weeks after 1.0.1 went live, the product page's
"Languages" line still read "English" in every storefront checked (Italy,
US, UK, Germany; the lookup API agreed, `languageCodesISO2A: ["EN"]`),
although build 7 declares English and Italian in `CFBundleLocalizations`.
The store derives that line from the language folders (`*.lproj`) inside
the app bundle, and the bundle had only `Base.lproj` (the two storyboards):
the interface is localized in the web bundle, so Xcode never had a reason
to create language folders. `CFBundleLocalizations` is for "the
localizations handled manually by your app" (all Apple's documentation
says about it) and does what `docs/ios.md`, "Language" describes: iOS
picks the app's language from the device's list. The store ignores it. An
Italian player who reads "Lingue: Inglese" skips the app, hence a version
for this alone. (Sources: Apple Developer Forums threads 836440 and
811804; mixable.blog, "Why does the iOS App Store show more languages than
my app supports?")

What build 8 changes (`ios/Signing.xcconfig`: version 1.0.2, build 8):

- `ios/App/App/en.lproj/InfoPlist.strings` and `it.lproj/InfoPlist.strings`
  (each sets `CFBundleDisplayName` to the same "Scopa AI"; the folders are
  the point), registered in the Xcode project as the variant group
  `InfoPlist.strings` in the Resources phase, and `it` added to the
  project's `knownRegions`. `CFBundleLocalizations` stays: it drives the
  start language.
- Web bundle: the working tree of 2026-10-26, which is the committed code
  (`6e51dc3`) plus the layout work of 2026-10-04: the analysis panel in a
  `GameLayout` slot under the hand with a measured fit, the deck side chosen
  by room, and the two patches from `local/layout-fix/patches/` applied on
  2026-10-26 (`tablecloth-numbers.patch`: the per-card numbers on dark pills
  on the tablecloth; `phone-landscape.patch`: the phone landscape layout for
  every iPhone held sideways, up to 960px wide). `docs/architecture.md`
  describes them ("Analysis panel placement", "Phone landscape layout"). The
  preview videos were filmed with this layout. A first build 8 without the
  layout work was made earlier the same day and discarded.

Build: archived and exported on 2026-10-26 (14:05) with
`npm run ios:release` (no upload): `ios/build-release/App.xcarchive` and
`ios/build-release/export/App.ipa` (10.6 MB, signed "Apple Distribution:
VV Labs LLC"), build log without warnings. Verified: the archive's
`App.app` and the `.ipa`'s `Payload/App.app` both contain
`en.lproj/InfoPlist.strings` and `it.lproj/InfoPlist.strings` next to
`Base.lproj` (the compiled strings hold the display name);
`CFBundleShortVersionString` 1.0.2, `CFBundleVersion` 8,
`CFBundleLocalizations` en + it. The bundled web code carries the layout
work: the stylesheet has the tablecloth pill variable (`--card-note-bg`),
the phone landscape query (`max-width:960px`, 10 rules) and the panel's
`data-fit` selectors (39), and `index.html` has the 960px desktop-site
limit. Checks before the build: 561 tests pass (59 files), ESLint 0 errors
in the sources (its one error is in `local/apppreview/App.app`, a copy of
the built app that `eslint .` walks into because `local/` is not in the
ignore list; 22 old warnings).

What's New (EN, 4000; kept short on purpose, the languages fix is a
store matter players never see):

```text
Better layout on phones held sideways, clearer analysis numbers, small fixes.
```

What's New (IT):

```text
Layout migliore sui telefoni in orizzontale, numeri dell'analisi più leggibili, piccole correzioni.
```

App Store Connect steps:

1. Upload build 8: Xcode → Window → Organizer → the archive
   `ios/build-release/App.xcarchive` → Distribute App → App Store Connect
   (or `npm run ios:release -- --upload --no-sync` with an API key in
   `ios/AppStoreConnect.local.env`, see `ios/release.sh`).
2. BEFORE submitting, check the languages the store will show: App Store
   Connect → TestFlight → iOS Builds → the processed build → "Store
   Information" → Localizations. Done 2026-10-26 for build 8: "English,
   Italian" (uploaded from the Organizer the same afternoon). Build 7
   would have shown "English" there; this is where to look for every
   future build.
3. App Store → iOS App → "+" → 1.0.2, select build 8, paste What's New in
   English and Italian. The description, keywords and URLs carry over;
   the PROMOTIONAL TEXT does not: App Store Connect leaves it empty on
   every new version (seen on 1.0.2), so paste it again in both languages
   (English under "Listing copy", Italian under "Italian localization")
   or the store shows none once the version is live. It stays editable
   after release without a new submission.
4. Add the preview videos to the iPhone 6.9" media of each language:
   `local/apppreview/out/app-preview-iphone-6.9.mp4` (English) and
   `app-preview-iphone-6.9-it.mp4` (Italian); the README there has the
   specifications and what is on screen. NOT DONE for 1.0.2: the live
   product pages of 2026-10-27 (US and IT) show screenshots only, no
   video. Media of a released version are locked, so the previews need
   either the next version (1.0.3, any build) or a Product Page
   Optimization treatment carrying them, applied to the default page:
   sidebar → Growth & Marketing → Product Page Optimization → new test
   with one treatment, localizations English (U.S.) + Italian → in the
   treatment, device tab "iPhone with Dynamic Island (medium display)"
   (the slot that takes 886 x 1920; the other sizes scale from it), drag
   the English preview in front of the screenshots, switch the language
   menu to Italian and add the Italian one → Start Test (App Review
   approves the treatment) → once running, "Apply Treatment to Current
   Product Page": permanent, stops the test, no new version needed (Apple's
   help, "Apply a test treatment to your product page").
5. App Review Information: the Notes carry over from the previous
   version with their dated lines on top. Replace those lines (Sept 24,
   Oct 2) with one for this version:

   ```text
   Oct 26 (1.0.2): layout improvements (phones held sideways, the analysis panel) and the app bundle now carries English and Italian localization folders so the store lists both languages. No new features, permissions or data use.
   ```

   Then check the four test API keys in the notes: they are deleted after
   each review ("Review notes" above), so the carried-over notes may list
   dead keys, and a reviewer who tries one gets an error (guideline 2.1
   rejection risk). Either paste freshly issued capped keys or remove the
   key lines and keep the sentence that the "AI (free)" category needs no
   key.
6. Version release: "Automatically release this version". Submit for
   review (1.0.1 took two days).
7. After release, check the product page's "Languages" line, or
   `curl -s 'https://itunes.apple.com/lookup?id=6812582287&country=it'`
   for `languageCodesISO2A`. Done 2026-10-27, a few hours after the
   release at 01:31 UTC: `["EN","IT"]` in IT, US, GB and DE; the pages
   read "Italiano e Inglese" / "English and Italian"; promotional text and
   What's New present in both languages.

## Version 1.0.3 (prepared 2026-11-07)

**Why.** Three things the 1.0.2 page still gets wrong in Italy, found on
2026-11-07 while checking a visibility review:

1. The Italian subtitle is not set: the Italian page shows the English
   "Classic Italian card games" (localized subtitles do show on that page,
   WhatsApp's and Scopa Più's among them). The Italian keywords look unset
   too: in Apple's search API no word that is only on the Italian list
   (`primiera`, 8 results; `piacentine`, 15; `multigiocatore`; `sarde`, 0)
   ever returns the app, while words only on the English list do
   ("scopa claude" 1st of 2, "scopa trick" 5th of 13). Both fields change
   only with a new version.
2. The first three screenshots are dark, carry no caption, and open with the
   opponent picker (token prices included) and two reasoning pop-ups over a
   dimmed board. The three top rivals open with a bright table, big cards
   and a slogan.
3. The preview videos never shipped (`local/apppreview/out/`), and "no
   ads" — the top complaint about rivals: 129 of 396 recent Italian reviews
   at three stars or below across 11 Scopa apps mention ads — appears only
   in the promotional text and the description, which search ignores.

**Check first in App Store Connect (five minutes).** App Information →
Localizable Information → Italian: Name and Subtitle (expected: Subtitle
empty). App Store → 1.0.2 → Italian → Keywords (expected: empty, or not
the drafted list). The promotional text is editable without a version:
paste the two texts below right away.

**Metadata, Italian** (Name and Subtitle under App Information, the rest on
the version page):

- **Name (30)**: `Scopa e Briscola: Carte Online` (30; the name is the
  strongest search field — "carte online" and "scopa online" are what
  people type, "AI" only helps for "scopa ai", which already ranks 2nd)
- **Subtitle (30)**: `Offline e senza pubblicità` (26; alternative, as a
  sentence: `Gioca a carte senza pubblicità`, 30, but it repeats "carte")
- **Keywords (100)**: `napoletane,siciliane,piacentine,sarde,gratis,multigiocatore,settebello,primiera,giochi,italiane` (95; "online" and "carte" moved into
  the name, "offline" into the subtitle, "gpt" dropped since the English
  list is indexed in Italy too; "gratis" stays in the keywords only — a price
  word in a name, subtitle or screenshot is a 2.3.7 rejection)
- **Promotional text (170)**: `Senza pubblicità e senza account. Gioca a Scopa e Briscola contro la CPU, i tuoi modelli IA (GPT, Claude, Gemini, OpenRouter) o gli amici online, anche offline.` (160)
- **What's New**: `Piccole correzioni.` (replace with the real changes if
  build 9 carries any)

**Metadata, English:**

- **Name**: unchanged, `Scopa & Briscola AI`
- **Subtitle (30)**: `Italian card games, no ads` (26; was `Classic Italian
  card games`)
- **Keywords**: unchanged
- **Promotional text (170)**: `No ads, no account. Play Scopa and Briscola against smart CPU bots, your own AI models (GPT, Claude, Gemini, OpenRouter) or friends online. Works offline too.` (158)
- **What's New**: `Small fixes.`

The home-screen name stays "Scopa AI" (`CFBundleDisplayName`); the Italian
name shows wherever the device language is Italian, in every storefront.

**Screenshots (both languages; iPhone 6.9" and iPad 13" rendered, the
other sizes derived).** `local/appstore/shots.py <en|it>` captures the raw views
from the dev server (`npm run dev`, localhost:5173) at the device viewports
with OpenRouter mocked (the mock writes its reasoning in the interface
language); `local/appstore/compose.py <en|it>` sets each view on a felt
background under a caption (San Francisco, drawn by a headless browser) and
writes `local/appstore/screenshots-1.0.3/<lang>/<device>/`, with a contact
sheet per device. The iPhone slot of App Store Connect is now called
"iPhone with Dynamic Island (medium display)" and takes only the 6.1"/6.3"
sizes (1179 × 2556, 1206 × 2622; the 1320 × 2868 files of the former 6.9"
slot fail with "File dimensions are invalid"), so compose.py derives
`iphone-6.3` (1206 × 2622) from the 6.9" render by scaling, a 1 px crop
(`compose.py <lang> derive` rebuilds the derived sizes without rendering).
Eight per device, upload in file order:

| File | View | Caption EN | Caption IT |
|---|---|---|---|
| 01-no-ads | Scopa board mid-game | No ads. No account. / Just open and play | Senza pubblicità. Senza account. / Apri e gioca |
| 02-decks | the six decks (king of coins + knight of cups of each, from `public/cards/`) | Six regional decks | Sei mazzi regionali |
| 03-opponents | Scopa start screen, opponent picker | CPU bots or AI models / GPT, Claude, Gemini, Apple Intelligence | CPU o modelli IA / GPT, Claude, Gemini, Apple Intelligence |
| 04-ai-reasoning | Scopa reasoning pop-up | The AI explains its move / After every play | L'IA spiega la sua mossa / Dopo ogni giocata |
| 05-analysis | Scopa board with the win-odds panel and per-card numbers | Live odds for every card / Learn as you play | Le probabilità di ogni carta / Impara giocando |
| 06-briscola | Briscola board | Play Briscola too / Single round or best-of match | Gioca anche a Briscola / Mano secca o al meglio di tre |
| 07-briscola-reasoning | Briscola reasoning pop-up | Learn from every move / Reasoning in plain words | Impara da ogni mossa / Il ragionamento in parole semplici |
| 08-offline | Choose-a-game screen | Works offline / Online with friends too | Funziona anche offline / E online con gli amici |

**Preview videos**: `local/apppreview/out/app-preview-iphone-6.9.mp4` (EN)
and `app-preview-iphone-6.9-it.mp4` (IT), 886×1920, 29 s; upload each under
its language with the device "iPhone with Dynamic Island (medium display)"
(that size covers every Dynamic Island model).

**Build 9** (uploaded 2026-11-07 20:23): `ios/Signing.xcconfig` at
`MARKETING_VERSION = 1.0.3`, `CURRENT_PROJECT_VERSION = 9` (ed1c10c);
`npm run ios:release` archived `ios/build-release/App.xcarchive` = 1.0.3 (9),
`net.vvlabs.scopa`, en.lproj + it.lproj, the current web bundle (the app's
only change since build 8 is the store-badge code, hidden in the app, so
What's New stays generic). The first export failed with `exportArchive
Unable to process request - PLA Update available` / `No signing certificate
"iOS Distribution" found`: Apple's Program License Agreement of 2026-10-29
(LYL262) was pending, and the developer portal refuses cloud-signing requests
until the Account Holder accepts it at https://developer.apple.com/account.
Accepted the same evening (its one substantive change: the prohibited-conduct
list of Section 3.2(e) grew from two to seven items, all consistent with the
app's disclosures); `npm run ios:release -- --no-sync --upload` then went
through ("Upload succeeded", processing). Pre-submission check once
processed: TestFlight → iOS Builds → 1.0.3 (9) → Store Information →
Localizations must read "English, Italian". A version with new metadata
needs a build even without code changes.

**Website (committed 013e41f and deployed to both sites 2026-11-07).** Google's
"Get it on Google Play" badge next to the App Store badge on both start
screens (`src/components/UI/StoreBadges.tsx`, `public/badges/google-play-
badge-{en,it}.png` from Google's badge generator, unmodified), linking to
the Android app `net.vovchenko.scopaai` (500+ installs on Google Play as of
2026-11-07; Android is 62% of Italian phones, StatCounter October 2026).
Shown to Android and desktop visitors, hidden for iPhone and iPad visitors,
inside the iOS app, and when the page runs as an installed app (the Play
Store app itself, a home-screen PWA); Google's trademark line joins
Apple's in the footer. Redeploy with `sh local/contabo.sh`.

**Header and Search Results asset (prepared 2026-11-07, not submitted
with 1.0.3).** App Store Connect's new optional creative assets (shown on
iOS 27 / iPadOS 27 and later): a wide image at the top of the product page
and the image on the app's card in search results. They are reviewed by
Apple but can be submitted on their own through the Asset Library at any
time, so they wait until after the 1.0.3 release rather than holding it up.
`local/appstore/header.py <en|it|all>` renders one universal 16:9 PNG per
language, `local/appstore/creative-1.0.3/<lang>/header-5244x2950.png`
(RGB, no alpha, exactly 5244 × 2950; Apple crops it to the 21:9 header
band and the 3:2 search card), in the look of the screenshot set: the
"Scopa & Briscola" / "Scopa e Briscola" headline, the gold lines "No ads.
No account. Just play." / "Senza pubblicità. Senza account. Apri e gioca."
and a fan of three large cards on warm card paper (the siciliane king of
coins from the scans in `local/siciliane/cards`, the napoletane 7 of coins
and knight of cups from the vector sources in `local/napoletane/`), all
inside the central 84% × 76% that both crops share; the two languages
differ only in the text. Next to it, `header-21x9-preview.png` (3840 ×
1646) and `search-3x2-preview.png` (3840 × 2560) show the crops at the
dedicated header and search-results sizes, so they could be uploaded as
separate assets instead, `safe-area-check.png` draws both crop frames and
`thumb-*-400.png` check the phone-scale legibility. Rules applied (Apple's
specifications and asset best practices): content suitable for 4+, no
prices, discounts or "free"/"gratis" (guideline 2.3.7), no URLs, copyright
symbols, other-platform logos or award claims, short localized text,
nothing transparent; Apple publishes no safe-area numbers, so check both
crops in the Preview tool after upload. Submit per language (English,
Italian): with a version under Product Page Information → "Header and
Search Results" → Header → drag the PNG in or Browse Assets → Save, ticking
"Use header asset in search results"; or without a version through the
Asset Library (upload as Creative Assets → standalone submission, reviewed
against the latest version), then attach the approved asset to the live
version via Browse Assets → Next → Publish.

**App Store Connect steps for 1.0.3:**

1. Now: paste the two promotional texts (1.0.2, editable).
2. Create version 1.0.3. English (U.S.): subtitle, What's New. Italian:
   name and subtitle under App Information, keywords and What's New on the
   version page (check the description and support/marketing URLs carried
   over).
3. Screenshots, per language: "Remove All" on the 2026-10 sets, then
   upload the eight files of `iphone-6.3` into "iPhone with Dynamic Island
   (medium display)" and of `ipad-13` into "iPad 13" display" (the other
   folders only if the form asks for their sizes).
4. App previews, per language (step above). Processing takes minutes;
   choose the poster frame.
5. Select build 9. Review notes: replace the dated lines on top (Oct 26,
   Oct 2) with

   ```text
   Nov 7 (1.0.3): store listing update (Italian name and subtitle, new screenshots and preview videos) with a rebuilt binary. No functional changes, no new features, permissions or data use.
   ```

   and check the four test-key lines below: paste freshly issued capped
   keys or remove the lines (see "Version 1.0.2", step 5).
6. Submit for review ("Automatically release this version").
7. After release: the Italian page's subtitle (`curl -sL -A Mozilla/5.0
   https://apps.apple.com/it/app/id6812582287 | grep -o 'Offline e senza
   pubblicità'`), the videos on both pages, and "scopa primiera" in the
   Italian store (the app should appear among the handful of results).

## Version 1.0.4 (prepared 2026-11-08)

Bug-fix release carrying the fixes of GitHub issue #2 (merged into main as
PR #3 and deployed to both websites and the Scopa multiplayer server on
2026-11-08): Scopa games no longer end tied (another hand is dealt when both
sides reach the target with equal scores; the server enforces it for every
client, so only the app's single-player games still needed the update),
tied games already in the statistics count as ties instead of losses, and
the Napoletane 3, 5 and 7 of swords and 5 and 7 of clubs are corrected
against photos of the real deck. No new permissions or data use and no
store-listing changes: the 1.0.3 listing (texts, screenshots, previews)
carries over.

Build 10: `MARKETING_VERSION = 1.0.4`, `CURRENT_PROJECT_VERSION = 10` in
`ios/Signing.xcconfig`; `npm run ios:release -- --upload` builds the web
bundle, archives, signs and uploads. Uploaded 2026-11-08 19:38 (1.0.4 (10),
the bundle checked to carry the corrected cards).

What's New (EN):

```text
Scopa games no longer end in a tie: play continues until one side is ahead. Corrected Neapolitan 3, 5 and 7 of swords and 5 and 7 of clubs.
```

What's New (IT):

```text
Le partite di Scopa non finiscono più in pareggio: si continua finché uno dei due è in vantaggio. Corrette le carte napoletane 3, 5 e 7 di spade e 5 e 7 di bastoni.
```

App Store Connect steps:

1. App Store → iOS App → "+" → 1.0.4. Texts, screenshots and previews
   carry over from 1.0.3 (check they are still attached).
2. English (U.S.) and Italian: paste What's New.
3. Select build 10 (available a few minutes after the upload, once
   processed).
4. Review notes: replace the dated line on top with

   ```text
   Nov 8 (1.0.4): bug-fix update (Scopa tie-break rule, corrected card images). No new features, permissions or data use.
   ```

   and keep or refresh the test-key lines as for 1.0.3.
5. Submit for review ("Automatically release this version").

Submitted 2026-11-08 with the header and search-results asset attached in
both languages (Asset Library not needed).

Released 2026-11-09 17:15 UTC (automatic release after approval).

**Store check, 2026-11-11** (public data only: Apple's lookup and search
APIs and the US and Italian product pages; 14 storefronts looked up).

- Ratings: Italy 2 × 5 (one new since 2026-10-28), United States 1 × 5,
  Australia 1 × 3, none elsewhere; no written reviews. The counts in the
  lookup API and in the product pages agree.
- Live pages: the eight new screenshots, the preview video and the 1.0.4
  notes in both languages; the Italian name and the subtitle "Offline e
  senza pubblicità".
- Search (Apple's search API, a proxy for store search; the new metadata
  had been live for a few days): the Italian keywords took effect. Italian
  store: `primiera` #7 of 11, `piacentine` #15 of 21, `sarde` #31 of 61,
  "scopa primiera" #6 of 11 (the first three returned no app of ours on
  2026-11-07); "scopa claude" #1 of 2 and "scopa trick" #6 of 14 as
  before. Head terms: Italy "scopa" #129 of 172, "briscola" #51 of 153;
  US "scopa" #31 of 160, "briscola" #27 of 151.
- Google Play: 500+ downloads, no rating displayed yet (the ratings on
  that page belong to the developer's other apps).
- Not checked: downloads (no App Store Connect API key on the machine,
  `ios/AppStoreConnect.local.env`; App Analytics has them) and the header
  asset (shown on iOS 27 and later only, not on the web page).

**Store check, 2026-11-13** (same public sources, 16 storefronts).

- Ratings unchanged: Italy 2 × 5, United States 1 × 5, Australia 1 × 3;
  no written reviews. 1.0.4 in every storefront.
- Search (Apple's search API), against 2026-11-11. Italian store:
  "briscola" #43 of 156 (was #51), "scopa" #128 of 170 (#129), `primiera`
  #6 of 11 (#7), "scopa primiera" #5 of 11 (#6), `settebello` #7 of 19
  (#8), `piacentine` #14 of 21 (#15), `sarde` #32 of 61 (#31), "scopa
  multigiocatore" #18 of 177 (#17). US: "scopa" #33 of 161 (#31),
  "briscola" #27 of 152 (#27); absent for "italian card games" (188
  results) and "scopa card game" (185), checked for the first time.
- Google Play: 500+ downloads, no rating displayed, last update still
  Aug 21, 2026.
- Web: the rules pages published on 2026-11-11 are not in the web search
  index that could be queried (only the home page); the sitemap had not
  been submitted in a search console.
- Not checked: downloads (no App Store Connect API key on the machine).

**Store check, 2026-12-30** (`scripts/store-check.ts --days 28`, public
search API, Google Play page, Search Console read in the user's browser).

- Downloads: the Christmas rise. 72 new from Dec 22 to 29 (6, 5, 7, 9, 15,
  8, 6, 16), about 296 since launch; the week Dec 22-28 ended at 56, the
  busiest since launch (Dec 15-21: 31, Dec 8-14: 25). Last 28 days (Dec 2
  to 29): 152 new, Italy 106, Canada 16, US 8, Australia 8, Switzerland
  4, Germany 3. iPhone 128, iPad 22, Mac 2. No new version, so it is
  most likely the season (cards at Christmas in Italy).
- Ratings: 18, average 4.61 (Dec 22: 15, 4.67). New: Italy one (now 11,
  average 4.5, so the new one was about 3 stars), Canada one (now 3), US
  one (now 2). Still no written reviews.
- Search (API), against 2026-12-22. Italy: "scopa" #84 (returned again,
  last time #102 on Nov 30), "briscola" #115 (not returned), "briscola
  carte" #15 (#27), "briscola online" #20 (#35), `primiera` #5 (#5),
  "scopa primiera" #5, `settebello` #8, `piacentine` #13, `sarde` #25
  (#37), "scopa multigiocatore" #9 (#10). US: "scopa" #58 (#42),
  "briscola" #34 (#25), "italian card games" #40 (#19), "scopa briscola"
  #34 (#17), "scopa card game" #156 (not returned).
- Lookup API: still 1.0.4 and the six October iPhone screenshots.
- Google Play unchanged: 500+, no rating, last update Aug 21, 2026.
- Analytics reports: still not switched on (no Admin key yet), so where
  the Christmas downloads came from (search or browsing) is not known.
- Search Console, last 28 days (Dec 1 to 28). playscopa.net: 63 clicks,
  1,470 impressions (Dec 22: 48 / 1,170), CTR 4.3%, average position 15.1
  (19.1); "scopa ai" 18 clicks of 40, "scopa online" 438 impressions / 5
  clicks, "play scopa online" 91 / 4, "scopa" 18 / 3, "briscola ai" 82 /
  1. Pages: home 1,110 / 60; English `primiera-scoring.html` 238 / 2;
  `/briscola` 100 / 1; Italian `primiera.html` 20 / 0 (from 2). 10 pages
  indexed (8); `regole-scopa.html` and `regole-briscola.html` still
  "Crawled - currently not indexed" (last crawled Nov 30).
  playbriscola.com: 9 clicks, 1,400 impressions (Dec 22: 20 / 1,860), CTR
  0.6%, average position 62; "briscola online" 120 / 2, "briscola ai" 52
  / 1, "briscola a carte scoperte" 83 / 0, "briscola on line gratis" 73 /
  0, "giocare a briscola online" 72 / 0, "briscola online gratis senza
  registrazione" 63 / 0.

**Store check, 2026-12-22** (`scripts/store-check.ts --days 28`, public
search API, Google Play page, Search Console read in the user's browser).

- Downloads: 28 new from Dec 16 to 21, about 224 since launch; the week
  Dec 15-21 ended at 31 (Dec 8-14: 25, Dec 1-7: 31). Last 28 days (Nov 25
  to Dec 21): 112 new, Italy 72, Australia 10, US 9, Canada 9,
  Switzerland 5, Germany 3. iPhone 95, iPad 15, Mac 2.
- Ratings: 15, average 4.67 (Dec 16: 10). All five new ones from Italy
  (now 10, average 4.7); no new version since 1.0.4. Still no written
  reviews.
- Search (API), against 2026-12-16. Italy: "scopa" and now "briscola" not
  returned (#128), "briscola carte" #27 (#23), "briscola online" #35
  (#57), `primiera` #5 (#9), "scopa primiera" #5, `settebello` #8 (#8),
  `piacentine` #13, `sarde` #37, "scopa multigiocatore" #10 (#10). US:
  "scopa" #42 (#47), "briscola" #25 (#27), "italian card games" #19
  (#24), "scopa briscola" #17 (#19), "scopa card game" not returned.
- Lookup API: still 1.0.4 and the six October iPhone screenshots.
- Google Play unchanged: 500+, no rating, last update Aug 21, 2026.
- Analytics reports: still not switched on (no Admin key yet).
- Search Console, last 28 days (Nov 23 to Dec 20). playscopa.net: 48
  clicks, 1,170 impressions (Dec 16: 42 / 917), CTR 4.1%, average
  position 19.1; "scopa ai" 17 clicks of 35; "scopa online" 357
  impressions, 2 clicks; "play scopa online" 70 / 2; "briscola ai" 49 / 0;
  "primiera scopa valore carte" 49 / 0. Pages: home 918 impressions, 47
  clicks; English `primiera-scoring.html` 187 / 1; `/briscola` 64 / 0;
  the Italian `primiera.html` shows up for the first time (2 impressions).
  Still "Crawled - currently not indexed": `regole-scopa.html` and
  `regole-briscola.html` (last crawled Nov 30). 8 pages indexed.
  playbriscola.com: 20 clicks, 1,860 impressions (1,630), CTR 1.1%,
  average position 64; "briscola online" 156 / 2, "briscola a carte
  scoperte" 109 / 0, "giocare a briscola online" 103 / 0, "briscola on
  line gratis" 91 / 0, "gioco briscola online" 89 / 0.

**Store check, 2026-12-16** (`scripts/store-check.ts --days 21`, public
search API, Google Play page, Search Console read in the user's browser).

- Downloads: 28 new from Dec 8 to 15, about 196 since launch; the week
  Dec 8-14 ended at 25 (Dec 1-7: 31, Nov 24-30: 28). Last 21 days: Italy
  51 of 81, Australia 9, Canada 7, US 6, Switzerland 4. iPhone 67, iPad
  13, Mac 1.
- Ratings: 10, average 4.60. New since Dec 8: Italy one more (now 5,
  average 4.6) and a first from Switzerland (5). Still no written reviews.
- Search (API), against 2026-12-08. Italy: "scopa" not returned again,
  "briscola" #128 (#126), "briscola carte" #23 (#41), "briscola online"
  #57 (#98), "scopa multigiocatore" #10 (#15), `settebello` #8 (#11),
  `primiera` #9 (#8). US: "scopa" #47 (#109), "briscola" #27 (#32),
  "italian card games" #24 (#17), "scopa briscola" #19 (#21).
- Lookup API: still 1.0.4 and the six October iPhone screenshots (6.9"
  slot), US and Italy.
- Google Play unchanged: 500+, no rating, last update Aug 21, 2026; the
  listing is in Italian and English.
- Search Console, last 28 days (Nov 17 to Dec 14). playscopa.net: 42
  clicks, 917 impressions, CTR 4.6%, average position 21 (Nov 30 check, 28
  days: 25 clicks, 503 impressions); clicks mostly "scopa ai" (15);
  "scopa online" 261 impressions, 2 clicks; "primiera scopa valore carte"
  40 impressions, all on the English `primiera-scoring.html` (154
  impressions, 0 clicks). Pages: 8 indexed; still 2 "Crawled - currently
  not indexed" (the Italian rules pages had no impressions), plus 3
  redirects, 1 duplicate, 1 alternate with canonical. playbriscola.com: 21
  clicks, 1,630 impressions (Nov 30: 773), CTR 1.3%, average position 63,
  mostly Italian queries ("briscola online" 137, "briscola a carte
  scoperte" 90, "giocare a briscola online" 81, "giochi gratis briscola"
  71, "gioco briscola online" 67).

**Store check, 2026-12-08** (`scripts/store-check.ts --days 14`, public
search API, Google Play page).

- Downloads: 20 new in the five days Dec 3 to 7 (5, 4, 5, 1, 5), about 168
  since launch; the week Dec 1-7 ended at 31 (Nov 24-30: 28, Nov 17-23:
  32). Last 14 days: Italy 38 of 59, Canada 6, Australia 5, US 4,
  Switzerland 3. iPhone 50, iPad 8, Mac 1.
- Ratings: 8, average 4.63. New since Dec 3: one more from Italy (Italy
  now 4, average 4.8). Still no written reviews.
- Search (API), against 2026-11-30. The API's answers swing widely between
  checks: Italy "scopa" not returned (#102), "briscola" #126 (#138),
  "briscola carte" #41 (#20), "scopa multigiocatore" #15 (#9), `primiera`
  #8 (#6), `settebello` #11 (#7). US: "italian card games" #17 of 190
  (#59), "scopa briscola" #21 (#26), "briscola" #32 (#22), "scopa" #109
  (#47), "scopa card game" #113 (first time returned).
- Lookup API: still 1.0.4, still the six October iPhone screenshots (the
  6.9" slot, needs the next version).
- Google Play unchanged: 500+, no rating, last update Aug 21, 2026.

**Store check, 2026-12-03** (`scripts/store-check.ts --days 14`).

- Downloads: 17 new in the three days Nov 30 to Dec 2 (6, 7, 4), about 148
  since launch; the week Nov 24-30 ended at 28 (Nov 17-23: 32). Last 14
  days: Italy 39 of 68, Australia 10. iPhone 59, iPad 8, Mac 1.
- Ratings: 7, average 4.57. New since Nov 30: one from Italy at 4 stars
  (Italy now 3, average 4.7). Still no written reviews.
- Google Play unchanged: 500+, no rating, last update Aug 21, 2026.
- The two Italian rules pages (indexing requested Nov 30) not found by a
  site search yet.

**Store check, 2026-11-30** (`scripts/store-check.ts --days 70`, public
search API, Google Play page).

- Downloads since launch (to 2026-11-29; Nov 30 not reported yet): 131 new,
  9 redownloads, 79 updates. By week from the launch: 23, 8, 4, 2, 3, 11,
  26, 32 (Nov 17-23, the best so far), 22 in the six days from Nov 24.
  Italy 52 of 131 (25 of the 46 since Nov 20), France 15, US 13, Canada 13,
  Australia 13. iPhone 100, iPad 19, Mac 12.
- Ratings unchanged since 2026-11-20: 6, average 4.67; no written reviews.
  None in the ten days that brought 46 downloads: the prompt asks only
  after a won game once three games are finished (`src/platform/review.ts`).
- Search (API), against 2026-11-20. Italy: "briscola" #138 of 160 (not
  returned on Nov 20), "briscola carte" #20 (#43), "scopa multigiocatore"
  #9 (#17), `settebello` #7 (#11), `primiera` #6 (#7), "scopa" #102 (#98),
  others within a few places. US: "briscola" #22 (#38), "scopa" #47 (#53),
  "italian card games" #59 of 191 (not returned before), "scopa briscola"
  #26 of 164 (first check), "scopa card game" still not returned.
- Lookup API: still 1.0.4 and the six October iPhone screenshots (6.9"
  slot, needs the next version). The header asset in use cannot be seen
  from outside (Apple's web search answered 429).
- Google Play unchanged: 500+, no rating, last update Aug 21, 2026.
- Web: Google lists the home page with the new title and description
  (deployed 2026-11-21); the rules pages are still not in the index.

**Product page test still running, 2026-11-15.** The Product Page
Optimization test "Add videos" (set up in late October to get the preview
videos onto the 1.0.2 page, see Version 1.0.2, step 4) was never applied
or stopped: App Store Connect shows the original page as baseline at
8.91% and Treatment A at 11.03% (+23.81%), "Collecting Data". The default
page has carried the videos itself since 1.0.3, so the test has no purpose
left. Stop it (Product Page Optimization → the test → Stop Test); do not
apply the treatment, which would replace the default page's screenshots
and previews with the treatment's October set and cannot be undone. The
treatment may also be what Apple's lookup API returns for iPhone (item 2
below): check the API again after the test is stopped.

**Test stopped (the user, 2026-11-20).** Apple's lookup API still lists
the six October iPhone screenshots afterwards (US, Italy, UK; full size
1320 × 2868, the 6.9" size; iPad has the new eight), so the test was not
the cause: the October set sits in the iPhone 6.9" slot, as item 2 below
says, and needs the next version.

**Downloads and ratings, from 2026-11-15 on.** `npx tsx scripts/store-check.ts --days N`
prints ratings and written reviews from Apple's public lookup for every
country with downloads (2026-11-15: 5 ratings, average 4.60: Italy 2 × 5,
United States 1 × 5, Canada 1 × 5, new since 2026-11-13, Australia 1 × 3;
no written reviews) and reads Sales and Trends through the App Store Connect API with a team key
of the "Sales and Reports" role (read only). Settings in the git-ignored
`ios/AppStoreConnect.local.env` under names of their own (`ASC_ISSUER_ID`,
`ASC_REPORTS_KEY_ID`, `ASC_REPORTS_KEY_PATH`, `ASC_VENDOR_NUMBER`), so
`ios/release.sh` keeps uploading through Xcode's account; the `.p8` is in
`~/.appstoreconnect/private_keys/`. First run, 2026-09-29 (launch) to
2026-11-14: 67 new downloads, 5 redownloads, 72 updates; Italy 16, United
States 11, France 11, Canada 6, Australia 6, United Kingdom 5, seven more
countries 12; iPhone 45, iPad 12, Mac 10. By week from the launch: 23, 8,
4, 2, 3, 11, and 16 in the five days from 2026-11-10: the rise starts on
2026-11-07/08, when the store badges went on the sites and 1.0.3 put the
new listing live. Impressions, page views and conversion are not
available yet: the analytics reports need one request from an Admin key
(the script sends it when `ASC_ADMIN_KEY_ID` and `ASC_ADMIN_KEY_PATH` are
set, stores the request id, and the Admin key can then be revoked).

**Store check, 2026-11-20** (`scripts/store-check.ts --days 60` plus the
public search API and Google Play page).

- Downloads since launch (to 2026-11-19): 85 new, 8 redownloads, 75
  updates. By week from the launch: 23, 8, 4, 2, 3, 11, 26 (Nov 10-16, the
  best week so far), and 8 in the three days from Nov 17. Italy drives the
  rise: 27 of 85, 11 of the 18 since Nov 15. iPhone 58, iPad 16, Mac 11.
- Ratings: 6, average 4.67 (Italy 2 × 5, Canada 2 × 5, United States 1 × 5,
  Australia 1 × 3); no written reviews.
- Search (API), against 2026-11-13. Italy: "scopa" #98 of 171 (was #128),
  "briscola" not returned at all in two tries (was #43 of 156), while
  "briscola carte" is #43 of 172 and "briscola online" #84 of 119; niche
  terms within a few places (`primiera` #7, "scopa primiera" #7,
  `settebello` #11, `piacentine` #15, `sarde` #35, "scopa multigiocatore"
  #17). US: "scopa" #53 of 168 (#33), "briscola" #38 of 153 (#27).
- The lookup API still lists the six October iPhone screenshots
  (`02-scopa-start.png` first) in the US and Italy; iPad has the new eight.
- Google Play unchanged: 500+, no rating, last update Aug 21, 2026.

**Header and Search Results asset, second version (2026-11-22).** In the
search grid every rival shows its game, while ours showed three cards under
a headline repeating the app's name. `local/appstore/header_game.py
<en|it|all>` renders the replacement into `local/appstore/creative-next/
<lang>/` (same files and checks as the first version): the headline "No ads.
No account." / "Senza pubblicità. Senza account.", the gold line "The AI
explains its move" / "L'IA spiega la sua mossa" (the screenshots' captions),
a real Scopa table from the 1.0.3 captures in the screenshot set's frame,
running off the bottom edge, and the AI's reasoning pop-up from another
capture laid over it. Two variants: the frame running off the bottom edge
(`creative-next/`), or, with `closed`, ending just below the player's hand
with rounded corners so neither crop cuts it (`creative-next-closed/`, the
one recommended: the search crop of the first showed half a card back at
the edge). It can go through the Asset Library without a new version (steps
above), per language.

**For the next version** (both need a version in "Prepare for
Submission"):

1. English subtitle: the US page still shows "Classic Italian card games".
   Set `Italian card games, no ads` under App Information → English (U.S.)
   (drafted for 1.0.3, see "Metadata, English" there).
2. Old screenshots in the iPhone 6.9" slot: the lookup API returns the new
   set for iPad but six screenshots of the 2026-10 set for iPhone, at
   1320 × 2868, in both languages, while the web page shows the new
   medium-display set. So the 6.9" display slot still holds the old set and
   the largest iPhones probably still see it. Media Manager → View All
   Sizes → iPhone 6.9" Display → Remove All, then upload the eight files of
   `local/appstore/screenshots-1.0.3/<lang>/iphone-6.9` (per language).

## For the next version (noted 2026-12-31): the Free AI changes recipient

From the next build the Free AI is GPT-6.2 Sol through our proxy to OpenAI,
not Google Gemini (`src/ai/freeAI.ts`; why: `docs/decision-models.md`,
"Briscola, multi-turn"). Builds up to 1.0.4 name no model and keep getting
Gemini from the proxy, so their notice stays true. Before submitting:

- **Description:** "Free AI opponent (Google Gemini)" (Listing copy, above,
  and the Italian twin) → "Free AI opponent (OpenAI GPT-6.2 Sol)".
- **Review notes:** the "AI (free)" line names the "Gemini 3 Flash Preview"
  entry and "our own Gemini proxy": now "GPT-6.2 Sol" and "our own proxy to
  OpenAI".
- **App Privacy:** no change in the categories (the game data still goes to
  a third party through our server); the privacy policy already names both
  (`public/privacy.html`, dated December 31, 2026).
- Players who accepted the notice before see it once more before their
  next Free AI game (`ai-data-consent-free`, `src/ai/consent.ts`).
- Check the [opponent emblems](opponent-rights.md) before
  showing the new figures in the app or the store listing.

**The 3D table comes with it too** (`VITE_TABLE_3D=true` in `.env.ios` since 2027-01-01).
Tried in the iPhone Simulator (a match taken over from the older app, the switch in the
middle of it, a move by dragging, going on after a restart), not yet as an app on a real
iPhone. Before submitting:

- New in the same version, for "What's New": vibration, "Invite a friend" with the share
  sheet, the menu of the app's icon, the dark and tinted icon. The vibration has to be
  felt on a real iPhone first (docs/ios.md, Vibration).
- The pictures that show it are for this version only. Look whether "AI models" and
  "Live odds" have the ceramic figures.
- **Age rating:** a glass of wine and a glass of spirits stand on the table. Answer the
  question about alcohol with that in mind.
