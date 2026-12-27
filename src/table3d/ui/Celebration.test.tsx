// The banner comes at the busiest moment there is. It is painted once: only
// what the browser's compositor does by itself may be animated.
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { Celebration } from './Celebration';

const css = readFileSync(new URL('./Celebration.module.css', import.meta.url), 'utf8');

it('leaves its animations to the style sheet', () => {
  const html = renderToStaticMarkup(<Celebration kind="setteBello" show name="Furbo" onComplete={() => {}} />);
  expect(html).toContain('Furbo');
  // framer-motion would work on `style`, and draw the stroke bit by bit
  expect(html).not.toMatch(/style=|dasharray|pathLength/i);
});

it('animates nothing that has to be painted again', () => {
  const frames = [...css.matchAll(/@keyframes \w+ \{(.*?)\n\}/gs)].map(([, body]) => body);
  expect(frames).toHaveLength(4);
  const animated = frames.flatMap((body) => [...body.matchAll(/([\w-]+):/g)].map(([, name]) => name));
  expect(new Set(animated)).toEqual(new Set(['opacity', 'transform']));
});

it('comes in like a spring', () => {
  const [, seconds, list] = /enter ([\d.]+)s linear\(([^)]*)\)/.exec(css)!;
  const values = list.split(',').map(Number);
  const [rate, damping] = [Math.sqrt(300), 17 / 2];
  const swing = Math.sqrt(rate ** 2 - damping ** 2);
  values.slice(0, -1).forEach((value, i) => {
    const t = (i / (values.length - 1)) * Number(seconds);
    const spring = 1 - Math.exp(-damping * t) * (Math.cos(swing * t) + (damping / swing) * Math.sin(swing * t));
    expect(value).toBeCloseTo(spring, 2);
  });
  expect(values[values.length - 1]).toBe(1);
});
