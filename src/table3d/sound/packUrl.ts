// Where the card sounds are. The file gets a hashed name under /assets/, so
// sounds that were made again reach everybody.

const URLS = import.meta.glob<string>('./cards.pack', { query: '?url', import: 'default', eager: true });

/** null: there is no pack, and the games' own sounds stay. */
export const KIT_URL: string | null = URLS['./cards.pack'] ?? null;
