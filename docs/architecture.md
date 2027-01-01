# Scopa WebApp - Architecture

**Last Updated:** 2026-01-17 (Phase 39: AI Reasoning Modal)

---

## Overview

Scopa is a static single-page application built with React, TypeScript, and Vite. No backend required - all game logic runs client-side, and LLM API calls go directly from browser to providers.

---

## Technology Stack

| Technology | Version | Purpose |
|------------|---------|---------|
| React | 18.3.x | UI framework |
| TypeScript | 5.6.x | Type safety |
| Vite | 6.x | Build tool & dev server |
| Framer Motion | 11.x | Card animations |
| Web Audio API | - | Robust game audio (Safari/Mac) |
| Terser | 5.x | Production minification |
| Vitest | 3.x | Unit testing |

---

## Project Structure

```
scopa-ai-claude/
├── index.html              # Entry HTML, loads /src/main.tsx
├── package.json            # Dependencies & scripts
├── vite.config.ts          # Vite configuration
├── tsconfig.json           # TypeScript config (src files)
├── tsconfig.node.json      # TypeScript config (build tools)
├── eslint.config.js        # ESLint configuration
│
├── public/                 # Static assets (copied to dist/)
│   ├── manifest.json       # PWA manifest
│   ├── sw.js               # Service worker for offline support
│   ├── regole-scopa.html, primiera.html, regole-briscola.html   # Rules pages in Italian (see Rules pages)
│   ├── scopa-rules.html, primiera-scoring.html, briscola-rules.html   # their English twins
│   ├── pwa-192.png         # PWA icon 192x192
│   ├── pwa-512.png         # PWA icon 512x512
│   ├── cards/
│   │   └── napoletane/     # Neapolitan deck (WebP format)
│   │       ├── *.webp      # 40 card faces + back (~780KB total)
│   │       └── suits/      # Suit SVGs from Wikimedia Commons
│   │           ├── coins.svg, cups.svg, swords.svg, clubs.svg
│   ├── sounds/             # Audio files (Kenney.nl CC0 + custom)
│   │   ├── card-fan-1.mp3  # Deal sound
│   │   ├── card-place-*.mp3 # Card play sounds
│   │   ├── card-shove-*.mp3 # Capture sounds
│   │   ├── card-slide-*.mp3 # Slide sounds
│   │   ├── chips-stack-*.mp3 # Celebration sounds (victory, setteBello)
│   │   ├── coin-dropped-81172.mp3 # Denari capture sound
│   │   └── broom-sweep.mp3 # Scopa celebration
│   └── scopa-icon.svg      # Favicon (gold coin with 7)
│
├── local/                  # Development files (gitignored)
│   ├── napoletane*.svg     # Source sprite sheets (~105MB)
│   ├── individual*/        # Extracted standalone SVGs
│   └── napolitane-back.png # Source card back image
│
├── src/
│   ├── main.tsx            # React entry point, renders App
│   ├── App.tsx             # Root component
│   ├── index.css           # Global styles & CSS variables
│   ├── vite-env.d.ts       # Vite type declarations
│   │
│   ├── components/         # React UI components
│   │   ├── Card/           # Card display component
│   │   ├── Table/          # Game table, hands, captured piles
│   │   ├── UI/             # Scoreboard, modals, controls
│   │   └── Layout/         # Page layout components
│   │
│   ├── game/               # Game logic (pure TypeScript)
│   │   ├── types.ts        # Card, GameState, Move, RoundScore interfaces
│   │   ├── types.test.ts   # Type validation tests
│   │   ├── constants.ts    # SUITS, PRIME_VALUES, game rules
│   │   ├── constants.test.ts # Constants tests
│   │   ├── deck.ts         # Deck creation, shuffling, dealing
│   │   ├── deck.test.ts    # Deck tests (21 tests)
│   │   ├── rules.ts        # Capture detection, move validation, execution
│   │   ├── rules.test.ts   # Rules tests (33 tests)
│   │   ├── scoring.ts      # Round scoring (cards, coins, prime, etc.)
│   │   ├── scoring.test.ts # Scoring tests (24 tests)
│   │   ├── reducer.ts      # Game state reducer and actions
│   │   └── reducer.test.ts # Reducer tests (29 tests)
│   │
│   ├── ai/                 # AI opponent implementations
│   │   ├── index.ts        # AI exports and registry
│   │   ├── types.ts        # AIPlayer, AsyncAIPlayer, AIContext, LLMAIContext
│   │   ├── prompts.ts      # Shared prompts for LLM AIs
│   │   ├── random.ts       # Random AI (Scimmietta)
│   │   ├── heuristic.ts    # Greedy heuristic AI (Furbo)
│   │   ├── expert.ts       # Expert AI (ISMCTS with determinization)
│   │   ├── gemini.ts       # Gemini LLM AI (multi-turn chat)
│   │   ├── gemini-singleturn.ts  # Gemini single-turn mode
│   │   ├── openai.ts       # OpenAI GPT AI (Responses API, conversation state)
│   │   ├── openai-singleturn.ts  # OpenAI single-turn mode
│   │   ├── claude.ts       # Claude AI (Messages API, local conversation state)
│   │   └── claude-singleturn.ts  # Claude single-turn mode
│   │
│   ├── workers/            # Web Workers for background processing
│   │   └── gameSimulation.worker.ts  # Background CPU vs CPU simulation
│   │
│   ├── hooks/              # React hooks
│   │   ├── useGame.ts      # Main game state hook
│   │   ├── useSettings.ts  # Settings with localStorage
│   │   ├── useGameWorker.ts # Web Worker management for background simulation
│   │   ├── useSound.ts     # Sound effects playback
│   │   └── useStats.ts     # Game statistics with localStorage
│   │
│   └── utils/              # Utility functions
│       └── (storage.ts, cards.ts)
│
├── dist/                   # Production build output
│   ├── index.html          # Built HTML with relative paths
│   ├── assets/             # Bundled JS/CSS with hashes
│   ├── cards/              # Copied from public/
│   └── sounds/             # Copied from public/
│
└── memory-bank/            # Design documentation
    ├── architecture.md     # This file
    ├── progress.md         # Development tracking
    ├── game-design-document.md
    ├── tech-stack.md
    └── implementation-plan.md
```

---

## Key Files Explained

### Configuration Files

| File | Purpose |
|------|---------|
| `vite.config.ts` | Sets `base: './'` for relative paths, enables terser minification, splits framer-motion into separate chunk |
| `tsconfig.json` | Strict TypeScript for src/, targets ES2020, uses React JSX transform |
| `tsconfig.node.json` | TypeScript for build config files, uses `composite: true` for project references |

### Source Files

| File | Purpose |
|------|---------|
| `src/main.tsx` | Creates React root, renders `<App />` in StrictMode |
| `src/App.tsx` | Root component, will contain game state and main layout |
| `src/index.css` | CSS variables for theming, CSS reset, base body styles |

---

## CSS Variables

Defined in `src/index.css` under `:root`:

| Variable | Value | Purpose |
|----------|-------|---------|
| `--color-table` | `#1B5E20` | Green felt background |
| `--color-card-back` | `#1a237e` | Navy card backs |
| `--color-accent` | `#D4AF37` | Gold highlights |
| `--color-text-primary` | `#ffffff` | Main text |
| `--color-text-secondary` | `rgba(255,255,255,0.7)` | Subdued text |
| `--space-{n}` | `4px * n` | Spacing scale |
| `--duration-fast/normal/slow` | `150/300/500ms` | Animation timing |
| `--card-width/height` | `66px/108px` | Card dimensions (sized for 125% zoom tolerance) |
| `--card-border-radius` | `6px` | Card corner radius |
| `--card-img-scale` | `100%` | Card face image scale (clips border if >100%) |
| `--card-img-offset` | `0%` | Card face image margin offset (negative to center) |
| `--card-back-scale` | `100%` | Card back image scale |
| `--card-back-offset` | `0%` | Card back image margin offset |

---

## Mobile Responsive Design

The app is optimized for mobile devices using CSS media queries and fluid sizing.

### Breakpoints

| Breakpoint | Target | Card Width |
|------------|--------|------------|
| > 600px | Desktop / tablets | `clamp(48px, 8.5vh, 66px)` (zoom-tolerant) |
| ≤ 600px | Large phones | `clamp(45px, 11vh, 60px)` |
| ≤ 480px | Standard phones | `clamp(48px, 13vh, 60px)` |
| ≤ 380px | Small phones (iPhone SE) | `clamp(40px, 11vh, 50px)` |

### Mobile Optimizations

- **Fluid card sizing**: Cards scale proportionally using `clamp()` with `vw` units
- **Touch optimization**: `touch-action: manipulation` prevents 300ms tap delay
- **iOS safe areas**: `env(safe-area-inset-*)` for notch and home indicator
- **Overflow prevention**: `min()` function limits element widths (e.g., `min(340px, 90vw)`)
- **Responsive spacing**: `--space-*` variables reduced on smaller screens
- **Larger touch targets**: Control buttons scale up to 40px on mobile
- **Stacked layouts**: Spectator mode setup and certain UI elements stack vertically

### Key CSS Patterns

```css
/* Zoom-tolerant card sizing (desktop) */
--card-width: clamp(48px, 8.5vh, 66px);
--card-height: clamp(78px, 14vh, 108px);

/* Fluid card sizing (mobile) */
--card-width: clamp(48px, 16vw, 60px);

/* Responsive min-width */
min-width: min(340px, 90vw);

/* Viewport-relative component sizing */
min-width: clamp(140px, 16vw, 200px);

/* iOS safe area insets */
padding-bottom: env(safe-area-inset-bottom, 20px);
```

### Browser Zoom Tolerance

The layout is designed to work at 100-125% browser zoom without overflow:

- **Key insight**: Browser zoom scales CSS pixels but NOT viewport units (vh/vw)
- At 125% zoom, a 66px element renders as ~82px visually
- Card dimensions use smaller base sizes that look correct when scaled up
- Component min-widths use `clamp()` with viewport units for flexibility

---

## Build & Development

