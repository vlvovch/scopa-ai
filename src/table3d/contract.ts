// The 3D table: types shared by its parts and by the two games.
//
// No three.js and no React here, so the games can import this module
// without pulling the 3D chunk into theirs (src/table3d/Table3D.tsx is the
// lazy seam). The games describe WHAT is on the table (a TableSnapshot, on
// every render); the 3D side works out how to get there and animates it.

import type { Card, CardValue, Suit } from '../games/scopa/types';
import type { AnimationSpeed, DeckType, TableCloth } from '../hooks/useSettings';

export type { Card, CardValue, Suit, DeckType, TableCloth, AnimationSpeed };

/** 'human' sits at the bottom of the screen (the camera's side), 'cpu' across the table. */
export type Seat = 'human' | 'cpu';
export const SEATS: readonly Seat[] = ['human', 'cpu'];
export const otherSeat = (seat: Seat): Seat => (seat === 'human' ? 'cpu' : 'human');

/** One physical card. */
export interface TableCard {
  /** '{suit}-{value}', or any unique placeholder id when the face is unknown. */
  id: string;
  suit: Suit;
  value: CardValue;
  /** The face is a placeholder (multiplayer: the other player's cards). Never show it. */
  hidden?: boolean;
}

export type TablePhase = 'dealing' | 'playing' | 'roundEnd';

/** A card on its way from a hand to the table, as the game's own turn timers see it. */
export interface PlayInProgress {
  seat: Seat;
  card: TableCard;
  /** Cards it takes (Scopa). They are still in `table` until the move is applied. */
  captured: TableCard[];
  /**
   * reveal: chosen, still at the hand; moving: travelling to the table;
   * capturing: the move is applied, the taken cards travel to the pile.
   */
  phase: 'reveal' | 'moving' | 'capturing';
}

export interface PileSnapshot {
  /** Cards won this round, oldest first. In multiplayer they may be `hidden` placeholders. */
  cards: TableCard[];
  /** Scopa: the card that made each scopa lies face up across the pile. */
  scopaCards: TableCard[];
}

/** Briscola: the trick on the table. The same cards are also listed in `table`. */
export interface TrickSnapshot {
  lead: { seat: Seat; card: TableCard } | null;
  follow: { seat: Seat; card: TableCard } | null;
  /** Set while both cards lie on the table before the winner takes them. */
  winner: Seat | null;
}

/** Everything visible on the table at one moment. Built by src/table3d/adapters/. */
export interface TableSnapshot {
  game: 'scopa' | 'briscola';
  /** Changes when a new deck is dealt: all cards go back to the deck first. */
  roundKey: string;
  phase: TablePhase;
  /** Scopa deals the table, pauses, then the hands; Briscola only the hands. */
  dealStage: 'table' | 'pause' | 'hands' | null;
  dealer: Seat;
  /** Whose turn it is (null between turns). */
  turn: Seat | null;
  /** Cards left to draw. Briscola's includes the trump card, the last one drawn. */
  deckCount: number;
  /** Briscola: the trump card under the deck while it is there; null once drawn, and in Scopa. */
  trump: TableCard | null;
  /** Briscola: the trump suit, also once that card is drawn. Left out, it is the card's. */
  trumpSuit?: Suit;
  hands: Record<Seat, TableCard[]>;
  /** Whether that seat's hand shows its faces to the viewer. */
  handFaceUp: Record<Seat, boolean>;
  /** Cards lying face up on the table, in the order the game keeps them. */
  table: TableCard[];
  trick: TrickSnapshot | null;
  piles: Record<Seat, PileSnapshot>;
  play: PlayInProgress | null;
  selection: {
    /** The hand card the player picked. */
    handCardId: string | null;
    /** Table cards it could take. */
    targetIds: string[];
    /** Table cards chosen so far for a capture of several cards. */
    chosenIds: string[];
  };
  /** The viewer may act now (their turn, nothing blocking). */
  canAct: boolean;
  /** Seat that is choosing its move right now (bots and language models). */
  thinking: Seat | null;
  scores: Record<Seat, number>;
  targetScore: number;
  /** Set once the round's result is known. */
  roundResult: { winner: Seat | null; matchWinner: Seat | null } | null;
}

/** What the viewer did. The games route these into the handlers the 2D table uses. */
export interface TableActions {
  onHandCardClick?: (cardId: string) => void;
  onHandCardDoubleClick?: (cardId: string) => void;
  onHandCardDragStart?: (cardId: string) => void;
  /** Released; `overTable` = on the playing surface (else it returns to the hand). */
  onHandCardDrop?: (cardId: string, overTable: boolean) => void;
  onTableCardClick?: (cardId: string) => void;
  onPileClick?: (seat: Seat) => void;
  /** Watch mode: a click on a seat's hand turns its cards face up or down. */
  onHandClick?: (seat: Seat) => void;
}

