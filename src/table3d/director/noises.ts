// The sounds the opponents make instead of a sentence: a laugh, a groan, a
// hum. Written the way a player reads them in the bubble when no voice is
// heard. Each language has its spelling; the recording is the same one, except
// where the sound itself differs ("ow", "ahi"). How it is recorded:
// scripts/voices/README.md; when it is heard: Outbursts.ts.

import type { Act, PersonaId } from '../contract';
import type { Language, LineCue } from './lines';

/**
 * A card nobody overlooks comes to the table (plot.ts, 'noted'). They have a
 * sound every time and no words: it happens once in two rounds of Scopa, and
 * twice in one of Briscola.
 */
export type NotedCue =
  | 'belloDealt'       // the sette bello lies there from the start
  | 'belloOffered'     // the player had to lay it down
  | 'belloGivenUp'     // it had to itself
  | 'trumpTurned'      // Briscola: the ace or the three is the trump card
  | 'ownTrump'         // it plays the ace or the three of trumps
  | 'trumpSpent'       // the player does, for next to nothing: whoever follows gets rid of a small card
  | 'oppTrump';        // the player does, and it hurts

/** What it looks like (lab/voices.lab.ts; in the game it depends on the trick as well: Director.sizeUp). */
export const NOTED_ACTS: Record<NotedCue, Act> = {
  belloDealt: 'oppCapture', belloOffered: 'gloat', belloGivenUp: 'noCapture', trumpTurned: 'oppCapture', ownTrump: 'gloat', trumpSpent: 'respect', oppTrump: 'oppBigCapture',
};
export const isNoted = (cue: SoundCue): cue is NotedCue => cue in NOTED_ACTS;

export type SoundCue = LineCue | NotedCue;

export interface Noise {
  /** Names the recording (scripts/voices/cast.py). */
  id: string;
  text: Record<Language, string>;
  /** What it answers. A scopa, a greeting and the end of a round keep their words, and nobody who thinks is hurried with it. */
  for: readonly SoundCue[];
  /** The body shakes with it. */
  laugh?: true;
}

const laugh = true;

