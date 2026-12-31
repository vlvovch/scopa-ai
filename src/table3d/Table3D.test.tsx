import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vitest';
import { Table3D, type Table3DProps } from './Table3D';

const world = vi.hoisted(() => ({ possible: true, loaded: true }));

vi.mock('./ui/load', () => ({
  canShowTable3D: () => world.possible,
  loadedTableView: () => (world.loaded ? () => <p>the view</p> : null),
  loadTableView: () => new Promise(() => {}),
  dropOthers: () => {},
}));

const first = () => renderToStaticMarkup(
  <Table3D {...({ snapshot: { roundKey: 'scopa-1-1' }, opponent: 'furbo', settings: { tableCloth: 'place' }, table3d: { waiting: true } } as unknown as Table3DProps)} />,
);

beforeEach(() => Object.assign(world, { possible: true, loaded: true }));

it('shows a view that has been loaded ahead at once, not a moment later', () => {
  expect(first()).toContain('the view');
});

it('waits for one that has not, and shows none where there cannot be one', () => {
  world.loaded = false;
  expect(first()).not.toContain('the view');
  Object.assign(world, { possible: false, loaded: true });
  expect(first()).not.toContain('the view');
});
