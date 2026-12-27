// Character sheets: where each opponent plays, and how it behaves at the
// table. Looks and movement live in characters/<id>/.

import { HOME_VENUE, type Mood, type PersonaId, type VenueId } from '../contract';

export interface VoiceSpec {
  /** Base pitch in Hz, and how far it wanders (semitones). */
  pitch: number;
  range: number;
  /** Syllables per second. */
  pace: number;
  wave: OscillatorType;
  /** Centre of the vowel band in Hz: low = big and dark, high = small and bright. */
  formant: number;
  /** 0..1: breath (hiss) mixed in. */
  breath: number;
  gain: number;
}

/** How it takes what happens at the table. All 0..1 but the moods. */
export interface Temper {
  /** The mood when everything goes well, and when nothing does. */
  winning: Mood;
  losing: Mood;
  /** How much of a feeling is left after a turn. */
  memory: number;
  /** How often it lets on that something it had to leave on the table worries it. */
  nerves: number;
  /** Once the danger is over: a gloating smile rather than a sigh of relief. */
  cheek: number;
  /** A very good move of the player earns respect rather than dismay. */
  gallant: number;
}

export interface Persona {
  venue: VenueId;
  /** CSS colour: name chip, rim light, small touches. */
  accent: string;
  /** Seconds, more or less, before it says something to a player who does not play (Patience.ts). */
  patience: number;
  /** 0..1: how often it comments, and how much it has to say while it waits. */
  talkative: number;
  /** 0..1: how strongly the score shows in its mood. */
  sensitivity: number;
  temper: Temper;
  /** null = makes no sound. */
  voice: VoiceSpec | null;
}

export const PERSONAS: Record<PersonaId, Persona> = {
  scimmietta: {
    venue: HOME_VENUE.scimmietta,
    accent: '#d9423a',
    patience: 9,
    talkative: 0.75,
    sensitivity: 0.35,
    temper: { winning: 'happy', losing: 'sad', memory: 0.6, nerves: 0.45, cheek: 0.3, gallant: 0.35 },
    voice: { pitch: 560, range: 9, pace: 9, wave: 'triangle', formant: 1900, breath: 0.12, gain: 0.5 },
  },
  furbo: {
    venue: HOME_VENUE.furbo,
    accent: '#e0792f',
    patience: 12,
    talkative: 0.6,
    sensitivity: 0.8,
    temper: { winning: 'smug', losing: 'angry', memory: 0.85, nerves: 0.75, cheek: 0.7, gallant: 0.45 },
    voice: { pitch: 210, range: 5, pace: 6.5, wave: 'sawtooth', formant: 1050, breath: 0.08, gain: 0.42 },
  },
  esperto: {
    venue: HOME_VENUE.esperto,
    accent: '#2f9e6b',
    patience: 17,
    talkative: 0.4,
    sensitivity: 0.3,
    temper: { winning: 'smug', losing: 'sad', memory: 0.9, nerves: 0.45, cheek: 0.75, gallant: 0.6 },
    voice: { pitch: 118, range: 3, pace: 4.2, wave: 'sawtooth', formant: 720, breath: 0.55, gain: 0.5 },
  },
  claude: {
    venue: HOME_VENUE.claude,
    accent: '#d97757',
    patience: 18,
    talkative: 0.45,
    sensitivity: 0.45,
    temper: { winning: 'happy', losing: 'sad', memory: 0.75, nerves: 0.6, cheek: 0.1, gallant: 0.75 },
    voice: { pitch: 262, range: 4, pace: 5.5, wave: 'sine', formant: 900, breath: 0.03, gain: 0.55 },
  },
  gemini: {
    venue: HOME_VENUE.gemini,
    accent: '#6f7dff',
    patience: 14,
    talkative: 0.45,
    sensitivity: 0.5,
    temper: { winning: 'happy', losing: 'sad', memory: 0.75, nerves: 0.55, cheek: 0.3, gallant: 0.5 },
    voice: { pitch: 392, range: 7, pace: 7, wave: 'sine', formant: 1500, breath: 0.02, gain: 0.5 },
  },
  gpt: {
    venue: HOME_VENUE.gpt,
    accent: '#7fd6bd',
    patience: 16,
    talkative: 0.4,
    sensitivity: 0.35,
    temper: { winning: 'smug', losing: 'worried', memory: 0.8, nerves: 0.35, cheek: 0.4, gallant: 0.6 },
    voice: { pitch: 294, range: 3, pace: 6, wave: 'triangle', formant: 1150, breath: 0, gain: 0.48 },
  },
  openrouter: {
    venue: HOME_VENUE.openrouter,
    accent: '#b48a3c',
    patience: 10,
    talkative: 0.65,
    sensitivity: 0.6,
    temper: { winning: 'smug', losing: 'angry', memory: 0.7, nerves: 0.7, cheek: 0.45, gallant: 0.35 },
    voice: { pitch: 240, range: 6, pace: 8, wave: 'square', formant: 1300, breath: 0.05, gain: 0.32 },
  },
  apple: {
    venue: HOME_VENUE.apple,
    accent: '#d8c7f0',
    patience: 18,
    talkative: 0.3,
    sensitivity: 0.4,
    temper: { winning: 'happy', losing: 'sad', memory: 0.7, nerves: 0.5, cheek: 0.1, gallant: 0.7 },
    voice: { pitch: 440, range: 4, pace: 5, wave: 'sine', formant: 1400, breath: 0.04, gain: 0.5 },
  },
  // A real person: the app never puts words in their mouth.
  maschera: {
    venue: HOME_VENUE.maschera,
    accent: '#cfa84a',
    patience: Infinity,
    talkative: 0,
    sensitivity: 0.5,
    temper: { winning: 'smug', losing: 'sad', memory: 0.8, nerves: 0.6, cheek: 0.5, gallant: 0.5 },
    voice: null,
  },
};