export const NOISES: Partial<Record<PersonaId, readonly Noise[]>> = {
  scimmietta: [
    { id: 'giggle', text: { en: 'Hihihi!', it: 'Ihihih!' }, for: ['capture', 'snatched', 'gloat', 'poked', 'belloOffered'], laugh },
    { id: 'cackle', text: { en: 'Ha ha ha!', it: 'Ah ah ah!' }, for: ['bigCapture', 'snatched', 'gloat', 'setteBello', 'belloOffered', 'ownTrump'], laugh },
    { id: 'oohah', text: { en: 'Ooh-ooh-ah-ah!', it: 'Uh-uh-ah-ah!' }, for: ['capture', 'setteBello', 'belloDealt', 'ownTrump', 'trumpSpent'] },
    { id: 'eek', text: { en: 'Eek!', it: 'Iiih!' }, for: ['poked', 'robbed', 'oppSetteBello', 'oppTrump'] },
    { id: 'aww', text: { en: 'Awww…', it: 'Ooooh…' }, for: ['byAHair', 'noCapture', 'resigned', 'belloGivenUp'] },
    { id: 'hmpf', text: { en: 'Hmpf!', it: 'Mpf!' }, for: ['robbedAgain', 'resigned'] },
    { id: 'graah', text: { en: 'Graaah!', it: 'Graaah!' }, for: ['robbed', 'robbedAgain', 'oppBigCapture', 'poked'] },
    { id: 'phew', text: { en: 'Phew!', it: 'Fiuu!' }, for: ['relieved'] },
    { id: 'uhoh', text: { en: 'Uh-oh…', it: 'Oh-oh…' }, for: ['noCapture', 'belloGivenUp', 'oppTrump'] },
    { id: 'hum', text: { en: 'Mm-mm-mmm…', it: 'Mmm-mm-mmm…' }, for: ['thinking', 'noCapture', 'trumpTurned'] },
    { id: 'ooh', text: { en: 'Oooh!', it: 'Uuuh!' }, for: ['respect', 'setteBello', 'belloDealt', 'trumpTurned', 'trumpSpent'] },
  ],
  furbo: [
    { id: 'heh', text: { en: 'Heh heh heh.', it: 'Eh eh eh.' }, for: ['capture', 'gloat', 'belloOffered', 'ownTrump'], laugh },
    { id: 'haha', text: { en: 'Ha ha ha!', it: 'Ah ah ah!' }, for: ['bigCapture', 'snatched', 'gloat', 'setteBello', 'ownTrump'], laugh },
    { id: 'argh', text: { en: 'Arrgh!', it: 'Aargh!' }, for: ['oppBigCapture', 'oppSetteBello', 'robbed', 'robbedAgain', 'byAHair', 'oppTrump'] },
    { id: 'hmpf', text: { en: 'Hmpf!', it: 'Mpf!' }, for: ['oppCapture', 'robbed', 'poked', 'belloGivenUp', 'oppTrump'] },
    { id: 'phew', text: { en: 'Phew…', it: 'Fiuu…' }, for: ['relieved'] },
    { id: 'mhm', text: { en: 'Mm-hm.', it: 'Mh-mh.' }, for: ['capture', 'respect', 'belloDealt', 'trumpTurned', 'trumpSpent'] },
    { id: 'hmm', text: { en: 'Hmmm…', it: 'Mmm…' }, for: ['thinking', 'noCapture', 'oppCapture', 'trumpTurned'] },
    { id: 'sigh', text: { en: 'Haah…', it: 'Aah…' }, for: ['noCapture', 'resigned', 'byAHair', 'belloGivenUp'] },
    { id: 'oho', text: { en: 'Ohoho!', it: 'Ohoho!' }, for: ['snatched', 'belloDealt', 'belloOffered', 'trumpSpent'] },
    { id: 'ow', text: { en: 'Ow!', it: 'Ahi!' }, for: ['poked'] },
  ],
  esperto: [
    { id: 'heh', text: { en: 'Heh… heh… heh.', it: 'Eh… eh… eh.' }, for: ['capture', 'snatched', 'bigCapture', 'gloat', 'belloOffered', 'ownTrump'], laugh },
    { id: 'hiss', text: { en: 'Ssss!', it: 'Ssss!' }, for: ['oppBigCapture', 'robbed', 'oppSetteBello', 'poked', 'oppTrump'] },
    { id: 'hmm', text: { en: 'Hmmm…', it: 'Mmm…' }, for: ['thinking', 'oppCapture', 'noCapture', 'trumpTurned'] },
    { id: 'ahh', text: { en: 'Aaah.', it: 'Aaah.' }, for: ['bigCapture', 'setteBello', 'relieved', 'belloDealt', 'belloOffered', 'trumpTurned', 'ownTrump', 'trumpSpent'] },
    { id: 'sigh', text: { en: 'Haah…', it: 'Aah…' }, for: ['noCapture', 'resigned', 'byAHair', 'relieved', 'belloGivenUp'] },
    { id: 'oho', text: { en: 'Oh-ho.', it: 'Ohò.' }, for: ['respect', 'snatched', 'belloDealt', 'trumpSpent'] },
    { id: 'argh', text: { en: 'Urgh…', it: 'Argh…' }, for: ['robbedAgain', 'byAHair', 'oppBigCapture', 'poked', 'belloGivenUp', 'oppTrump'] },
  ],
  claude: [
    { id: 'haha', text: { en: 'Ha ha ha!', it: 'Ah ah ah!' }, for: ['bigCapture', 'snatched', 'gloat', 'poked', 'ownTrump'], laugh },
    { id: 'heh', text: { en: 'Heh heh.', it: 'Eh eh.' }, for: ['capture', 'snatched', 'poked', 'belloOffered', 'ownTrump'], laugh },
    { id: 'oh', text: { en: 'Oh!', it: 'Oh!' }, for: ['oppBigCapture', 'robbed', 'respect', 'poked', 'belloDealt', 'belloOffered', 'trumpSpent'] },
    { id: 'mhm', text: { en: 'Mm-hm!', it: 'Mh-mh!' }, for: ['capture', 'thinking', 'poked', 'belloDealt', 'trumpTurned', 'trumpSpent'] },
    { id: 'sigh', text: { en: 'Haah…', it: 'Aah…' }, for: ['byAHair', 'noCapture', 'resigned', 'belloGivenUp', 'oppTrump'] },
    { id: 'phew', text: { en: 'Phew!', it: 'Fiuu!' }, for: ['relieved'] },
    { id: 'hmm', text: { en: 'Hmmm…', it: 'Mmm…' }, for: ['thinking', 'belloGivenUp', 'trumpTurned', 'oppTrump'] },
  ],
  gemini: [
    { id: 'giggle', text: { en: 'Hihihi!', it: 'Ihihih!' }, for: ['capture', 'snatched', 'gloat', 'poked', 'belloOffered', 'ownTrump'], laugh },
    { id: 'haha', text: { en: 'Ha ha ha!', it: 'Ah ah ah!' }, for: ['bigCapture', 'snatched', 'gloat', 'ownTrump'], laugh },
    { id: 'ooh', text: { en: 'Oooh!', it: 'Uuuh!' }, for: ['setteBello', 'respect', 'poked', 'belloDealt', 'belloOffered', 'trumpTurned', 'trumpSpent'] },
    { id: 'oh', text: { en: 'Oh!', it: 'Oh!' }, for: ['oppBigCapture', 'oppSetteBello', 'robbed', 'poked', 'belloDealt', 'belloGivenUp', 'oppTrump'] },
    { id: 'hum', text: { en: 'Mm-mm-mmm…', it: 'Mmm-mm-mmm…' }, for: ['thinking', 'trumpTurned', 'trumpSpent'] },
    { id: 'sigh', text: { en: 'Haah…', it: 'Aah…' }, for: ['byAHair', 'resigned', 'noCapture', 'belloGivenUp', 'oppTrump'] },
    { id: 'phew', text: { en: 'Phew!', it: 'Fiuu!' }, for: ['relieved'] },
  ],
  gpt: [
    { id: 'ahem', text: { en: 'Ahem.', it: 'Ehm-ehm.' }, for: ['noCapture', 'oppBigCapture', 'robbed', 'poked', 'belloGivenUp', 'oppTrump'] },
    { id: 'mhm', text: { en: 'Mm-hm.', it: 'Mh-mh.' }, for: ['capture', 'thinking', 'poked', 'belloDealt', 'belloOffered', 'trumpTurned', 'trumpSpent'] },
    { id: 'ah', text: { en: 'Ah.', it: 'Ah.' }, for: ['setteBello', 'respect', 'snatched', 'belloDealt', 'belloOffered', 'ownTrump', 'trumpSpent'] },
    { id: 'hmm', text: { en: 'Hmmm.', it: 'Mmm.' }, for: ['thinking', 'trumpTurned', 'oppTrump'] },
    { id: 'haha', text: { en: 'Ha ha ha.', it: 'Ah ah ah.' }, for: ['bigCapture', 'gloat', 'snatched', 'ownTrump'], laugh },
    { id: 'sigh', text: { en: 'Haah.', it: 'Aah.' }, for: ['relieved', 'byAHair', 'resigned', 'robbedAgain', 'belloGivenUp'] },
  ],
  openrouter: [
    { id: 'cackle', text: { en: 'Ha ha ha ha!', it: 'Ah ah ah ah!' }, for: ['bigCapture', 'gloat', 'snatched', 'belloOffered', 'ownTrump'], laugh },
    { id: 'ooh', text: { en: 'Oooh!', it: 'Uuuh!' }, for: ['respect', 'setteBello', 'snatched', 'belloDealt', 'belloOffered', 'trumpTurned', 'trumpSpent'] },
    { id: 'argh', text: { en: 'Aargh!', it: 'Argh!' }, for: ['robbed', 'robbedAgain', 'oppBigCapture', 'oppSetteBello', 'byAHair', 'belloGivenUp', 'oppTrump'] },
    { id: 'phew', text: { en: 'Phew!', it: 'Fiuu!' }, for: ['relieved'] },
    { id: 'mhm', text: { en: 'Mm-hm!', it: 'Mh-mh!' }, for: ['capture', 'thinking', 'poked', 'belloDealt', 'trumpTurned', 'ownTrump', 'trumpSpent'] },
    { id: 'hmpf', text: { en: 'Hmpf!', it: 'Mpf!' }, for: ['noCapture', 'poked', 'belloGivenUp', 'oppTrump'] },
  ],
  apple: [
    { id: 'giggle', text: { en: 'Hihihi.', it: 'Ihihih.' }, for: ['capture', 'snatched', 'gloat', 'poked', 'belloOffered', 'ownTrump'], laugh },
    { id: 'ooh', text: { en: 'Oooh…', it: 'Uuuh…' }, for: ['setteBello', 'respect', 'bigCapture', 'poked', 'belloDealt', 'trumpTurned', 'trumpSpent'] },
    { id: 'mmm', text: { en: 'Mmmm…', it: 'Mmmh…' }, for: ['thinking', 'capture', 'belloOffered', 'trumpTurned', 'ownTrump', 'trumpSpent'] },
    { id: 'sigh', text: { en: 'Haah…', it: 'Aah…' }, for: ['noCapture', 'resigned', 'byAHair', 'belloGivenUp', 'oppTrump'] },
    { id: 'phew', text: { en: 'Phew…', it: 'Fiuu…' }, for: ['relieved'] },
    { id: 'oh', text: { en: 'Oh!', it: 'Oh!' }, for: ['oppBigCapture', 'robbed', 'poked', 'belloDealt', 'belloGivenUp', 'oppTrump'] },
  ],
};

/** Every spelling of an opponent's sounds in a language. */
export const spellings = (id: PersonaId, language: Language): string[] => (NOISES[id] ?? []).map(({ text }) => text[language]);