// ---------------------------------------------------------------------------
// Opponents
// ---------------------------------------------------------------------------

/**
 * Who sits across the table. The CPU bots are animals in the app already
 * (🐒 🦊 🐍); the language models are androids, each with a look of its own;
 * 'maschera' is a person you play online, in a Venetian carnival mask.
 */
export type PersonaId =
  | 'scimmietta'
  | 'furbo'
  | 'esperto'
  | 'gemini'
  | 'gpt'
  | 'claude'
  | 'openrouter'
  | 'apple'
  | 'maschera';

export const PERSONA_IDS: readonly PersonaId[] = [
  'scimmietta', 'furbo', 'esperto', 'gemini', 'gpt', 'claude', 'openrouter', 'apple', 'maschera',
];

/** Where the game takes place. */
export type VenueId = 'piazza' | 'osteria' | 'studio' | 'terrazza';

/** Where each opponent is at home. */
export const HOME_VENUE: Record<PersonaId, VenueId> = {
  scimmietta: 'piazza',
  furbo: 'osteria',
  esperto: 'studio',
  gemini: 'terrazza',
  gpt: 'terrazza',
  claude: 'terrazza',
  openrouter: 'terrazza',
  apple: 'terrazza',
  maschera: 'piazza',
};

/** What can lie on the table. */
export type ClothId = Exclude<TableCloth, 'place'>;
/** The cloth that belongs to each place. */
export const VENUE_CLOTH: Record<VenueId, ClothId> = {
  piazza: 'wine',
  osteria: 'redCheck',
  studio: 'green',
  terrazza: 'lemon',
};
/** The cloth that lies on the table in a place. */
export const clothIn = (venue: VenueId, chosen: TableCloth): ClothId => (chosen === 'place' ? VENUE_CLOTH[venue] : chosen);

/** Lasting expression, set by how the game is going. */
export type Mood = 'neutral' | 'happy' | 'smug' | 'worried' | 'sad' | 'angry' | 'focused';

/** One-off performance, played over whatever the character was doing. */
export type Reaction =
  | 'greet'            // the player sits down / a match starts
  | 'pickUpCards'      // cards dealt: gather them, have a look
  | 'yourTurn'         // small nod towards the player
  | 'capture'          // took cards: content
  | 'bigCapture'       // took a lot, or valuable cards
  | 'scopa'            // cleared the table: triumph
  | 'setteBello'       // took the seven of coins: delight
  | 'noCapture'        // had to lay a card down: small shrug
  | 'oppCapture'       // the player took cards: hm
  | 'oppBigCapture'    // that hurt
  | 'oppScopa'         // the player cleared the table: shock, dismay
  | 'oppSetteBello'    // the player took the seven of coins: "no!"
  | 'impatient'        // the player takes their time
  | 'poked'            // the player clicked on the character
  | 'winRound' | 'loseRound' | 'tieRound'
  | 'winMatch' | 'loseMatch';

/**
 * Performances about more than the last move: who took whose card, what lay
 * there for whom (director/plot.ts finds out). Kept apart from Reaction so
 * that a figure's own complete set of reactions stays complete; whoever has
 * none of its own for these uses the shared ones (rig/feelings.ts).
 */
export type Feeling =
  | 'robbed'           // the player took the very card it had just laid down: "oh"
  | 'robbedAgain'      // the second time in a round: "again?!"
  | 'robbedDespair'    // and once more, and it hurts: comic despair, once in a match
  | 'resigned'         // after that: a tired little shrug
  | 'snatched'         // it took the card the player had just laid down: cheeky thanks
  | 'nervous'          // something dangerous lies on the table while the player chooses
  | 'relieved'         // the player left it there: phew
  | 'gloat'            // the same, with a little smile
  | 'respect'          // a very good move of the player
  | 'byAHair';         // Briscola: a trick lost by one rank

/** Everything a character can be asked to perform. */
export type Act = Reaction | Feeling;

/** What happened between two snapshots; the director turns these into reactions, sounds and camera moves. */
export type TableEvent =
  | { type: 'roundStart' }
  | { type: 'handsDealt' }
  | { type: 'turn'; seat: Seat }
  | { type: 'thinking'; seat: Seat; on: boolean }
  | { type: 'cardPlayed'; seat: Seat; card: TableCard }
  | { type: 'capture'; seat: Seat; cards: TableCard[]; value: number }
  | { type: 'scopa'; seat: Seat }
  | { type: 'setteBello'; seat: Seat }
  | { type: 'trickWon'; seat: Seat; points: number; cards: TableCard[] }
  | { type: 'roundEnd'; winner: Seat | null }
  | { type: 'matchEnd'; winner: Seat };

/** Quality tiers; 'auto' starts from the device and follows the frame rate. */
export type QualityLevel = 'low' | 'medium' | 'high';
export type QualitySetting = 'auto' | QualityLevel;
