// Listening to the voices: an opponent at its table, and everything it can
// say, and the sounds it makes with each of the acts they answer. A click
// performs the act and says exactly this line, through the Speaker of the game
// and with the mouth following it.
//
//   who=furbo|...   lang=it|en   voice=speech|murmur   act=0 (only the voice, no performance)
//   close (the face, to see the lips)
//
// The number beside a line is its length in seconds. From the console:
// __lab.say('poked', 'Giù le mani dal pelo!').

import { Color } from 'three';
import { getTableAudioContext } from '../../hooks/useSound';
import { createCharacter } from '../characters';
import { VENUE_CLOTH, type PersonaId } from '../contract';
import { LINES, type Language, type LineCue } from '../director/lines';
import { isNoted, NOISES, NOTED_ACTS, type SoundCue } from '../director/noises';
import { PERSONAS } from '../director/personas';
import { speechSeconds } from '../director/voice';
import { OPPONENT_SEAT } from '../space';
import { readPack, type VoicePack } from '../speech/pack';
import { packUrl } from '../speech/packUrls';
import { Speaker } from '../speech/Speaker';
import { createTable, createVenue } from '../venues';
import type { LabContext } from './main';

/** Playing all: seconds an act has at least, and between two lines. */
const ACT = 1.6;
const PAUSE = 0.5;

const sleep = (sec: number) => new Promise<void>((done) => window.setTimeout(done, sec * 1000));

export default async function voices({ stage, params, container, button }: LabContext) {
  const { scene, camera, renderer, quality } = stage;
  const who = (params.get('who') ?? 'furbo') as PersonaId;
  const language: Language = params.get('lang') === 'it' ? 'it' : 'en';
  const persona = PERSONAS[who];
  const [venue, table, figure, pack] = await Promise.all([
    createVenue(persona.venue, { renderer, quality, accent: new Color(persona.accent) }),
    createTable({ renderer, quality, cloth: VENUE_CLOTH[persona.venue] }),
    createCharacter(who, { quality }),
    openPack(who, language),
  ]);
  venue.enter(scene);
  figure.object.position.set(OPPONENT_SEAT.x, OPPONENT_SEAT.y, OPPONENT_SEAT.z);
  figure.setHandCount(0);
  scene.add(venue.object, table.object, figure.object);
  stage.onFrame((dt, time) => {
    venue.update(dt, time);
    table.update(dt);
    figure.update(dt, time);
    if (!params.has('close')) return;
    camera.fov = 24;
    camera.updateProjectionMatrix();
    camera.position.set(OPPONENT_SEAT.x, 5.2, 9 + OPPONENT_SEAT.z);
    camera.lookAt(OPPONENT_SEAT.x, 3.7, 0.3 + OPPONENT_SEAT.z);
    camera.updateMatrixWorld();
  });

  const speaker = new Speaker();
  speaker.cast({ persona: who, language, venue: persona.venue, voice: params.get('voice') === 'murmur' ? 'murmur' : 'speech' });

  const caption = document.createElement('p');
  caption.style.cssText = 'position:fixed;top:12px;left:320px;right:12px;margin:0;font:18px sans-serif;color:#fff';
  container.appendChild(caption);

  const sounds = NOISES[who] ?? [];

  /** Performs and says one line; resolves with the seconds it takes to say. */
  const say = async (cue: SoundCue, text: string): Promise<number> => {
    // A click has just allowed the sound, but a new context needs a moment to start
    await Promise.all([getTableAudioContext().resume(), speaker.ready]);
    caption.textContent = `${cue}: ${text}`;
    if (params.get('act') !== '0') {
      figure.setThinking(cue === 'thinking');
      if (cue !== 'thinking') figure.react(isNoted(cue) ? NOTED_ACTS[cue] : cue === 'stillWaiting' ? 'impatient' : cue);
    }
    const murmured = persona.voice ? speechSeconds(text, persona.voice) : 1;
    const speech = speaker.say(text, () => figure.speak(murmured));
    figure.speak(speech?.seconds ?? murmured, speech?.lips, sounds.find((sound) => sound.text[language] === text)?.laugh);
    return speech?.seconds ?? murmured;
  };
  Object.assign(window.__lab, { figure, speaker, say });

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
  choose('who', Object.keys(LINES), who);
  choose('lang', ['en', 'it'], language);

  const book = Object.entries(LINES[who]?.[language] ?? {}) as Array<[LineCue, readonly string[]]>;
  /** Counts up with every click, so that playing all stops at the next one. */
  let run = 0;
  button('play all', () => {
    const mine = ++run;
    void (async () => {
      for (const [cue, texts] of book) {
        for (const text of texts) {
          if (mine !== run) return;
          await sleep(Math.max(ACT, await say(cue, text)) + PAUSE);
        }
      }
    })();
  });
  button('play sounds', () => {
    const mine = ++run;
    void (async () => {
      for (const { text, for: [cue] } of sounds) {
        if (mine !== run) return;
        await sleep(Math.max(ACT, await say(cue, text[language])) + PAUSE);
      }
    })();
  });
  button('stop', () => {
    run++;
    speaker.stop();
    figure.setThinking(false);
  });
  heading(panel, pack ? `Voice made by: ${pack.made}` : 'No voice pack: murmured');
  const choice = (cue: SoundCue, text: string, name = text) => {
    const clip = pack?.clip(text);
    button(clip ? `${name}  ${clip.seconds.toFixed(1)}` : `${name}  (not recorded)`, () => {
      run++;
      void say(cue, text);
    });
  };
  for (const { text, for: cues } of sounds) {
    heading(panel, text[language]);
    for (const cue of cues) choice(cue, text[language], cue);
  }
  for (const [cue, texts] of book) {
    heading(panel, cue);
    for (const text of texts) choice(cue, text);
  }
}

function heading(panel: HTMLElement, text: string): void {
  const el = document.createElement('div');
  el.textContent = text;
  el.style.cssText = 'width:100%;margin-top:6px;text-shadow:0 1px 3px #000';
  panel.appendChild(el);
}

/** Only for what the panel says about it: the Speaker fetches its own. */
async function openPack(who: PersonaId, language: Language): Promise<VoicePack | null> {
  const url = packUrl(who, language);
  if (!url) return null;
  try {
    return readPack(await (await fetch(url)).arrayBuffer());
  } catch (error) {
    console.error(error);
    return null;
  }
}
