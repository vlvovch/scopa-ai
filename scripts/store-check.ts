// Store check: downloads from Sales and Trends through the App Store Connect API, ratings and
// written reviews from Apple's public lookup, and the state of the analytics reports. It reads
// ios/AppStoreConnect.local.env (git-ignored, see the comments there); the private key stays in
// the .p8 file that file points to and is never printed. Search positions and the Google Play
// page are not covered here: docs/app-store.md describes how they are checked.
//
//   npx tsx scripts/store-check.ts            # the last 30 days
//   npx tsx scripts/store-check.ts --days 60

import { createPrivateKey, sign } from 'node:crypto';
import { appendFileSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const API = 'https://api.appstoreconnect.apple.com';
/** Scopa & Briscola AI on the App Store (the id in its store URL). */
const APP_ID = '6812582287';
const ENV_FILE = fileURLToPath(new URL('../ios/AppStoreConnect.local.env', import.meta.url));

function readSettings(): Record<string, string> {
  const settings: Record<string, string> = {};
  for (const line of readFileSync(ENV_FILE, 'utf8').split('\n')) {
    const match = line.match(/^\s*([A-Z_]+)=(.*)$/);
    if (!match) continue;
    const value = match[2].trim().replace(/^(["'])(.*)\1$/, '$2');
    settings[match[1]] = value.replace(/^\$HOME|^~/, homedir());
  }
  return settings;
}

/** A short-lived token signed with the key (Apple: ES256, at most 20 minutes). */
function tokenFor(keyId: string, keyPath: string, issuer: string): string {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${part({ alg: 'ES256', kid: keyId, typ: 'JWT' })}.${part({ iss: issuer, iat: now, exp: now + 15 * 60, aud: 'appstoreconnect-v1' })}`;
  const key = createPrivateKey(readFileSync(keyPath, 'utf8'));
  return `${unsigned}.${sign('sha256', Buffer.from(unsigned), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
}

interface ApiError { status: string; code?: string; title?: string; detail?: string }
const errorsOf = async (response: Response): Promise<ApiError[]> => {
  try {
    return ((await response.json()) as { errors?: ApiError[] }).errors ?? [];
  } catch {
    return [];
  }
};
const describe = (errors: ApiError[]) => errors.map((e) => `${e.title ?? e.code ?? ''}: ${e.detail ?? ''}`).join(' | ');

// ---------------------------------------------------------------- Sales and Trends

/** Apple's product type identifiers, grouped: 1* new downloads, 3* redownloads, 7* updates (F* = Mac). */
type Kind = 'new' | 'redownload' | 'update' | 'other';
function kindOf(productType: string): Kind {
  const code = productType.replace(/^F/, '');
  if (code.startsWith('1')) return 'new';
  if (code.startsWith('3')) return 'redownload';
  if (code.startsWith('7')) return 'update';
  return 'other';
}

interface SaleRow { date: string; country: string; productType: string; units: number; version: string; device: string }

/** One day's rows for this app; [] when Apple has no report for the day (no units, or not ready yet). */
async function salesOn(day: string, token: string, vendor: string, notes: Map<string, string>): Promise<SaleRow[]> {
  for (const version of ['1_1', '1_0']) {
    const query = new URLSearchParams({
      'filter[frequency]': 'DAILY',
      'filter[reportType]': 'SALES',
      'filter[reportSubType]': 'SUMMARY',
      'filter[vendorNumber]': vendor,
      'filter[reportDate]': day,
      'filter[version]': version,
    });
    const response = await fetch(`${API}/v1/salesReports?${query}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/a-gzip' },
    });
    if (response.ok) {
      const lines = gunzipSync(Buffer.from(await response.arrayBuffer())).toString('utf8').split('\n').filter(Boolean);
      const header = lines[0].split('\t');
      const column = (name: string) => {
        const index = header.indexOf(name);
        if (index < 0) throw new Error(`sales report ${day}: no column "${name}" (columns: ${header.join(', ')})`);
        return index;
      };
      const [appId, units, productType, country, appVersion, device] = ['Apple Identifier', 'Units', 'Product Type Identifier', 'Country Code', 'Version', 'Device'].map(column);
      return lines.slice(1).map((line) => line.split('\t')).filter((cells) => cells[appId] === APP_ID).map((cells) => ({
        date: day,
        country: cells[country],
        productType: cells[productType],
        units: Number(cells[units]),
        version: cells[appVersion],
        device: cells[device],
      }));
    }
    const errors = await errorsOf(response);
    if (response.status === 404) {
      notes.set(day, errors[0]?.detail ?? 'no report');
      return [];
    }
    const wrongVersion = response.status === 400 && /version/i.test(describe(errors));
    if (!wrongVersion) throw new Error(`sales report ${day}: HTTP ${response.status} ${describe(errors)}`);
  }
  throw new Error(`sales report ${day}: no accepted report version`);
}

async function salesSection(days: number, token: string, vendor: string): Promise<string[]> {
  // Apple's report days are Pacific Time and the newest one appears the next morning.
  const today = new Date();
  const dates = Array.from({ length: days }, (_, back) => new Date(today.getTime() - (back + 1) * 86_400_000).toISOString().slice(0, 10)).reverse();
  const notes = new Map<string, string>();
  const rows: SaleRow[] = [];
  for (let start = 0; start < dates.length; start += 6) {
    const batch = await Promise.all(dates.slice(start, start + 6).map((day) => salesOn(day, token, vendor, notes)));
    rows.push(...batch.flat());
  }

  const total = (filter: (row: SaleRow) => boolean) => rows.filter(filter).reduce((sum, row) => sum + row.units, 0);
  console.log(`\nDownloads, ${dates[0]} to ${dates[dates.length - 1]} (Sales and Trends, days in Pacific Time)\n`);
  console.log('date          new  redownloads  updates');
  for (const day of dates) {
    const of = (kind: Kind) => total((row) => row.date === day && kindOf(row.productType) === kind);
    const [fresh, again, updates] = [of('new'), of('redownload'), of('update')];
    if (fresh + again + updates === 0) continue;
    console.log(`${day}  ${String(fresh).padStart(5)}  ${String(again).padStart(11)}  ${String(updates).padStart(7)}`);
  }
  const sums = (['new', 'redownload', 'update', 'other'] as const).map((kind) => total((row) => kindOf(row.productType) === kind));
  console.log(`${'total'.padEnd(10)}  ${String(sums[0]).padStart(5)}  ${String(sums[1]).padStart(11)}  ${String(sums[2]).padStart(7)}${sums[3] ? `   (+${sums[3]} other)` : ''}`);

  const by = (key: (row: SaleRow) => string, kind: Kind) => {
    const counts = new Map<string, number>();
    for (const row of rows) if (kindOf(row.productType) === kind) counts.set(key(row), (counts.get(key(row)) ?? 0) + row.units);
    return [...counts].sort((a, b) => b[1] - a[1]).map(([name, count]) => `${name} ${count}`).join(', ');
  };
  console.log(`\nNew downloads by country: ${by((row) => row.country, 'new') || 'none'}`);
  console.log(`New downloads by device:  ${by((row) => row.device, 'new') || 'none'}`);
  console.log(`Raw product types:        ${by((row) => row.productType, 'new')}; ${by((row) => row.productType, 'redownload')}; ${by((row) => row.productType, 'update')}`);
  const empty = dates.filter((day) => notes.has(day));
  const reasons = [...new Set(notes.values())];
  if (empty.length) console.log(`\nNo report for ${empty.length} of ${dates.length} days. Apple's reason${reasons.length > 1 ? 's' : ''}: ${reasons.join(' / ')}`);
  return [...new Set(rows.map((row) => row.country))];
}

// ---------------------------------------------------------------- Ratings (public, no key)

/** Storefronts that are always looked at; every country with downloads is added to them. */
const STOREFRONTS = ['IT', 'US', 'GB', 'CA', 'AU', 'FR', 'DE', 'ES', 'CH', 'AT', 'NL', 'BE', 'BR', 'AR', 'IE', 'NZ'];

interface Review { 'im:rating': { label: string }; title: { label: string }; updated: { label: string } }

/**
 * Ratings are counted per storefront and the App Store Connect API has no total for them, so
 * this asks Apple's public lookup for each storefront. Written reviews come from the public
 * feed of the storefronts that have ratings.
 */
async function ratingsSection(countries: string[]) {
  const storefronts = [...new Set([...STOREFRONTS, ...countries])];
  const stamp = Date.now();
  const results = await Promise.all(
    storefronts.map(async (country) => {
      try {
        const response = await fetch(`https://itunes.apple.com/lookup?id=${APP_ID}&country=${country.toLowerCase()}&t=${stamp}`);
        const app = ((await response.json()) as { results: Array<{ userRatingCount?: number; averageUserRating?: number }> }).results[0];
        return { country, count: app ? (app.userRatingCount ?? 0) : null, average: app?.averageUserRating ?? 0 };
      } catch {
        return { country, count: null, average: 0 };
      }
    }),
  );
  const rated = results.filter((result) => result.count).sort((a, b) => (b.count ?? 0) - (a.count ?? 0));
  console.log(`\nRatings (Apple's public lookup, ${storefronts.length} storefronts)\n`);
  for (const { country, count, average } of rated) console.log(`  ${country}  ${count} rating${count === 1 ? '' : 's'}, average ${average.toFixed(1)}`);
  const total = rated.reduce((sum, result) => sum + (result.count ?? 0), 0);
  const stars = rated.reduce((sum, result) => sum + (result.count ?? 0) * result.average, 0);
  console.log(total ? `  all  ${total} ratings, average ${(stars / total).toFixed(2)}` : '  none yet');
  const unread = results.filter((result) => result.count === null).map((result) => result.country);
  if (unread.length) console.log(`  no answer or not listed: ${unread.join(', ')}`);

  let written = 0;
  for (const { country } of rated) {
    try {
      const response = await fetch(`https://itunes.apple.com/${country.toLowerCase()}/rss/customerreviews/id=${APP_ID}/sortBy=mostRecent/json`);
      const entry = ((await response.json()) as { feed?: { entry?: Review | Review[] } }).feed?.entry;
      for (const review of entry ? (Array.isArray(entry) ? entry : [entry]) : []) {
        written += 1;
        console.log(`  review, ${country}, ${review.updated.label.slice(0, 10)}: ${review['im:rating'].label} stars, "${review.title.label.slice(0, 70)}"`);
      }
    } catch {
      console.log(`  reviews of ${country}: no answer`);
    }
  }
  if (!written) console.log('  no written reviews');
}

// ---------------------------------------------------------------- Analytics reports

/**
 * Impressions, page views and conversion come from the analytics reports, which have to be
 * switched on once with requests that only an Admin key may send: an ongoing one (daily data
 * from now on) and a one-time snapshot (the data from before). With ASC_ADMIN_KEY_ID and
 * ASC_ADMIN_KEY_PATH in the settings this sends whichever is missing and stores its id;
 * reading the reports afterwards needs the Sales and Reports key only.
 */
const ANALYTICS_REQUESTS = [
  { accessType: 'ONGOING', setting: 'ASC_ANALYTICS_REQUEST_ID', label: 'ongoing', note: 'The ongoing analytics report request of the app (not a secret)' },
  { accessType: 'ONE_TIME_SNAPSHOT', setting: 'ASC_ANALYTICS_SNAPSHOT_ID', label: 'one-time snapshot', note: 'The one-time analytics snapshot request: the data from before (not a secret)' },
] as const;

async function switchOnAnalytics(settings: Record<string, string>) {
  const admin = tokenFor(settings.ASC_ADMIN_KEY_ID, settings.ASC_ADMIN_KEY_PATH, settings.ASC_ISSUER_ID);
  const headers = { Authorization: `Bearer ${admin}`, 'Content-Type': 'application/json' };
  for (const request of ANALYTICS_REQUESTS) {
    if (settings[request.setting]) continue;
    const existing = await fetch(`${API}/v1/apps/${APP_ID}/analyticsReportRequests?filter[accessType]=${request.accessType}`, { headers });
    if (!existing.ok) throw new Error(`analytics requests (${request.label}): HTTP ${existing.status} ${describe(await errorsOf(existing))}`);
    const found = ((await existing.json()) as { data: Array<{ id: string; attributes: { stoppedDueToInactivity: boolean } }> }).data.find((r) => !r.attributes.stoppedDueToInactivity);
    let id: string;
    if (found) {
      id = found.id;
      console.log(`  ${request.label}: a request already exists`);
    } else {
      const created = await fetch(`${API}/v1/analyticsReportRequests`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ data: { type: 'analyticsReportRequests', attributes: { accessType: request.accessType }, relationships: { app: { data: { type: 'apps', id: APP_ID } } } } }),
      });
      if (!created.ok) throw new Error(`switching on the analytics reports (${request.label}): HTTP ${created.status} ${describe(await errorsOf(created))}`);
      id = ((await created.json()) as { data: { id: string } }).data.id;
      console.log(`  ${request.label}: requested; Apple generates the first reports in one to two days`);
    }
    appendFileSync(ENV_FILE, `\n# ${request.note}\n${request.setting}=${id}\n`);
    settings[request.setting] = id;
  }
  console.log('  request ids stored in the settings; the Admin key can be revoked and its two lines removed');
}

async function analyticsSection(settings: Record<string, string>, token: string) {
  console.log('\nAnalytics reports');
  const missing = ANALYTICS_REQUESTS.some((request) => !settings[request.setting]);
  if (missing && settings.ASC_ADMIN_KEY_ID && settings.ASC_ADMIN_KEY_PATH) await switchOnAnalytics(settings);
  if (!settings.ASC_ANALYTICS_REQUEST_ID) {
    console.log('  not switched on. It needs one request from an Admin key: see the comments in ios/AppStoreConnect.local.env.');
    return;
  }
  for (const request of ANALYTICS_REQUESTS) {
    const id = settings[request.setting];
    if (!id) continue;
    const reports = await fetch(`${API}/v1/analyticsReportRequests/${id}/reports?limit=200`, { headers: { Authorization: `Bearer ${token}` } });
    if (!reports.ok) {
      console.log(`  ${request.label}: the reports cannot be listed yet: HTTP ${reports.status} ${describe(await errorsOf(reports))}`);
      continue;
    }
    const list = ((await reports.json()) as { data: Array<{ id: string; attributes: { name: string; category: string } }> }).data;
    console.log(`  ${request.label}: ${list.length} kinds of report`);
    // Of those, the few that answer "how many saw the listing, and how many installed": how many days of data each has.
    for (const name of KEY_REPORTS) {
      const report = list.find((candidate) => candidate.attributes.name === name);
      if (!report) {
        console.log(`    ${name}: not offered`);
        continue;
      }
      const instances = await fetch(`${API}/v1/analyticsReports/${report.id}/instances?filter[granularity]=DAILY&limit=200`, { headers: { Authorization: `Bearer ${token}` } });
      const days = instances.ok ? ((await instances.json()) as { data: unknown[] }).data.length : -1;
      console.log(`    ${name}: ${days < 0 ? `HTTP ${instances.status}` : days ? `${days} days of data` : 'no data yet (the first takes one to two days)'}`);
    }
  }
}

/** The analytics reports the store check is going to read: listing views and impressions, downloads, installs and deletions, sessions. */
const KEY_REPORTS = [
  'App Store Discovery and Engagement Standard',
  'App Downloads Standard',
  'App Store Installation and Deletion Standard',
  'App Sessions Standard',
];

async function main() {
  const settings = readSettings();
  for (const name of ['ASC_ISSUER_ID', 'ASC_REPORTS_KEY_ID', 'ASC_REPORTS_KEY_PATH', 'ASC_VENDOR_NUMBER']) {
    if (!settings[name]) throw new Error(`${name} is empty in ${path.relative(process.cwd(), ENV_FILE)}`);
  }
  const daysArg = process.argv.indexOf('--days');
  const days = daysArg > 0 ? Number(process.argv[daysArg + 1]) : 30;
  if (!Number.isInteger(days) || days < 1 || days > 365) throw new Error('--days takes a whole number from 1 to 365');
  const token = tokenFor(settings.ASC_REPORTS_KEY_ID, settings.ASC_REPORTS_KEY_PATH, settings.ASC_ISSUER_ID);
  const countries = await salesSection(days, token, settings.ASC_VENDOR_NUMBER);
  await ratingsSection(countries);
  await analyticsSection(settings, token);
}

main().catch((error: unknown) => {
  console.error(`store-check: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
