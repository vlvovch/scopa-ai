// Entry point of the venues: the place around the table, and the table itself.

import type { VenueId } from '../contract';
import type { Venue, VenueFactory, VenueOptions } from './Venue';

export { createTable } from './table';

const VENUES: Record<VenueId, () => Promise<{ default: VenueFactory }>> = {
  piazza: () => import('./piazza'),
  osteria: () => import('./osteria'),
  studio: () => import('./studio'),
  terrazza: () => import('./terrazza'),
};

export async function createVenue(id: VenueId, options: VenueOptions): Promise<Venue> {
  return (await VENUES[id]()).default(options);
}
