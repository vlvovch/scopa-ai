// The loading picture must not flash up over a table that is ready.
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { LoadingTable } from './LoadingTable';

const picture = (fraction: number, done: boolean) =>
  renderToStaticMarkup(<LoadingTable cloth="wine" fraction={fraction} done={done} onGiveUp={() => {}} />);

it('shows nothing at a table that was ready before the first picture', () => {
  expect(picture(1, true)).toBe('');
});

it('says from the start how far a table is that is still being made', () => {
  expect(picture(0.53, false)).toContain('aria-valuenow="53"');
});
