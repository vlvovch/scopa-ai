// The sounds the opponents make instead of a sentence: a laugh, a groan, a
// hum. Written the way a player reads them in the bubble when no voice is
// heard. Each language has its spelling; the recording is the same one, except
// where the sound itself differs ("ow", "ahi"). How it is recorded:
// scripts/voices/README.md; when it is heard: Outbursts.ts.

import type { PersonaId } from '../contract';
import type { Language, LineCue } from './lines';

export interface Noise {
  /** Names the recording (scripts/voices/cast.py). */
  id: string;
  text: Record<Language, string>;
  /** What it answers. Scopa, greeting and the end of a round keep their words, and nobody who thinks is hurried with it. */
  for: readonly LineCue[];
  /** The body shakes with it. */
  laugh?: true;
}

const laugh = true;

export const NOISES: Partial<Record<PersonaId, readonly Noise[]>> = {
  scimmietta: [
    { id: 'giggle', text: { en: 'Hihihi!', it: 'Ihihih!' }, for: ['capture', 'snatched', 'gloat', 'poked'], laugh },
    { id: 'cackle', text: { en: 'Ha ha ha!', it: 'Ah ah ah!' }, for: ['bigCapture', 'snatched', 'gloat', 'setteBello'], laugh },
    { id: 'oohah', text: { en: 'Ooh-ooh-ah-ah!', it: 'Uh-uh-ah-ah!' }, for: ['capture', 'setteBello'] },
    { id: 'eek', text: { en: 'Eek!', it: 'Iiih!' }, for: ['poked', 'robbed', 'oppSetteBello'] },
    { id: 'aww', text: { en: 'Awww…', it: 'Ooooh…' }, for: ['byAHair', 'noCapture', 'resigned'] },
    { id: 'hmpf', text: { en: 'Hmpf!', it: 'Mpf!' }, for: ['robbedAgain', 'resigned'] },
    { id: 'graah', text: { en: 'Graaah!', it: 'Graaah!' }, for: ['robbed', 'robbedAgain', 'oppBigCapture', 'poked'] },
    { id: 'phew', text: { en: 'Phew!', it: 'Fiuu!' }, for: ['relieved'] },
    { id: 'uhoh', text: { en: 'Uh-oh…', it: 'Oh-oh…' }, for: ['noCapture'] },
    { id: 'hum', text: { en: 'Mm-mm-mmm…', it: 'Mmm-mm-mmm…' }, for: ['thinking', 'noCapture'] },
    { id: 'ooh', text: { en: 'Oooh!', it: 'Uuuh!' }, for: ['respect', 'setteBello'] },
  ],
  furbo: [
    { id: 'heh', text: { en: 'Heh heh heh.', it: 'Eh eh eh.' }, for: ['capture', 'gloat'], laugh },
    { id: 'haha', text: { en: 'Ha ha ha!', it: 'Ah ah ah!' }, for: ['bigCapture', 'snatched', 'gloat', 'setteBello'], laugh },
    { id: 'argh', text: { en: 'Arrgh!', it: 'Aargh!' }, for: ['oppBigCapture', 'oppSetteBello', 'robbed', 'robbedAgain', 'byAHair'] },
    { id: 'hmpf', text: { en: 'Hmpf!', it: 'Mpf!' }, for: ['oppCapture', 'robbed', 'poked'] },
    { id: 'phew', text: { en: 'Phew…', it: 'Fiuu…' }, for: ['relieved'] },
    { id: 'mhm', text: { en: 'Mm-hm.', it: 'Mh-mh.' }, for: ['capture', 'respect'] },
    { id: 'hmm', text: { en: 'Hmmm…', it: 'Mmm…' }, for: ['thinking', 'noCapture', 'oppCapture'] },
    { id: 'sigh', text: { en: 'Haah…', it: 'Aah…' }, for: ['noCapture', 'resigned', 'byAHair'] },
    { id: 'oho', text: { en: 'Ohoho!', it: 'Ohoho!' }, for: ['snatched'] },
    { id: 'ow', text: { en: 'Ow!', it: 'Ahi!' }, for: ['poked'] },
  ],
  esperto: [
    { id: 'heh', text: { en: 'Heh… heh… heh.', it: 'Eh… eh… eh.' }, for: ['capture', 'snatched', 'bigCapture', 'gloat'], laugh },
    { id: 'hiss', text: { en: 'Ssss!', it: 'Ssss!' }, for: ['oppBigCapture', 'robbed', 'oppSetteBello', 'poked'] },
    { id: 'hmm', text: { en: 'Hmmm…', it: 'Mmm…' }, for: ['thinking', 'oppCapture', 'noCapture'] },
    { id: 'ahh', text: { en: 'Aaah.', it: 'Aaah.' }, for: ['bigCapture', 'setteBello', 'relieved'] },
    { id: 'sigh', text: { en: 'Haah…', it: 'Aah…' }, for: ['noCapture', 'resigned', 'byAHair', 'relieved'] },
    { id: 'oho', text: { en: 'Oh-ho.', it: 'Ohò.' }, for: ['respect', 'snatched'] },
    { id: 'argh', text: { en: 'Urgh…', it: 'Argh…' }, for: ['robbedAgain', 'byAHair', 'oppBigCapture', 'poked'] },
  ],
  claude: [
    { id: 'haha', text: { en: 'Ha ha ha!', it: 'Ah ah ah!' }, for: ['bigCapture', 'snatched', 'gloat', 'poked'], laugh },
    { id: 'heh', text: { en: 'Heh heh.', it: 'Eh eh.' }, for: ['capture', 'snatched', 'poked'], laugh },
    { id: 'oh', text: { en: 'Oh!', it: 'Oh!' }, for: ['oppBigCapture', 'robbed', 'respect', 'poked'] },
    { id: 'mhm', text: { en: 'Mm-hm!', it: 'Mh-mh!' }, for: ['capture', 'thinking', 'poked'] },
    { id: 'sigh', text: { en: 'Haah…', it: 'Aah…' }, for: ['byAHair', 'noCapture', 'resigned'] },
    { id: 'phew', text: { en: 'Phew!', it: 'Fiuu!' }, for: ['relieved'] },
    { id: 'hmm', text: { en: 'Hmmm…', it: 'Mmm…' }, for: ['thinking'] },
  ],
  gemini: [
    { id: 'giggle', text: { en: 'Hihihi!', it: 'Ihihih!' }, for: ['capture', 'snatched', 'gloat', 'poked'], laugh },
    { id: 'haha', text: { en: 'Ha ha ha!', it: 'Ah ah ah!' }, for: ['bigCapture', 'snatched', 'gloat'], laugh },
    { id: 'ooh', text: { en: 'Oooh!', it: 'Uuuh!' }, for: ['setteBello', 'respect', 'poked'] },
    { id: 'oh', text: { en: 'Oh!', it: 'Oh!' }, for: ['oppBigCapture', 'oppSetteBello', 'robbed', 'poked'] },
    { id: 'hum', text: { en: 'Mm-mm-mmm…', it: 'Mmm-mm-mmm…' }, for: ['thinking'] },
    { id: 'sigh', text: { en: 'Haah…', it: 'Aah…' }, for: ['byAHair', 'resigned', 'noCapture'] },
    { id: 'phew', text: { en: 'Phew!', it: 'Fiuu!' }, for: ['relieved'] },
  ],
  gpt: [
    { id: 'ahem', text: { en: 'Ahem.', it: 'Ehm-ehm.' }, for: ['noCapture', 'oppBigCapture', 'robbed', 'poked'] },
    { id: 'mhm', text: { en: 'Mm-hm.', it: 'Mh-mh.' }, for: ['capture', 'thinking', 'poked'] },
    { id: 'ah', text: { en: 'Ah.', it: 'Ah.' }, for: ['setteBello', 'respect', 'snatched'] },
    { id: 'hmm', text: { en: 'Hmmm.', it: 'Mmm.' }, for: ['thinking'] },
    { id: 'haha', text: { en: 'Ha ha ha.', it: 'Ah ah ah.' }, for: ['bigCapture', 'gloat', 'snatched'], laugh },
    { id: 'sigh', text: { en: 'Haah.', it: 'Aah.' }, for: ['relieved', 'byAHair', 'resigned', 'robbedAgain'] },
  ],
  openrouter: [
    { id: 'cackle', text: { en: 'Ha ha ha ha!', it: 'Ah ah ah ah!' }, for: ['bigCapture', 'gloat', 'snatched'], laugh },
    { id: 'ooh', text: { en: 'Oooh!', it: 'Uuuh!' }, for: ['respect', 'setteBello', 'snatched'] },
    { id: 'argh', text: { en: 'Aargh!', it: 'Argh!' }, for: ['robbed', 'robbedAgain', 'oppBigCapture', 'oppSetteBello', 'byAHair'] },
    { id: 'phew', text: { en: 'Phew!', it: 'Fiuu!' }, for: ['relieved'] },
    { id: 'mhm', text: { en: 'Mm-hm!', it: 'Mh-mh!' }, for: ['capture', 'thinking', 'poked'] },
    { id: 'hmpf', text: { en: 'Hmpf!', it: 'Mpf!' }, for: ['noCapture', 'poked'] },
  ],
  apple: [
    { id: 'giggle', text: { en: 'Hihihi.', it: 'Ihihih.' }, for: ['capture', 'snatched', 'gloat', 'poked'], laugh },
    { id: 'ooh', text: { en: 'Oooh…', it: 'Uuuh…' }, for: ['setteBello', 'respect', 'bigCapture', 'poked'] },
    { id: 'mmm', text: { en: 'Mmmm…', it: 'Mmmh…' }, for: ['thinking', 'capture'] },
    { id: 'sigh', text: { en: 'Haah…', it: 'Aah…' }, for: ['noCapture', 'resigned', 'byAHair'] },
    { id: 'phew', text: { en: 'Phew…', it: 'Fiuu…' }, for: ['relieved'] },
    { id: 'oh', text: { en: 'Oh!', it: 'Oh!' }, for: ['oppBigCapture', 'robbed', 'poked'] },
  ],
};

/** Every spelling of an opponent's sounds in a language. */
export const spellings = (id: PersonaId, language: Language): string[] => (NOISES[id] ?? []).map(({ text }) => text[language]);
