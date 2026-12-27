// The labels follow the camera, in every frame. Whoever asks the page for a
// size there makes it lay everything out again, a banner that has just come up
// included.
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import type { TableSnapshot } from '../contract';
import type { TableEngine } from '../TableEngine';
import type { PileFacts, TableHud } from './hud';
import { PlaceLabels } from './PlaceLabels';

const labels = (pile: PileFacts) => {
  const seat = { name: 'Furbo', pile };
  return renderToStaticMarkup(
    <PlaceLabels engine={{} as TableEngine} snapshot={{ deckCount: 12 } as TableSnapshot} hud={{ seats: { human: seat, cpu: seat } } as unknown as TableHud} />,
  );
};

it('does not ask the page for sizes', () => {
  const source = readFileSync(new URL('./PlaceLabels.tsx', import.meta.url), 'utf8');
  expect(source).not.toMatch(/\.(offset|client|scroll)(Width|Height)|getBoundingClientRect/);
});

// Its picture is in no other text: looking for it took longer than all else in the frame of the first scopa
it('has a broom laid out before the first scopa, and none in Briscola', () => {
  expect(labels({ cards: 4, coins: 1, scopas: 0 })).toMatch(/aria-hidden="true">🧹<\/div>$/);
  expect(labels({ cards: 4, points: 11 })).not.toContain('🧹');
});
