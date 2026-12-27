// Who hears the opponent needs no bubble; whoever has the page read out loses
// nothing by that.
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vitest';
import type { TableEngine } from '../TableEngine';
import { SpeechBubble } from './SpeechBubble';

type Line = { id: number; text: string; heard: boolean; wordless: boolean } | null;
const world = vi.hoisted(() => ({ line: null as Line }));

// Effects do not run here, and the engine would say the line in one: it has been said already
vi.mock('react', async (real) => ({
  ...(await real<typeof import('react')>()),
  useState: (initial: unknown) => [initial === null ? world.line : initial, () => {}],
}));

const shown = (always: boolean) => {
  const html = renderToStaticMarkup(<SpeechBubble engine={{} as TableEngine} corners={{ current: null }} always={always} />);
  return { bubble: html.includes('<svg'), text: html.replace(/<[^>]*>/g, ''), hidden: /aria-hidden="true"[^>]*>[^<]*SCOPA/.test(html) };
};

beforeEach(() => {
  world.line = { id: 1, text: 'SCOPA!', heard: true, wordless: false };
});

it('has no bubble for a line that is heard, but its words for a screen reader', () => {
  expect(shown(false)).toEqual({ bubble: false, text: 'SCOPA!', hidden: false });
});

it('has one for a line that is not heard, and for every line if the player wants that', () => {
  expect(shown(true)).toEqual({ bubble: true, text: 'SCOPA!', hidden: false });
  world.line = { id: 1, text: 'SCOPA!', heard: false, wordless: false };
  expect(shown(false)).toEqual({ bubble: true, text: 'SCOPA!', hidden: false });
});

it('writes a laugh down only for somebody who does not hear it, or wants to read everything', () => {
  world.line = { id: 1, text: 'Ha ha!', heard: true, wordless: true };
  expect(shown(false)).toEqual({ bubble: false, text: '', hidden: false });
  expect(shown(true)).toMatchObject({ bubble: true, text: 'Ha ha!' });
  world.line.heard = false;
  expect(shown(false)).toMatchObject({ bubble: true, text: 'Ha ha!' });
});

it('has nothing at all when nobody speaks', () => {
  world.line = null;
  expect(shown(true)).toEqual({ bubble: false, text: '', hidden: false });
});