```bash
npm run dev        # Start dev server (hot reload)
npm run build      # Production build to dist/
npm run preview    # Serve production build locally
npm run lint       # Run ESLint
npm test           # Run unit tests once
npm run test:watch # Run tests in watch mode
```

### Production Build

- Output: `dist/` folder
- All asset paths are relative (`./assets/...`)
- Can be deployed to any subdirectory
- Framer Motion split into separate chunk for caching

### PWA Deployment (Caddy)

The PWA requires correct MIME types for Chrome to recognize it as installable:

```caddy
# Example Caddyfile configuration
example.com {
    root * /var/www/scopa
    file_server
    # {path}/index.html serves the Briscola and Italian pages the Scopa build
    # writes (briscola/, it/, it/briscola/index.html, see docs/deployment.md)
    try_files {path} {path}/index.html /index.html

    # PWA manifest MIME type
    @manifest {
        path /manifest.json
    }
    header @manifest Content-Type "application/manifest+json"

    # Service worker MIME type
    @sw {
        path /sw.js
    }
    header @sw Content-Type "application/javascript"
}
```

**Important:** Ensure PWA files have readable permissions (644):
```bash
chmod 644 sw.js manifest.json pwa-*.png
```

### Rules pages (static, Italian and English)

`public/regole-scopa.html`, `public/primiera.html` and `public/regole-briscola.html`
are landing pages for search: the rules of each game and the primiera count, in
Italian, each with a play button and the store badges. Each has an English twin:
`scopa-rules.html`, `primiera-scoring.html`, `briscola-rules.html`. They are plain
files written by hand; no build step touches them (added 2026-11-11).

- **URLs end in `.html`.** The server sends every path that is not a file to the
  app (`try_files {path} /index.html`), directories included, so `/regole-scopa/`
  would show the app. A page that is renamed after it is indexed starts again from
  nothing: keep the names.
- **Twins.** A page and its twin say the same things with the same examples and
  numbers: a change to one is a change to both. They name each other with three
  `hreflang` links in the head (`it`, `en`, and `x-default` pointing at the
  English page), a small IT / EN link in the top bar and a link in the footer.
  The English pages use the wording of the app's English rules dialog (Coins,
  Cups, Swords, Clubs; Knave, Knight, King; round, trick, trump, capture) and
  the English store badges. They add a few glosses for readers new to Italian
  cards (what "scopa" means, the Italian names of the suits, face cards and
  points) and two sentences checked against en.wikipedia on 2026-11-11: playing
  Scopa with a standard deck without its eights, nines and tens, and primero as
  the English name of the old game. Those are meant to differ from the Italian.
