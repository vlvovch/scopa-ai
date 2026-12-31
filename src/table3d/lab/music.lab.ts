// Listening to the music: an opponent's pages, through the player of the game
// (music/Music.ts), and how it makes room for the voice. A page goes on with
// others, as at the table; the line above says which one comes.
//
//   who=furbo|...   lang=it|en (the voice)
//
// "as at the table" begins like a match: some seconds of quiet, then softly.
// From the console: __lab.music.play(3), __lab.speaker.say('Heh heh heh.', () => {}).

import { getTableAudioContext } from '../../hooks/useSound';
import { HOME_VENUE, PERSONA_IDS, type PersonaId } from '../contract';
import { LINES, type Language } from '../director/lines';
import { Music } from '../music/Music';
import { type MusicPack, readMusic } from '../music/pack';
import { musicUrl } from '../music/packUrls';
import { Speaker } from '../speech/Speaker';
import type { LabContext } from './main';

/** Seconds between two lines while the opponent talks. */
const PAUSE = 5;

export default async function musicLab({ params, container, button }: LabContext) {
  const who = (params.get('who') ?? 'furbo') as PersonaId;
  const language: Language = params.get('lang') === 'it' ? 'it' : 'en';
  const venue = HOME_VENUE[who];
  const pack = await openPack(who);

  const caption = document.createElement('p');
  caption.style.cssText = 'position:fixed;top:12px;left:320px;right:12px;margin:0;font:18px sans-serif;color:#fff';
  container.appendChild(caption);
  globalThis.__tableMusic = ({ name, form, seconds }, at) => {
    const wait = Math.max(0, at - getTableAudioContext().currentTime);
    window.setTimeout(() => (caption.textContent = `${name}${form}, ${seconds.toFixed(0)} s`), wait * 1000);
  };

  const speaker = new Speaker();
  const music = new Music(() => speaker.ready);
  speaker.onVoice = (speaking) => music.giveWay(speaking);
  speaker.cast({ persona: who, language, venue, voice: 'speech' });
  const configure = (on: boolean) => music.configure({ on, persona: who, venue });
  configure(true);
  Object.assign(window.__lab, { music, speaker });

  const panel = document.getElementById('panel')!;
  panel.style.cssText = 'top:8px;width:300px;overflow-y:auto;align-content:flex-start';
  const choose = (name: string, options: readonly string[], chosen: string) => {
    const select = document.createElement('select');
    select.append(...options.map((option) => new Option(option, option, false, option === chosen)));
    select.onchange = () => {
      params.set(name, select.value);
      location.search = params.toString();
    };
    panel.appendChild(select);
  };
  const heading = (text: string) => {
    const el = document.createElement('div');
    el.textContent = text;
    el.style.cssText = 'width:100%;margin-top:6px;text-shadow:0 1px 3px #000';
    panel.appendChild(el);
  };
  choose('who', PERSONA_IDS, who);
  choose('lang', ['en', 'it'], language);

  const lines = Object.values(LINES[who]?.[language] ?? {}).flat();
  const speak = () => void speaker.say(lines[Math.floor(Math.random() * lines.length)], () => {});
  let talking = 0;
  button('one line', speak);
  button('talks on and off', () => {
    window.clearInterval(talking);
    talking = talking ? 0 : window.setInterval(speak, PAUSE * 1000);
    if (talking) speak();
  });

  if (!pack) return heading('Nobody has written music for this opponent.');
  button('as at the table', () => {
    void getTableAudioContext().resume();
    music.show('away');
    music.show('seen');
  });
  button('stop', () => {
    window.clearInterval(talking);
    talking = 0;
    speaker.stop();
    music.show('away');
    caption.textContent = '';
  });
  heading(`Made by: ${pack.made}`);
  heading(pack.parts.map(({ name }) => name).join(', '));
  pack.pages.forEach(({ name, form, seconds }, i) =>
    button(`${name}${form}  ${seconds.toFixed(0)}`, () => {
      void (async () => {
        music.show('seen');
        await Promise.all([getTableAudioContext().resume(), music.ready]);
        music.play(i);
      })();
    }));
}

/** Only for what the panel says about it: the player fetches its own. */
async function openPack(who: PersonaId): Promise<MusicPack | null> {
  const url = musicUrl(who);
  if (!url) return null;
  try {
    return readMusic(await (await fetch(url)).arrayBuffer());
  } catch (error) {
    console.error(error);
    return null;
  }
}