- **Home site: playscopa.net for all six.** Every file in `public/` ships to
  both sites and their alias domains, so the canonical URL, `og:url` and the
  links between the pages are absolute, and only `public/sitemap.xml` lists the
  pages. The Briscola rules live on playscopa.net too: playbriscola.com is meant
  to redirect there one day (the owner's plan, stated 2026-11-11, no date), so
  nothing new should enter a search index under the host that goes away. The
  copy that playbriscola.com serves names playscopa.net as canonical. The
  Briscola pages take their icons from `/variants/briscola/`, which both sites
  serve; `/pwa-192.png` is the Scopa icon on playscopa.net.
- **Self-contained.** The service worker serves every same-origin file that is
  not HTML cache-first and never revalidates it, so a shared stylesheet or script
  would go stale for returning players (the same trap as replacing a card image
  without raising `VITE_STATIC_CACHE_VER`). The style block is repeated in the
  six files and must stay identical: edit all six. The card images come from
  `public/cards/napoletane/`; that artwork is transparent, the page draws the white
  card face.
- **Play button.** `/scopa` or `/briscola`, never `/`: the explicit game path
  opens that game on either site and skips the first-visit chooser. The Italian
  pages send it to the Italian app pages instead, which open in Italian:
  `/it/briscola`, and `/it/?game=scopa` for Scopa, since `/it/` alone names no
  game (the chooser again); the query keeps the link on `/it/`, whose canonical
  address the page carries.
- **Store badges.** The artwork of the page's language at 40px with both credit lines. A few
  inline lines mirror `showsAppStoreBadge` / `showsGooglePlayBadge`
  (`src/platform/links.ts`); without JavaScript both badges show.
- **No analytics.** The tag loads only through `src/analytics/gate.ts`, inside
  the app. What the pages earn shows in a search console, not in Swetrix.
- **Content.** The texts follow the game code (`src/games/*/rules.ts`,
  `scoring.ts`, `reducer.ts`) and the in-app rules (`RulesModal.tsx`), and the
  worked examples were run through the scoring functions. The sections on variants
  and on the origin of the names describe things the app does not have; they were
  checked against it.wikipedia on 2026-11-11 (the date of the old game Primiera,
  first recorded in 1526, against en.wikipedia). A rule change in the app means
  editing these pages too, in both languages.
- **Check.** `scripts/build/rulesPages.test.ts`: canonical host, `hreflang` set,
  sitemap membership, icons, play button paths, store links and wording, identical
  style blocks, and that every local link and image resolves. For each pair it
  also compares the outline (sections, headings, tables), the sequence of card
  images and the numbers in the tables and on the felt, so a twin cannot drift
  silently. A broken link answers 200 with the app on these sites, so it has to
  be checked against the files.

The start screens' footers link to the rules page of the game on screen, in the
interface language and then its twin in the other language, and the first-visit
game chooser does the same for both games (`src/components/UI/RulesPageLink.tsx`,
paths in `RULES_PAGES` of `src/platform/links.ts`; the test checks they name
existing pages). Both languages, because search engines see the app in one
language only and never come back: as a first visitor, they see the chooser at
`/` in English and at `/it/` (the Italian home page,
`scripts/build/gamePageHead.ts`) in Italian. When only the interface language
was linked, Google had not indexed the Italian pages for weeks. Website only: inside the packaged app the page would replace the game,
and the itch.io builds run from a subpath.

The page title search engines show comes from `VITE_PAGE_TITLE` in each
`.env.<game>` ("Scopa Online: … | Scopa AI"), separate from the app's short name
`VITE_APP_NAME`, which stays the home-screen label and `og:site_name`.
`src/App.tsx` keeps that title while the page's own game is on screen, since
search engines read the title after the app has run.

### Static cache version guard

The service worker keeps cards, sounds, icons and badges in
`<game>-static-<VITE_STATIC_CACHE_VER>` and never asks the server again
(`public/sw.js`), so a file replaced under its old URL reaches returning visitors
only when the version is raised, in `.env.scopa` and in `.env.briscola` (both
sites serve the same files). The Napoletane cards redrawn on 2026-11-08 stayed
old for returning visitors for three days because that step was missed.

- `scripts/build/staticCache.lock.json` records a fingerprint of each file the
  worker keeps (everything in `public/` except HTML, the manifests, `sw.js` and
  files no page loads) and the two versions they were recorded under.
- `scripts/build/staticCache.test.ts` fails, naming the files, while a recorded
  file has changed and a version has not gone up.
- `npm run cache:record` rewrites the record and refuses in that same state, so
  the record cannot be brought up to date around the bump. New and removed files
  need only the new record.

The guard runs with `npm test`. The build and the deploy script do not run it.

After a raised version the worker keeps the files of the version before until
the new ones are complete, so that an update on a weak connection leaves no
gaps offline.

### Offline copy

The install succeeds as soon as the app itself is saved; cards, sounds and icons
that fail on a patchy connection are fetched on later launches and whenever the
page asks how far the copy is. `src/platform/offlineCopy.ts` asks for the whole
session, and the start screens show the answer ("Available offline",
`src/components/UI/OfflineStatus.tsx`). In the installed app (Play Store, home
screen) it asks for every deck, about 3.5 MB once. The 3D table is not part of
the answer: offline it is there only as far as it has been loaded since the last
release, and otherwise the match goes on in 2D.

---

## Architectural Decisions

1. **No state management library** - `useReducer` sufficient for single-player game
2. **CSS Modules for components** - Scoped styles without runtime overhead
3. **Pure game logic** - `src/game/` contains no React, fully testable
4. **Direct LLM API calls** - No backend proxy, user provides API keys

---

## Game Logic Types (src/game/)

### types.ts

| Type | Description |
|------|-------------|
| `Suit` | `'coins' \| 'cups' \| 'swords' \| 'clubs'` |
| `CardValue` | `1 \| 2 \| ... \| 10` |
| `Card` | `{ suit, value, id }` - id format: `'{suit}-{value}'` |
| `PlayerId` | `'human' \| 'cpu'` |
| `GameStatus` | `'idle' \| 'dealing' \| 'playing' \| 'roundEnd' \| 'gameEnd'` |
| `PlayerState` | `{ hand, captured, scopaCount, scopaCaptures }` |
| `RoundState` | `{ deck, table, currentPlayer, dealer, lastCapture }` |
| `GameState` | Complete game state with players, scores, round info, lastRoundScores |
| `Move` | `{ player, cardPlayed, capturedCards, isScopa }` |
| `RoundScore` | `{ cards, coins, setteBello, prime, scopas, total, counts }` |

### constants.ts

| Constant | Value | Description |
|----------|-------|-------------|
| `SUITS` | `['coins', 'cups', 'swords', 'clubs']` | All suits |
| `CARD_VALUES` | `[1, 2, ..., 10]` | All card values |
| `PRIME_VALUES` | `{7: 21, 6: 18, 1: 16, ...}` | Prime scoring values |
| `DEFAULT_TARGET_SCORE` | `11` | Points to win |
| `CARDS_PER_HAND` | `3` | Cards dealt per hand |
| `INITIAL_TABLE_CARDS` | `4` | Cards on table at start |
| `DECK_SIZE` | `40` | Total cards in deck |

---

## Deck Functions (src/game/deck.ts)

| Function | Signature | Description |
|----------|-----------|-------------|
| `createDeck` | `() => Card[]` | Creates 40-card deck with IDs like `'coins-7'` |
| `shuffleDeck` | `(deck: Card[]) => Card[]` | Fisher-Yates shuffle, returns new array |
| `dealCards` | `(deck, count) => { dealt, remaining }` | Deals from top, immutable |
| `isValidInitialDeal` | `(tableCards: Card[]) => boolean` | Returns false if 3+ kings |

---

## Rules Functions (src/game/rules.ts)

| Function | Signature | Description |
|----------|-----------|-------------|
| `findSingleCaptures` | `(playedCard, tableCards) => Card[]` | Find all table cards matching played card value |
| `findSumCaptures` | `(playedCard, tableCards) => Card[][]` | Find all 2+ card combinations summing to value |
| `getValidMoves` | `(card, tableCards, player) => Move[]` | Get all legal moves (single priority enforced) |
| `isValidMove` | `(move, hand, tableCards) => boolean` | Validate move legality (mandatory capture) |
| `executeMove` | `(state, move) => GameState` | Apply move, return new state (immutable) |

**Key Rules Implemented:**
- Single card captures take priority over sum captures
- Mandatory capture: cannot place if capture is possible
- Scopa: clearing the table awards bonus point

---

## Scoring Functions (src/game/scoring.ts)

| Function | Signature | Description |
|----------|-----------|-------------|
| `scoreCards` | `(human, cpu) => CategoryScore` | Point for most cards (tie = 0) |
| `scoreCoins` | `(human, cpu) => CategoryScore` | Point for most coins suit |
| `scoreSetteBello` | `(human, cpu) => CategoryScore` | Point for 7 of coins |
| `calculatePrime` | `(captured) => number \| null` | Sum of best card per suit (null if missing suit) |
| `scorePrime` | `(human, cpu) => CategoryScore` | Point for higher prime |
| `calculateRoundScore` | `(state) => { human, cpu }` | Complete RoundScore for both players |

**Scoring Categories:**
- Cards: Most cards captured (21+ guarantees)
- Coins: Most coins suit (6+ guarantees)
- Sette Bello: 7 of coins (1 point)
- Prime: Best primiera using PRIME_VALUES
- Scopas: 1 point each for clearing table

---

## Game Reducer (src/game/reducer.ts)

**Actions:**
| Action | Payload | Description |
|--------|---------|-------------|
| `START_GAME` | `{ targetScore }` | Initialize new game, deal cards |
| `PLAY_CARD` | `{ move }` | Execute player move, auto re-deal |
| `END_ROUND` | - | Award remaining cards, calculate scores |
| `NEXT_ROUND` | - | Rotate dealer, deal new round |
| `RESET_GAME` | - | Return to idle state |

**Key Functions:**
| Function | Description |
|----------|-------------|
| `createInitialState(targetScore)` | Create fresh GameState |
| `gameReducer(state, action)` | Main reducer function |

**Game Flow:**
1. `START_GAME` → status: 'playing', deal hands + table
2. `PLAY_CARD` → execute move, switch player, auto re-deal if needed
3. When deck + hands empty → status: 'roundEnd'
4. `END_ROUND` → award table to lastCapture, add scores, check win
5. `NEXT_ROUND` or `gameEnd` status

---

## useGame Hook (src/hooks/useGame.ts)

```typescript
const { state, startGame, playCard, endRound, nextRound, resetGame } = useGame();
```

All action dispatchers wrapped in `useCallback` for stable references.

---

## AI System (src/ai/)

### Types (types.ts)

| Type | Description |
|------|-------------|
| `AIContext` | Basic context: `hand`, `table`, `player` |
| `LLMAIContext` | Extended context for LLM AIs with scores, validMoves, lastOpponentMove, etc. |
| `AIPlayer` | Sync AI interface with `selectMove(context): Move` |
| `AsyncAIPlayer` | Async AI interface with `selectMove(context): Promise<Move>`, `startRound()`, `endRound()` |
| `AnyAIPlayer` | Union type `AIPlayer | AsyncAIPlayer` |

### Available AI Players

| AI | Name | Icon | Type | Strategy |
|----|------|------|------|----------|
| `randomAI` | Scimmietta | 🐒 | Sync | Picks random valid move |
| `heuristicAI` | Furbo | 🦊 | Sync | Greedy scoring: Scopa (+1000), Sette Bello (+500), Denari (+50), Prime cards (+30/20/15) |
| `expertAI` | Esperto | 🐍 | Sync | ISMCTS (Information Set Monte Carlo Tree Search) with determinization and alpha-beta pruning |
| `GeminiAI` | Gemini | ✦ (SVG) | Async | LLM-based using Google's Gemini API with structured JSON output |
| `OpenAIAI` | GPT | Blossom (SVG) | Async | LLM-based using OpenAI's Responses API with structured JSON output |
| `ClaudeAI` | Claude | 🔮 | Async | LLM-based using Anthropic's Messages API with tool use for structured output |
| `OpenRouterScopaAI` | OpenRouter | ⇄ (SVG) | Async | Any catalogue model through OpenRouter's OpenAI-compatible chat completions; both conversation modes in one class |
| `GeminiFreeAI` (id `gemini-free`) | Free AI: GPT-6.2 Sol | Blossom (SVG) | Async | No key: multi-turn chat through our proxy (`scopa-proxy`), 3 games a day; the model is named in each request (`src/ai/freeAI.ts`) and the proxy calls OpenAI (or OpenRouter) with chat completions (`scopa-proxy/src/chat.ts`). Gemini 3 Flash Preview until 2026-12-31, still serving requests that name no model; the id and the code's names stayed |

**Mode Icons:**
- 💬 = Multi-turn chat (conversation with memory)
- 1️⃣ = Single-turn (full history sent each request)

### AIPlayerLabel Component (UI/AIPlayerLabel.tsx)

Renders AI player names with proper SVG icons in brand colors:

| AI Type | Icon | Brand Color | Component |
|---------|------|-------------|-----------|
| `openai`, `openai-singleturn` | OpenAI blossom SVG | Green (#10A37F) | `<OpenAIIcon />` |
| `gemini`, `gemini-singleturn` | Sparkle SVG | Blue (#4285F4) | `<GeminiIcon />` |
| `claude`, `claude-singleturn` | Claude logo SVG | Coral (#D97757) | `<ClaudeIcon />` |
| `random` | 🐒 emoji | - | `<span>` |
| `heuristic` | 🦊 emoji | - | `<span>` |
| `expert` | 🐍 emoji | - | `<span>` |

**Icon Components (UI/):**
- `OpenAIIcon.tsx` - Official OpenAI blossom logo with brand color
- `GeminiIcon.tsx` - Four-pointed sparkle with Google blue
- `ClaudeIcon.tsx` - Official Claude logo from Bootstrap Icons with Anthropic coral

**Props:**
| Prop | Type | Description |
|------|------|-------------|
| `aiType` | `ExtendedAIType` | The AI type |
| `model` | `string` | Model ID for LLM AIs (optional) |
| `showModeIndicator` | `boolean` | Show 💬/1️⃣ suffix (default: true) |

### CustomDropdown Component (UI/CustomDropdown.tsx)

Custom dropdown that renders SVG icons (native `<select>` only supports text).

**Features:**
- Renders actual SVG icons with brand colors in dropdown options
- Keyboard navigation (arrow keys, enter, escape)
- Click outside to close
- Checkmark on selected option
- Matches native dropdown styling

**Props:**
| Prop | Type | Description |
|------|------|-------------|
| `options` | `DropdownOption<T>[]` | Array of `{ value, label, icon? }` |
| `value` | `T` | Currently selected value |
| `onChange` | `(value: T) => void` | Selection callback |
| `disabled` | `boolean` | Disable interaction |

Used in StartScreen for AI provider selection (Gemini/OpenAI/Claude).

### Gemini AI (gemini.ts)

**Architecture:**
- Uses `@google/genai` SDK with multi-turn chat sessions
- System instruction contains full Scopa rules, scoring, and prime values
- Structured JSON output schema: `{ moveIndex: number, reasoning: string }`
- Chat session persists within a round for context continuity

**Key Functions:**

| Function | Description |
|----------|-------------|
| `createGeminiAI(model)` | Creates new Gemini AI instance |
| `getGeminiAI(model)` | Gets cached instance (creates if needed) |
| `isGeminiAvailable()` | Checks if API key is configured |
| `fetchGeminiModels()` | Fetches available models from API |
| `getGeminiTokenStats()` | Returns cumulative token usage |
| `getGeminiTokenDelta()` | Returns last turn's token delta |
| `resetGeminiTokenStats()` | Resets token counters (for new game) |
| `startGeminiRound()` | Creates fresh chat session |
| `endGeminiRound()` | Clears chat session |

**Token Stats Tracked:**

| Stat | Description |
|------|-------------|
| `promptTokens` | Input tokens sent to API |
| `responseTokens` | Output tokens received |
| `thoughtTokens` | Thinking tokens (for thinking models) |
| `totalTokens` | Sum of all tokens |
| `cachedTokens` | Tokens served from cache |
| `requestCount` | Number of API calls made |
| `roundPromptTokens` | Round-specific input tokens |
| `roundResponseTokens` | Round-specific output tokens |
| `roundThoughtTokens` | Round-specific thinking tokens |
| `roundTotalTokens` | Round-specific total tokens |
| `roundRequestCount` | Round-specific API calls |
| `modelId` | Model ID (e.g., `gemini-2.5-flash`) |
| `modelDisplayName` | Display name (e.g., `Gemini 2.5 Flash`) |

**Timing Stats Tracked:**

| Stat | Description |
|------|-------------|
| `totalTimeMs` | Cumulative time across all turns |
| `lastTurnTimeMs` | Time for most recent turn |
| `minTurnTimeMs` | Fastest turn time |
| `maxTurnTimeMs` | Slowest turn time |
| `roundTotalTimeMs` | Time for current round only |

**Configuration:**
- API key: `VITE_GEMINI_API_KEY` environment variable
- Default model: `gemini-2.5-flash`
- Fallback: Random AI on API errors
- Model allowlist: `gemini-X[.X]-{flash|flash-lite|pro}[-thinking][-preview]`
- Preview models shown only if non-preview unavailable

### OpenAI AI (openai.ts)

**Architecture:**
- Uses `openai` SDK with `dangerouslyAllowBrowser: true` for client-side usage
- **Responses API with conversation state management** (server-side history)
- No manual message array - conversation ID is stored and passed to each request
- Same system instruction as Gemini (full Scopa rules, scoring, prime values)
- Structured JSON output via `text.format: { type: 'json_schema', name: '...', schema: {...} }`

**Responses API Flow:**
```
1. First request: no conversation param → API creates new conversation
2. Response includes conversation.id → stored in conversationId
3. Next request: conversation: { id: conversationId } → API continues conversation
4. startRound(): clear conversationId → fresh conversation next turn
```

**Key Functions:**

| Function | Description |
|----------|-------------|
| `createOpenAI(model)` | Creates new OpenAI AI instance |
| `getOpenAI(model)` | Gets cached instance (creates if needed) |
| `isOpenAIAvailable()` | Checks if API key is configured |
| `fetchOpenAIModels()` | Fetches available models from API |
| `getOpenAITokenStats()` | Returns cumulative token usage |
| `getOpenAITokenDelta()` | Returns last turn's token delta |
| `resetOpenAITokenStats()` | Resets token counters (for new game) |
| `startOpenAIRound()` | Clears conversationId for fresh state |
| `endOpenAIRound()` | Clears conversationId |

**API Comparison (Chat Completions → Responses):**

| Chat Completions API | Responses API |
|---------------------|---------------|
| `client.chat.completions.create()` | `client.responses.create()` |
| `messages: ChatMessage[]` | `conversation: { id: string }` |
| Manual history management | Server manages history |
| `response_format.json_schema` | `text.format.json_schema` |
| `response.choices[0].message.content` | `response.output_text` |
| `usage.prompt_tokens` | `usage.input_tokens` |
| `usage.completion_tokens` | `usage.output_tokens` |
| `usage.prompt_tokens_details.cached_tokens` | `usage.input_tokens_details.cached_tokens` |
| `usage.completion_tokens_details.reasoning_tokens` | `usage.output_tokens_details.reasoning_tokens` |

**Token Stats Tracked:**

| Stat | Description |
|------|-------------|
| `promptTokens` | Input tokens sent to API |
| `responseTokens` | Output tokens received |
| `reasoningTokens` | Reasoning tokens (for o-series models like o3, o4-mini) |
| `totalTokens` | Sum of all tokens |
| `cachedTokens` | Tokens served from cache |
| `requestCount` | Number of API calls made |
| `roundPromptTokens` | Round-specific input tokens |
| `roundResponseTokens` | Round-specific output tokens |
| `roundReasoningTokens` | Round-specific reasoning tokens |
| `roundTotalTokens` | Round-specific total tokens |
| `roundRequestCount` | Round-specific API calls |

**Configuration:**
- API key: `VITE_OPENAI_API_KEY` environment variable
- Default model: `gpt-4o-mini`
- Fallback: Heuristic AI if API key not available
- Model allowlist patterns: `gpt-4o`, `gpt-4o-mini`, `gpt-4.1[-mini|-nano]`, `gpt-4-turbo`, `gpt-5[.x][-mini]`, `o1`, `o3[-mini]`, `o4-mini`

### OpenAI Single-Turn AI (openai-singleturn.ts)

**Architecture:**
- Uses `openai` SDK with Responses API (same as multi-turn)
- **Single-turn mode**: Each request is independent, no conversation state
- Full move history included in each prompt via `buildSingleTurnPrompt()`
- Maintains local `roundMoveHistory` and `initialTable` for context reconstruction
- Same structured JSON output as multi-turn

**Key Differences from Multi-Turn:**

| Multi-Turn (openai.ts) | Single-Turn (openai-singleturn.ts) |
|------------------------|-----------------------------------|
| Server manages history via `conversation` | No conversation - each request independent |
| Stores `conversationId` between turns | Stores `roundMoveHistory[]` and `initialTable[]` |
| Prompt includes only last opponent move | Prompt includes complete round history |
| Lower token usage (incremental context) | Higher token usage (full history each turn) |

**Key Functions:**

| Function | Description |
|----------|-------------|
| `createOpenAISingleTurnAI(model)` | Creates new single-turn instance |
| `getOpenAISingleTurnAI(model)` | Gets cached instance |
| `getOpenAISingleTurnTokenStats()` | Returns cumulative token usage |
| `getOpenAISingleTurnTokenDelta()` | Returns last turn's delta |
| `startOpenAISingleTurnRound()` | Resets move history for new round |
| `endOpenAISingleTurnRound()` | Clears move history |

### Claude AI (claude.ts)

**Architecture:**
- Uses `@anthropic-ai/sdk` with Messages API (beta endpoint for structured outputs)
- **Local conversation state management** - messages array maintained client-side
- System instruction contains full Scopa rules, scoring, and prime values
- **Structured outputs via `output_format`** - JSON schema for move selection
- **Extended thinking enabled by default** - 10,000 token budget for deeper reasoning
- Messages array persists within a round for context continuity

**Structured Outputs (replaces tool use):**
```typescript
const MOVE_OUTPUT_SCHEMA = {
  type: 'json_schema',
  schema: {
    type: 'object',
    properties: {
      moveIndex: { type: 'integer', description: '0-based index of the selected move' },
      reasoning: { type: 'string', description: 'Brief explanation' }
    },
    required: ['moveIndex', 'reasoning'],
    additionalProperties: false
  }
};

// Uses beta API with structured outputs
const response = await client.beta.messages.create({
  model, max_tokens, system, messages,
  output_format: MOVE_OUTPUT_SCHEMA,
  thinking: { type: 'enabled', budget_tokens: 10000 },
  betas: ['structured-outputs-2025-11-13']
});
```

**Extended Thinking:**
- Enabled by default via `useExtendedThinking` property
- Budget: 10,000 tokens for thinking
- Skipped when only one valid move (optimization)
- Grammar applies only to direct output, not thinking blocks
- Thinking summary stored in `lastThinking` property

**Messages Array Flow:**
```
1. On each turn: push user message to messages[]
2. Send messages[] to beta API with output_format + thinking
3. Parse JSON from text block (guaranteed by schema)
4. Push assistant text response to messages[]
5. startRound(): clear messages[] → fresh conversation
```

**Key Functions:**

| Function | Description |
|----------|-------------|
| `createClaudeAI(model)` | Creates new Claude AI instance |
| `getClaudeAI(model)` | Gets cached instance (creates if needed) |
| `isClaudeAvailable()` | Checks if API key is configured |
| `fetchClaudeModels()` | Fetches available models from beta API |
| `getClaudeTokenStats()` | Returns cumulative token usage |
| `getClaudeTokenDelta()` | Returns last turn's token delta |
| `resetClaudeTokenStats()` | Resets token counters (for new game) |
| `startClaudeRound()` | Clears messages array for fresh state |
| `endClaudeRound()` | Clears messages array |

**API Comparison (OpenAI Responses → Claude Messages):**

| OpenAI Responses API | Claude Messages API |
|---------------------|---------------------|
| `client.responses.create()` | `client.beta.messages.create()` |
| `conversation: { id }` (server-side) | `messages: Message[]` (client-side) |
| Server manages history | Client manages messages array |
| `text.format.json_schema` | `output_format.schema` + `betas` |
| `response.output_text` | `response.content[0].text` (JSON) |
| `usage.input_tokens` | `usage.input_tokens` |
| `usage.output_tokens` | `usage.output_tokens` |
| `usage.input_tokens_details.cache_write_tokens` | `usage.cache_creation_input_tokens` |
| `usage.input_tokens_details.cached_tokens` | `usage.cache_read_input_tokens` |
| Reasoning included in `output_tokens` | Extended thinking included in `output_tokens` |

**Token Stats Tracked:**

| Stat | Description |
|------|-------------|
| `promptTokens` | Input tokens sent to API |
| `responseTokens` | Output tokens received (includes thinking tokens) |
| `cacheCreationTokens` | Tokens used to create cache |
| `cachedTokens` | Tokens read from cache at the model's discounted rate |
| `totalTokens` | Sum of all tokens |
| `requestCount` | Number of API calls made |
| `roundPromptTokens` | Round-specific input tokens |
| `roundResponseTokens` | Round-specific output tokens |
| `roundTotalTokens` | Round-specific total tokens |
| `roundRequestCount` | Round-specific API calls |

**Note:** Anthropic API does not provide separate `thinking_tokens` field. Extended thinking tokens are included in `output_tokens` and billed together.

**Configuration:**
- API key: `VITE_CLAUDE_API_KEY` environment variable
- Default model: `claude-sonnet-4-5-20250929`
- Fallback: Heuristic AI if API key not available
- Model filtering: Only `claude-*` models from beta models list

### Claude Single-Turn AI (claude-singleturn.ts)

**Architecture:**
- Uses `@anthropic-ai/sdk` with Messages API (beta endpoint)
- **Single-turn mode**: Each request is independent, no messages array
- Full move history included in each prompt via `buildSingleTurnPrompt()`
- Maintains local `roundMoveHistory` and `initialTable` for context reconstruction
- Same structured outputs (`output_format`) as multi-turn
- **No extended thinking** - single-turn uses standard API for faster responses

**Key Differences from Multi-Turn:**

| Multi-Turn (claude.ts) | Single-Turn (claude-singleturn.ts) |
|------------------------|-----------------------------------|
| Manages `messages[]` between turns | No messages - each request independent |
| Stores conversation context | Stores `roundMoveHistory[]` and `initialTable[]` |
| Prompt includes only last opponent move | Prompt includes complete round history |
| Extended thinking enabled (10k budget) | No extended thinking |
| Lower token usage (incremental context) | Higher token usage (full history each turn) |

**Key Functions:**

| Function | Description |
|----------|-------------|
| `createClaudeSingleTurnAI(model)` | Creates new single-turn instance |
| `getClaudeSingleTurnAI(model)` | Gets cached instance |
| `getClaudeSingleTurnTokenStats()` | Returns cumulative token usage |
| `getClaudeSingleTurnTokenDelta()` | Returns last turn's delta |
| `startClaudeSingleTurnRound()` | Resets move history for new round |
| `endClaudeSingleTurnRound()` | Clears move history |

### OpenRouter AI (openrouter.ts, both games)

**Architecture:**
- One key, any model: the user's OpenRouter key pays for whichever catalogue model they pick (OpenAI, Anthropic, Google, DeepSeek, …). Their own vendor keys can be attached on openrouter.ai (Integrations / BYOK) — nothing app-side changes for that.
- Provider layer `src/ai/openrouterProvider.ts` (shared by both games, no SDK, plain `fetch`):
  - `fetchOpenRouterModels()` — the public catalogue (`GET /api/v1/models`, no key), parsed into vendor-grouped `OpenRouterModelInfo` (`:batch` ids and non-text models dropped, per-million prices, `supported_parameters` flags, the `reasoning` block with `mandatory` / `supported_efforts`).
  - `buildOpenRouterRequestBody()` — capability-gated: strict `response_format: json_schema` plus `provider.require_parameters` when the model supports structured outputs, `json_object` when it only supports JSON mode, nothing otherwise (the prompts ask for JSON; the bots parse defensively with `extractJsonObject`).
  - `resolveReasoning()` — maps the app's thinking knob onto the `reasoning` parameter: 'off' switches reasoning off explicitly (`{enabled: false}`, or effort `none` where listed); models the catalogue marks `mandatory` get their lowest effort instead and the pickers label that state "minimum thinking"; 'medium'/'high' = nearest supported effort (ties go up).
  - `withAnthropicCacheBreakpoints()` — for `anthropic/*` models the system prompt and, in multi-turn conversations, the latest user message carry `cache_control: {type: 'ephemeral'}` content parts (Claude only caches at breakpoints; the system prompt is identical across turns and games, the latest-turn breakpoint makes each turn re-read the earlier exchange at the model’s cache-read rate and write only the new tail at 1.25x; single-turn requests mark the system prompt only). Reads/writes show up as `cached_tokens` / `cache_write_tokens` and in the exact cost. Other vendors cache automatically.
  - `openRouterChat()` — bearer key + attribution headers (`HTTP-Referer`, `X-Title`), 5-minute timeout, two retries on 408/429/502/503 and network failures, every error surfaced as `OpenRouterError` (message + HTTP status) for the error badge; error payloads on a 200 are detected too.
  - `parseOpenRouterResponse()` — content (string or parts), visible reasoning (`message.reasoning` or `reasoning_details`), and usage incl. the **exact** `cost` (plus the vendor's charge for BYOK requests) → `costUsd` on the shared token stats; `TokenStatsDisplay` then shows "Cost" instead of "Est. cost".
- Bots: `src/games/scopa/ai/openrouter.ts` (`OpenRouterScopaAI`, multi-turn keeps the round's messages locally and echoes `reasoning_details` back; single-turn rebuilds the round history like the other single-turn bots) and `src/games/briscola/ai/openrouter.ts`. Unusable answers (empty, unparseable, out-of-range index) play the heuristic move, marked with `lastMoveWasFallback` (amber bubble); API errors re-throw for the badge. Every request is bound to a round epoch: `startRound` / `endRound` / `resetTokenStats` (Scopa) / `startMatch` (Briscola, called at round 1 so game totals restart per match) / `cancel` abort the in-flight fetch and a reply that still arrives is dropped as `OpenRouterCancelledError` (the apps already ignore results after a reset); `cancelOpenRouterRequests()` is wired next to every `cancelOnDeviceRequests()` call (game reset, switch, unmount).
- Pickers keep every active selection inside the catalogue (`normalizeOpenRouterSelection`: retired paid id → default paid model, retired free id → first free entry, a free id is never turned into a paid one; Scopa also normalizes both watch seats) — but only against a genuinely fetched catalogue (`isOpenRouterCatalogueLoaded()`); after a failed fetch the pickers show the small built-in fallback list and leave every saved selection alone and `OpenRouterModelOptions` always renders the id in state, flagged "not in the catalogue" when missing, so the dropdown never shows a different model than requests use.
- Scopa's BYOK picker lists `STRONGEST_SCOPA_OPENROUTER_MODEL` (GPT-6.2 Sol, level with Esperto in the benchmark: `docs/decision-models.md`, 2026-12-04) first, under "Strongest in our tests" (`groupOpenRouterModels` moves it out of its vendor's group, so the `<select>` has no duplicate option; nothing is featured when the catalogue lacks it). Briscola's picker features nothing: no model was measured there.
- Key: `openrouterApiKey` / `openrouterKeyValid` in settings (Keychain on iOS via `SECRET_FIELDS`), validated against `GET /api/v1/key`; env fallback `VITE_OPENROUTER_API_KEY`.
- Sign-in (website only): `src/ai/openrouterAuth.ts` runs OpenRouter's OAuth PKCE flow — `startOpenRouterLogin()` stores a verifier in sessionStorage and sends the browser to `https://openrouter.ai/auth` (S256 challenge, callback = the current page); `completeOpenRouterLogin()` on the callback load strips `?code=`, consumes the verifier once and exchanges the code at `POST /api/v1/auth/keys` for an ordinary key. `src/hooks/useOpenRouterLogin.ts` (both apps) completes it once per page load through a broker that hands the result only to a screen still mounted when it resolves (a screen unmounted by a game switch unsubscribes, so it cannot swallow the key), validates the key, stores it through the settings hook and opens Settings; the availability check probes `sessionStorage` inside try/catch because merely touching it throws where storage is denied; the button sits under the OpenRouter field in `SettingsModal`. Hidden in the iOS app (its web view is not a callback target) and in itch builds.
- AI types: `openrouter` / `openrouter-singleturn` (Scopa), opponent name `openrouter` (Briscola); model id in `settings.openrouterModel` (default `openai/gpt-5-mini`).
- Free models (`:free` variants and the `openrouter/free` router, `isFreeOpenRouterModel`) are listed under the **Free AI** category of both pickers next to the proxy's Free AI (GPT-6.2 Sol, `src/ai/freeAI.ts`), router first; the BYOK OpenRouter list holds only paid models. The category is derived from (type, model), so a free model keeps the mode and thinking toggles. Free endpoints share a public quota (429 "Provider returned error" when busy) and an account without purchased credits gets 50 free requests a day; the error badge and a note under the picker say so. The response's `model` field is kept as `servedModel` on the token stats / delta (`TokenTracker.noteServedModel`, only when it differs from the configured id, variant suffixes ignored) and as the bot's `lastServedModel`; the token popup shows an "Answered by" row and the reasoning modal header says "answered by …", so a router pick (`openrouter/free`) is visible per move.

### TokenStatsDisplay Component

Both games use [TokenTracker](../src/ai/tokenTracker.ts) to price each request at the
[standard text rates](../src/ai/pricing.ts) before adding it to the seat's game total.
Long-context prices depend on the size of one prompt. A new round preserves the total
and a new match resets it. The popup shows `estimatedCostUsd` for direct providers,
the reported `costUsd` for OpenRouter, and no cost for Free AI or unknown rates.

| Provider | Input accounting | Output accounting |
|----------|------------------|-------------------|
| OpenAI | Prompt includes cache reads and writes. GPT-5.6 and newer price 30-minute and 12-hour writes separately. | Includes reasoning |
| Claude | Prompt excludes reads and writes. Add both, splitting 5-minute and 1-hour writes. | Includes thinking |
| Gemini | Prompt includes reads. Use the returned model version to resolve floating aliases. | Add thoughts to candidate tokens |

| File | Purpose |
|------|---------|
| `UI/TokenStatsDisplay.tsx` | Compact token icon with hover popup showing detailed stats |
| `UI/TokenStatsDisplay.module.css` | Styling with animated popup transition |

**Props:**

| Prop | Type | Description |
|------|------|-------------|
| `stats` | `GeminiTokenStats \| null` | Token and timing statistics |
| `delta` | `GeminiTokenDelta \| null` | Per-turn delta (optional) |
| `show` | `boolean` | Force display even if no stats |
| `position` | `'top' \| 'bottom'` | Popup direction (`top` = upward) |
| `mode` | `'round' \| 'game'` | Show round-only or cumulative stats |
| `modelName` | `string` | Model name to display when stats not yet available |

**Popup displays:**
- Model name and mode label in header
- Turns, Input, Output, Thought (if >0), Total tokens
- Cached tokens (game mode, if >0)
- Timing: Last turn, Average, Min/Max (game mode)

---

## UI Components (src/components/)

### Card Component

| File | Purpose |
|------|---------|
| `Card/Card.tsx` | Card wrapper with selection states, renders CardImage or CardBack |
| `Card/CardImage.tsx` | WebP-based Neapolitan card graphics (faces + backs) |
| `Card/Card.module.css` | Card styling, hover/selected/highlighted states |

**Neapolitan Card Design:**
- Uses authentic Neapolitan card graphics in WebP format for fast loading
- 40 card WebP files in `public/cards/napoletane/`: `{suit}-{value}.webp`
- Cards converted from SVG sprite at 3x resolution (210×345px) using Lanczos filter
- Total size: ~780KB for all 41 images (40 faces + 1 back)
- Source sprite sheets stored in `local/` (gitignored)
- CardImage.tsx uses `<img>` tags with `pointerEvents: 'none'` and `draggable={false}`
- Card back: Authentic Neapolitan design from `napolitane-back.webp` (44KB)
- Card back uses `--card-back-scale` and `--card-back-offset` CSS variables for sizing
- Card face scaling uses `--card-img-scale` and `--card-img-offset` CSS variables
- Suit SVGs from Wikimedia Commons in `public/cards/napoletane/suits/` for score icons
- The sprite's suit ids are swapped: its `N_spade` groups hold the clubs and
  its `N_club` groups the swords, so `local/napoletane/individual-noborders/
  swords-N.svg` is the source of `public/cards/napoletane/clubs-N.webp` (the
  WebP files were swapped in January 2026; the sources were not renamed).
  The six cards corrected below have their sprite groups under
  `scripts/napoletane/sources/` with the true suit names, so the two fix
  scripts beside them reproduce the committed WebP files byte for byte
- 5 and 7 of clubs corrected 2026-11-08 (GitHub issue #2). The real cards are
  point-symmetric (the bottom row is the top row turned 180° about the card
  centre) and mix handle-up and handle-down batons within a row, some of
  them mirrored; on every cut-end-up baton of the real 5 and 7 the hooked
  tip and the yellow leaf are on opposite sides of the baton. The sprite's 5
  had straight outer batons (the real ones lean, cut ends towards the centre
  line, their tips hooking outward) and its right column standing the wrong
  way up; its 7 had the middle column the wrong way up, the right column
  hooking outward instead of inward and the horizontal baton upside down;
  its 6 matched. Of the sprite's two baton drawings only the handle-up one
  has tip and leaf on opposite sides, so the cut-end-up batons of the 5 and 7
  are that drawing turned upright with its red and green layers swapped (the
  real cards colour whatever is up green). `scripts/napoletane/fix-clubs.py`
  rebuilds the SVGs from `scripts/napoletane/sources/clubs-N.svg` (the
  card's group as extracted from the sprite) against a per-card spec read
  off photos of the real cards, baton by baton (which drawing, mirrored,
  turned; the bottom row is the top row turned 180°), and renders the WebP
  files the way the originals were made: the 70 × 115 CSS px card at 3× in
  headless Chromium, 210 × 345 RGBA. Checked with two measurable features
  per baton, the side of the tip and the side of the leaf relative to the
  baton's axis, against two photographed decks (Dal Negro, and the Commons
  sheet "Carte da gioco napoletane bastoni")
- 3, 5 and 7 of swords corrected 2026-11-08 (same issue, follow-up). The
  sprite's 3 was the real card turned 180° (on the real card the outer hilts
  are at the top, the middle hilt at the bottom and the ribbon a V with its
  vertex at the bottom); on its 5 and 7 the horizontal middle sword had its
  hilt on the left, on the real cards it is on the right. The 2, 4 and 6
  match. `scripts/napoletane/fix-swords.py` turns the 3's whole group about the
  artwork centre and wraps the middle sword's three paths in a group that
  turns (5) or mirrors (7) them about their own centre: both give the same
  silhouette, and the choice makes the grip's hatching run the way it does on
  the real cards (the sprite drew the two swords with opposite hatching).
  Sources `scripts/napoletane/sources/swords-N.svg`, same render recipe.
  Checked sword by sword with a measurable feature, the side of the hilt
  (yellow) relative to the blade (blue) along the sword's axis, which agrees
  with the photos on the untouched 2, 4 and 6

**Siciliane Deck (Phase 19):**
- Suit SVGs from Wikimedia Commons (Tarocco Siciliano) in `public/cards/siciliane/suits/`
- Files: `coins.svg` (148KB), `cups.svg` (162KB), `swords.svg` (29KB), `clubs.svg` (129KB)
- Source: Category:Sicilian_tarot on Wikimedia Commons (public domain)
- Card faces: placeholder (not yet implemented)

**DeckContext (src/contexts/DeckContext.tsx):**
- Provides current deck type (`napoletane` | `siciliane`) to all components
- `DeckProvider` wraps game screens in App.tsx
- `useDeck()` hook returns current deck type
- Used by CardImage, RoundEndScreen icons, and other deck-aware components

### Table Components

| File | Purpose |
|------|---------|
| `Table/PlayerHand.tsx` | Displays player's hand cards (face up for human, face down for CPU), supports drag |
| `Table/TableCards.tsx` | Displays cards on table with valid target highlighting, drop target for drag, dealer deck |
| `Table/CapturedPile.tsx` | Shows captured cards stack with denari count, scopa markers, sette bello indicator |
| `Table/DealerDeck.tsx` | Shows remaining deck with visual stack effect, card count badge |
| `Table/deckSide.ts` | Which side of the table the deck sits on: the dealer's (left when the opponent deals), or the right in landscape windows whose left column has no room for it between the scoreboard and the pile (the height limit grows with the text size). The phone landscape layout has no such column and keeps the dealer's side. Used by the table and by the dealing animation |

### UI Components

| File | Purpose |
|------|---------|
| `UI/PersonIcon.tsx` | SVG person icon for human player (matches AI icon styling) |
| `UI/ScoreBoard.tsx` | Shows scores, round number, target score, turn indicator (CPU first to match board layout) |
| `UI/StartScreen.tsx` | Initial screen with target score selection (11, 16, 21) |
| `UI/RoundEndScreen.tsx` | Score breakdown with Italian names, counts, captured card display with hover highlighting |
| `UI/GameEndScreen.tsx` | Winner announcement with final scores and play again |
| `UI/ScopaCelebration.tsx` | Animated "SCOPA!" overlay with sparkle effects |
| `UI/SetteBelloCelebration.tsx` | Animated gold coin celebration for 7 of coins capture |
| `UI/CpuCardAnimation.tsx` | Card play animation (3D flip reveal, move, capture indicator on player's side) |
| `UI/DealingAnimation.tsx` | Two-phase dealing animation (table cards, then player hands) |
| `UI/SettingsModal.tsx` | Settings panel with target score, animation speed options |
| `UI/RulesModal.tsx` | Comprehensive Scopa rules display (deck, gameplay, scoring, primiera) |
| `UI/GameControls.tsx` | New game, rules, stats, and settings icon buttons |
| `UI/StartCorners.tsx` | Settings, fullscreen and language on both start screens: in the corners on small screens, beside the card from 900px on |
| `UI/FullscreenButton.tsx` | The whole screen for the game and back (`src/platform/fullscreen.ts`): on the start screens beside the gear, in both tables' controls (in the menu of the 3D table on phones; in 2D not on phones, where five buttons fill the row). Website only, and only where the browser can do it, so not on iPhones, nor when the site runs as an installed app |

### Layout Components

| File | Purpose |
|------|---------|
| `Layout/GameLayout.tsx` | CSS Grid layout: CPU top, table center, human bottom, piles on sides; `belowHand` slot for the analysis panel |
| `Layout/useFitBelowHand.ts` | Fits the content of that slot into the room under the hand (see "Analysis panel placement") |
| `Layout/placeBelowHand.ts` | The geometry of that fit on phones held upright: which form of the content goes where between the pile and the controls (no DOM, unit-tested) |

---

## CSS Architecture

**Flexible Width Approach:**
- Modals use `width: fit-content` with `min-width` and `max-width: 90vw`
- Labels use `white-space: nowrap` to prevent wrapping
- No hard-coded max-widths on text - containers grow to fit content
- Ensures long player names (e.g., "Claude Sonnet 4.5 💬") display fully

**Card Selection States:**
- Default: normal shadow
- Hover (non-selected, non-disabled): translateY(-4px), enhanced shadow
- Selected: translateY(-8px), 3px gold border, enhanced shadow
- Highlighted: pulsing 2-4px gold glow animation

**Layout Grid:**
```
+---------------------------+
|        CPU Hand           |
|      (face down)          |
+-------+-----------+-------+
| CPU   |   Table   | Human |
| Pile  |   Cards   | Pile  |
+-------+-----------+-------+
|       Human Hand          |
|       (face up)           |
+---------------------------+
|      Score Board          |
+---------------------------+
```

**Phone landscape layout** (a phone held sideways):
- **Which windows**: a landscape window up to 500px tall that is either up to 960px wide (every iPhone, the widest being 956px, and the short desktop windows that narrow) or driven by touch (the Android phones wider than that). Wider desktop windows of that height keep the desktop layout. CSS cannot share a media query, so every stylesheet with rules for the layout repeats the condition; scripts (`Table/deckSide.ts`, the card animation) take it from `components/Layout/phoneLandscape.ts`, and its test checks that the stylesheets agree with it. `index.css` has a second step for screens up to 400px tall.
- **Sizes**: `index.css` sets the cards (from the window height), the spacing, the root font size and the playing area. The area spans the screen between its safe-area insets, which puts the scoreboard and the piles beside the table and the deck: three rows of cards leave no height for the deck between the scoreboard and the pile.
- **Deck**: its badge and count are out of the table row's flow (`DealerDeck.module.css`), so the row is as tall as the table and the hands sit next to it. That leaves the room under the human hand that the analysis numbers and panel need. The badge sits on the stack, since a scoreboard with a long name reaches over the deck's column.
- **App**: the home indicator's inset is part of the layout's bottom padding and lifts the bottom row; the centre column moves back down by half of it (`GameLayout.module.css`), so the cards stand where they do on the website.

---

## Game Flow (Phase 8 - Completed)

**Human Turn:**
1. Human clicks card in hand to select
2. Valid capture targets highlighted on table
3. Click single table card → auto-executes capture
4. Click multiple table cards → shows sum, "Capture" button when valid
5. Double-click or "Place Card" button → places card (when no capture possible)

**CPU Turn:**
- Random AI selects random card and random valid move
- 500-1000ms delay for "thinking" feel
- Auto-executes move, switches back to human

**Round End:**
- Triggers when deck and hands empty
- `endRound()` awards remaining table cards to last capture player
- Calculates and stores `lastRoundScores` for display
- RoundEndScreen shows breakdown: cards, coins, sette bello, prime, scopas

**Game End:**
- Triggers when either player reaches target score after round
- GameEndScreen shows winner and final scores

**Spectator Mode (Watch Mode - Phase 14):**
- Both players are AI-controlled
- Both hands displayed face-down by default for suspense
- **Clickable hands to toggle visibility**: Click on either player's hand area to show/hide their cards
  - State tracked in `spectatorHandsVisible: { cpu: boolean; human: boolean }`
  - Hover effect on hand area indicates clickability
  - When cards are visible, play animation skips the flip (shows card face-up immediately)
- **AI Reasoning Modal**: When LLM AI cards are visible, a thought bubble icon appears near token stats
  - Click the bubble to pause the game and open a modal showing the AI's last move
  - Modal displays a horizontal game state visualization:
    - Left: AI's hand cards (other cards dimmed, played card highlighted with gold border)
    - Center: Table cards (captured cards highlighted on left side)
    - Right: Opponent's face-down cards
  - Arrow indicators show the flow: AI hand → Table ← Opponent
  - Reasoning text explains the AI's decision
  - Components: ThinkingBubble (clickable icon), ReasoningModal (detailed view)
  - State tracked in `lastMoveData: { cpu: LastMoveData | null; human: LastMoveData | null }`
  - LastMoveData includes: cardPlayed, tableCards, capturedCards, reasoning, otherHandCards, opponentHandCount
  - Non-LLM AIs (random, heuristic, expert) don't provide reasoning
- ScoreBoard shows AI names with "(CPU)" suffix, ordered to match board (top player first)
- Card animation for both players:
  - Card flips near player's hand position (skipped if cards already visible)
  - Moves to table center
  - If capturing, animates toward capture pile
- Pause/Resume controls during spectator mode
- Unified `animatingCard` state tracks current player's animation

---

## Animations (Phase 9 - Completed)

**Framer Motion Integration:**
- Card component uses `motion.div` with spring animations
- PlayerHand uses `AnimatePresence` with staggered delays for deal animation
- TableCards uses `AnimatePresence` for smooth card entry/exit
- Cards have `whileHover` and `whileTap` for interactive feedback
- Dialogs and celebrations (the overlays in `UI/*Modal.tsx`, `ReasoningModal`,
  `ScopaCelebration`, `SetteBelloCelebration`) pass
  `onUpdate={keepOnMainThread}` (`UI/mainThreadMotion.ts`) so framer-motion
  animates their fades and zooms on the main thread instead of handing them
  to the compositor (Web Animations API). With the compositor fade, Chrome
  156 (desktop and Android; Safari was fine) flickered once about a second
  after a dialog opened or closed: the page had gone idle and Chrome repainted
  on its own. Nothing on the page changes at that moment; the fix was found by
  measuring (a frame loop kept the page busy and hid the flicker, a
  compositor-only animation did not) and verified by the user on 2026-11-08.
  Keep the prop on any new overlay with an opacity animation

**Scopa Celebration:**
- ScopaCelebration component triggers when table is cleared
- "SCOPA!" text with pulsing glow effect
- 12 sparkle particles animate outward
- Shows for 1.5 seconds then fades

**Card Animation (Phase 11-12, 14):**
- CpuCardAnimation component shows any player's card being played
- Supports both CPU and human players via `player` prop
- Animation phases: reveal (3D flip in place), moving (to table), capturing (toward pile)
- Uses CSS 3D transforms with backface-visibility for true flip effect
- Two-sided card: CardBack on front, CardImage on back, rotateY to reveal
- Card is removed from player's hand immediately when animation starts
- Position is player-aware: CPU animates from top (-120), human from bottom (+120)
- Capture animates card toward player's capture pile before fading
- Capture indicator ("+X captured") appears on capturing player's side: top (25%) for CPU, bottom (25%) for human

**Sette Bello Celebration (Phase 12):**
- SetteBelloCelebration triggers when 7 of coins is captured
- Gold coin icon with spinning animation
- "SETTE BELLO!" text with golden glow
- 8 gold coin particles animate outward
- Shows for 1.5 seconds then fades

**Dealing Animation (Phase 15):**
- DealingAnimation component with two-phase round start dealing
- Phase 1 (table): 4 cards fly to table (~415ms)
- Pause: 300ms gap for visual separation
- Phase 2 (hands): 6 cards fly to players (~575ms)
- Mid-round dealing skips directly to hands phase
- Uses `useLayoutEffect` for deal detection to prevent flash before animation
- `DealMode` type: `'table' | 'pause' | 'hands'`

**Animation Blocking (Phase 15):**
- `celebrationActive` state tracks full celebration lifecycle
- `isAnimationBlocking` computed from `isDealing`, `celebrationActive`, and `animatingCard`
- Cards are non-draggable during any blocking animation
- Uses `onExitComplete` on AnimatePresence for reliable exit detection
- Fallback timeout (2000ms) ensures state reset even if callback fails

---

## Drag and Drop (Phase 11 - Completed)

**Human Card Drag:**
- Cards in human hand are draggable using Framer Motion's drag
- Drag uses `dragSnapToOrigin: true` to return card if not dropped on valid target
- `isDragging` state highlights table area as drop target
- On drop over table: auto-plays if single valid move, otherwise selects card for target picking

**Implementation:**
- Card component accepts `draggable`, `onDragStart`, `onDragEnd` props
- PlayerHand passes drag handlers to human cards
- TableCards uses `forwardRef` to expose DOM element for drop detection
- App.tsx checks drop position against table bounding rect

---

## Settings & Controls (Phase 10 - Completed)

**useSettings Hook:**
- Persists to localStorage under key `scopa-settings`
- Settings: `defaultTargetScore` (number), `animationSpeed`, `cpuAI`, `deck`, `geminiModel`
- The chosen opponents are remembered: Scopa's in `cpuAI` (watch mode: keys `scopa-spectator-ais` and `scopa-spectator-models`), Briscola's in `briscolaCpuBot`, `briscolaWatch1` and `briscolaWatch2`. In Briscola a saved opponent that cannot play now (its key is gone) is replaced by Furbo without changing what is saved (`whoCanPlay` in `src/games/briscola/opponents.ts`), and a match keeps the opponents, models, thinking level and chat mode it began with, whatever happens to the settings meanwhile
- Both games share the model of each provider (`geminiModel`, `openaiModel`, `claudeModel`, `openrouterModel`) and the thinking level (`thinkingLevel`, with `useThinking` as its on/off). Multi-turn or single-turn: in Scopa part of the opponent's name (`claude-singleturn`), in Briscola one choice for all seats, `briscolaConversationMode`
- Auto-saves on any change

**SettingsModal:**
- Target score selection: preset buttons (11, 16, 21) + custom number input
- Animation speed (fast=0.5x, normal=1x, slow=2x) - affects CPU thinking, flip, move, capture delays
- Card deck selection (Napoletane, Siciliane)
- Opening settings pauses spectator mode; closing restores previous pause state

**GameControls:**
- New game button with confirmation dialog
- Settings button opens modal
- Displayed in scoreboard area

---

## Round End Screen (Phase 12, 15 - Enhanced)

**Score Display:**
- Italian category names: Carte Lungo, Denari, Primiera, Scopa
- Shows actual counts (card count, coin count, prime value) not just 1/0
- Sette Bello shows checkmark (✓) or dash (-)
- Winner of each category highlighted in gold

**Custom SVG Icons (Phase 15, 19):**
- CardsIcon: 3 fanned cards (cream with gray borders)
- CoinIcon: Authentic denari from Wikimedia Commons (deck-aware)
- SetteBelloIcon: Card showing 7 authentic denari coins in 2-1-2-2 pattern (deck-aware)
- PrimieraIcon: Gold 5-pointed star with gradient
- ScopaIcon: Emoji broom (🧹)
- Icons left-aligned with category names in flexbox layout
- CoinIcon and SetteBelloIcon use `useDeck()` context to select correct suit graphics
- Dynamic path: `./cards/${deckType}/suits/coins.svg`

**Captured Cards Display:**
- Card columns on left (human) and right (CPU) sides
- Cards shown in capture order (not sorted)
- 6 cards per row in grid layout (46×69px mini cards)
- Hover over category row to highlight relevant cards:
  - Carte Lungo: all cards
  - Denari: coins suit only
  - Sette Bello: 7 of coins
  - Primiera: best prime card from each suit
  - Scopa: cards that formed scopa captures
- Non-highlighted cards dimmed when hovering

**Scopa Card Tracking:**
- `PlayerState.scopaCaptures: Card[][]` stores cards from each scopa
- Updated in `executeMove` when `isScopa` is true
- Reset in `handleNextRound` when new round starts

---

## MVP Complete!

All 30 phases implemented:
1. Project Setup
2. Core Types & Constants
3. Deck Management
4. Game Rules Engine
5. Scoring System
6. Game State Management
7. UI Components
8. Game Flow Integration
9. Animations
10. Settings & Polish
11. UI Enhancements (Drag & Drop, CPU Animation)
12. UX Polish (Dealer Deck, Enhanced Round Summary, Sette Bello Celebration)
13. AI Refactoring (Random AI, Heuristic AI, AI Selection)
14. Watch Mode (CPU vs CPU Spectator Mode)
15. Animation Timing & UI Polish (Two-phase dealing, Celebration blocking, Custom SVG icons)
16. Authentic Neapolitan Card Graphics (Sprite sheet extraction, standalone SVGs)
17. Card Styling Improvements (CSS variable consolidation, aspect ratio update)
18. Card Asset Optimization (WebP conversion, authentic card back, deck organization)
19. Multiple Deck Support (Siciliane suits, deck-aware UI icons, StartScreen polish)
20. LLM AI Integration (Gemini with chat sessions, token tracking, model selection)
21. Token Stats Enhancements (timing stats, per-player tracking, round vs game modes)
22. UI Polish & Settings (AI icons, flexible widths, custom target score, settings cleanup)
23. OpenAI GPT AI Integration (structured outputs, reasoning tokens, model selection)
24. OpenAI Icon Integration & UI Polish (blossom SVG, AIPlayerLabel, raw model IDs)
25. OpenAI Responses API Migration (server-side conversation state, cleaner code)
26. OpenAI Single-Turn Mode & UI Improvements (single-turn AI, mode toggle button)
27. Claude Anthropic API Integration (Messages API, tool use, multi-turn & single-turn modes)
28. Brand Icons & Custom Dropdown (official logos with brand colors, custom dropdown for SVG icons)
29. Claude Extended Thinking & Structured Outputs (output_format, 10k thinking budget, PersonIcon)
30. Expert AI & Background Simulation (ISMCTS, Web Worker, instant mode, enhanced GameEndScreen)
31. CLI Simulation Tool (standalone script for server-side AI battles, JSON output, LLM support)
32. Sound Effects & Game Statistics (useSound hook, useStats hook, StatsModal, app icon)

33. BYOK (Bring Your Own Key) Support
34. API Key Validation & Error Handling
35. BYOK Deployment (Caddy config, deployment script)
36. UI Polish & Rules Modal
37. Mobile Optimization
38. Browser Zoom Tolerance (100-125%) & PWA Support

**Future Enhancements:**
- Multiplayer support
- More card themes (Siciliane faces, Piacentine deck)
- Undo/redo functionality
- Tutorial mode for new players

---

## BYOK API Key Management (Phase 33-34)

The application supports user-provided API keys stored in localStorage for static deployment. Users can provide their own Gemini, OpenAI, Claude or OpenRouter API keys without any server-side infrastructure.

### API Key Storage

**Settings Structure (useSettings.ts):**
```typescript
interface GameSettings {
  // ... other settings
  geminiApiKey: string;       // User's Gemini API key
  openaiApiKey: string;       // User's OpenAI API key
  claudeApiKey: string;       // User's Claude API key
  openrouterApiKey: string;   // User's OpenRouter API key
  geminiKeyValid: boolean;    // Validation status
  openaiKeyValid: boolean;    // Validation status
  claudeKeyValid: boolean;    // Validation status
  openrouterKeyValid: boolean; // Validation status
}
```

**Validity Functions (useSettings.ts):**
```typescript
export function isGeminiKeyValid(): boolean {
  const settings = loadSettings();
  if (settings.geminiApiKey) {
    return settings.geminiKeyValid;
  }
  return !!import.meta.env.VITE_GEMINI_API_KEY;
}
// Similar for isOpenAIKeyValid(), isClaudeKeyValid(), isOpenRouterKeyValid()
```

### API Key Validation (validateApiKey.ts)

**Validation Functions:**

| Function | Method | Details |
|----------|--------|---------|
| `validateGeminiKey(key)` | API call | Calls `models.list()` endpoint |
| `validateOpenAIKey(key)` | API call | Calls `/models` with Bearer token |
| `validateClaudeKey(key)` | Format check | Validates `sk-ant-` prefix (API call CORS-blocked) |

**ValidationStatus Type:**
```typescript
type ValidationStatus = 'idle' | 'validating' | 'valid' | 'invalid';
```

**SettingsModal Validation Flow:**
1. User enters key → `handleApiKeyChange()` called
2. Cache cleared immediately via `clearCacheForProvider()`
3. Validity flag set to `false` until validation completes
4. Debounced validation (500ms) via `useEffect`
5. Validation runs → status updated (validating → valid/invalid)
6. Validity flag saved to settings on completion

### Cache Invalidation

When an API key changes, cached AI instances must be cleared so the new key is used.

**Clear Functions (each AI module):**

| Function | Module |
|----------|--------|
| `clearGeminiCache()` | gemini.ts |
| `clearGeminiSingleTurnCache()` | gemini-singleturn.ts |
| `clearOpenAICache()` | openai.ts |
| `clearOpenAISingleTurnCache()` | openai-singleturn.ts |
| `clearClaudeCache()` | claude.ts |
| `clearClaudeSingleTurnCache()` | claude-singleturn.ts |

All exported from `ai/index.ts` and called in SettingsModal when key changes.

### Error Handling & Display

**AI Module Error Behavior:**
- AI modules re-throw API errors instead of swallowing them
- App.tsx catches errors and displays via TokenStatsDisplay error badge
- Fallback to heuristic AI when API call fails

**App.tsx Error State:**
```typescript
const [player1ApiError, setPlayer1ApiError] = useState<string | null>(null);
const [player2ApiError, setPlayer2ApiError] = useState<string | null>(null);

// In AI selectMove try-catch:
} catch (err) {
  const errorMessage = err instanceof Error ? err.message : 'API call failed';
  setPlayer2ApiError(errorMessage);
  const fallbackAI = AI_PLAYERS.heuristic;
  moveToExecute = fallbackAI.selectMove({...});
}
```

**TokenStatsDisplay Error Badge:**
```tsx
{error && (
  <div className={styles.errorBadge} title={error} onClick={onDismissError}>
    API Error
  </div>
)}
```

### AI Availability (Race Condition Fix)

**Problem:** StartScreen was reading from localStorage, but localStorage updates in `useEffect` AFTER React render. This caused invalid keys to still show AI as available.

**Solution:** Pass `aiAvailability` as props computed from React state.

**App.tsx:**
```typescript
<StartScreen
  aiAvailability={{
    gemini: (!!settings.geminiApiKey && settings.geminiKeyValid)
            || !!import.meta.env.VITE_GEMINI_API_KEY,
    openai: (!!settings.openaiApiKey && settings.openaiKeyValid)
            || !!import.meta.env.VITE_OPENAI_API_KEY,
    claude: (!!settings.claudeApiKey && settings.claudeKeyValid)
            || !!import.meta.env.VITE_CLAUDE_API_KEY,
  }}
/>
```

**StartScreen:**
```typescript
interface StartScreenProps {
  aiAvailability: {
    gemini: boolean;
    openai: boolean;
    claude: boolean;
  };
}

// Use props instead of localStorage:
const geminiAvailable = aiAvailability.gemini;
```

### AI Hint for Users Without Keys

When no AI providers are available, StartScreen shows a hint with a link to Settings.

**StartScreen.tsx:**
```tsx
{!aiAvailable && onOpenSettings && (
  <div className={styles.aiHint}>
    <span>Want to play against AI?</span>
    <a onClick={onOpenSettings}>Add API keys in Settings</a>
  </div>
)}
```

**CSS (StartScreen.module.css):**
```css
.aiHint {
  text-align: center;
  color: var(--color-text-secondary);
  font-size: 0.85rem;
  margin-top: 0.5rem;
}
.aiHint a {
  color: var(--color-accent);
  cursor: pointer;
  text-decoration: underline;
}
```

### Security Warning

On first API key input each session, a warning popup appears:
- Stored only in browser's localStorage
- Not transmitted to any server
- API calls go directly from browser to AI provider
- Dismissal stored in sessionStorage (reappears next session)

---

## UI Polish (Phase 36)

### Rules Modal

Comprehensive in-game rules accessible from:
- **GameControls**: Question mark (?) button
- **StartScreen**: "View Full Rules" link under Quick Rules

**RulesModal.tsx** displays:
- Overview (what is Scopa)
- The Deck (40 cards, 4 suits: Coins, Cups, Swords, Clubs)
- Setup (3 cards each, 4 on table)
- Gameplay (capture rules, mandatory capture, single card priority)
- Scopa (sweep) explanation
- Scoring table (Carte, Denari, Sette Bello, Primiera, Scopa)
- Primiera values (7=21, 6=18, A=16, 5=15, 4=14, 3=13, 2=12, 8-10=10)

### Layout Stability

**ScoreBoard** - Removed `font-weight: bold` from current player indicator to prevent layout shift. Only color changes to gold now.

**PlayerHand** - Added `min-width: 340px` to prevent layout shift when cards are played (hand shrinking causes adjacent elements to move).

**Controls spacing** - Added `marginLeft: 16px` to controls container for better spacing between hand and "Your turn" label.

### PersonIcon Consistency

Added PersonIcon (human silhouette) to identify human player across all screens:
- ScoreBoard (already had it)
- RoundEndScreen (table headers, card column labels)
- GameEndScreen (final scores, category breakdown, round history)

### Footer

Added copyright footer to both StartScreen and in-game layout:

```
© 2026 Volodymyr Vovchenko. Built with help from Claude Code
```

**Styling:**
- Font size: 0.6875rem (11px)
- Links are bold (`font-weight: 600`)
- Opacity: 0.5 for subtlety
- Links highlight gold on hover

**GameLayout footer** is `position: fixed` at viewport bottom to remain visible at any zoom level.

### Analysis panel placement

The win-odds panel (`Analysis/WinOddsPanel.tsx`) is passed to `GameLayout` as `belowHand` and rendered in a slot inside the human hand's area. The slot is out of flow, so the panel never moves the cards.

It is on screen for the whole match (single player and watch mode, setting on). The last estimate stays until there is a newer one: while cards move, while the opponent thinks and after a round's last card, up to the summary. During a round's deal and until its first estimate the panel says that it is simulating. A card you play already has its odds, so those are shown and nothing is computed again. While the opponent is to lead, the odds are those of the position (Briscola: `opponentToMove` in `ai/winOdds.ts`, kept together by `hooks/useRoundOdds.ts`; Scopa: in `ScopaApp.tsx`). The numbers under the cards belong to a choice and are there on your own turn only.

- **Where**: right under the per-card numbers that hang below the hand, in every layout.
- **The per-card numbers** themselves (`PlayerHand`'s card captions) are plain text on the green table. On the tablecloth, too light and too busy for light text, each sits on a dark pill and none is dimmed: `--card-note-bg`, `--card-note-pad` and `--card-note-dim` among the tablecloth's variables in `index.css`. The pill is never wider than its card, and the slot's offset includes its padding.
- **How big**: the room between the hand and the bottom of the window depends on the window, the text size, the language and the number of rows on the table, so `useFitBelowHand` measures it. It sets `data-fit` on the slot to the first form that fits, and the panel's styles define the forms. It runs after every render and from a `ResizeObserver` on the layout's rows and areas.
- **Wide layouts** (landscape windows, tablets): `0`, `1`, `2` until the panel ends above the credits line: `0` title, figures and fine print on three lines, `1` title and figures on one line with the fine print below, `2` that one line alone. Last resort: if the smallest form still reaches past the bottom of the window (the home indicator inset in the app), the slot is lifted by the excess (`--lift`) over the numbers.
- **Narrow layouts** (portrait windows under 700px wide, which is phones held upright, and the desktop-site rescue; `data-narrow` on the slot): the pile (bottom left) and the controls (bottom right) reach into the room under the hand, so each form is also checked against them. The rules are in `placeBelowHand.ts` (geometry only, with tests):
  - Forms `0` to `7` get narrower as well as shorter: as designed, compact (title above the figures), the figures on two or three lines, the same three without the title, the first figure alone.
  - The slot may move sideways past the pile (`--shift`): up to 24px, beyond that a narrower form is preferred if it shows the same figures.
  - The forms without the title may cover the credits line before the first figure alone is taken.
  - The pile and the buttons are never covered. The turn label is kept clear too (its box if a form allows it, else its text). A label too long to avoid (the opponent thinking, on a short screen) is drawn under the panel, which then takes the form and the place that cover the least of it.
  - If no form fits (three or four rows on the table on a short screen), the panel is hidden (`data-fit="none"`) rather than laid over the numbers under the cards, and returns when there is room.

While the analysis runs, the title and the figures pulse, in every layout: a word for it would make the panel wider at every turn.

The panel's styles hold only its look. Its position is `.belowHand` in `GameLayout.module.css`.

---
