// Store check: downloads from Sales and Trends through the App Store Connect API, ratings and
// written reviews from Apple's public lookup, and the App Analytics reports (impressions, product
// page views, conversion, where they come from, deletions, sessions). It reads
// ios/AppStoreConnect.local.env (git-ignored, see the comments there); the private key stays in
// the .p8 file that file points to and is never printed. Search positions and the Google Play
// page are not covered here (docs/app-store.md, "Store checks"). The figures are not for the
// public repository: they go to the git-ignored local/store-checks.md.
//
//   npx tsx scripts/store-check.ts            # the last 30 days (analytics by week beyond 14 days)
//   npx tsx scripts/store-check.ts --days 60
//   npx tsx scripts/store-check.ts --days 95  # analytics since launch (2026-09-29), by week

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

/** Every page of a list from the API (ids in an error message are shortened: they are not secrets, but long). */
async function allPages<T>(url: string, token: string): Promise<T[]> {
  const items: T[] = [];
  for (let next: string | undefined = url; next; ) {
    const response = await fetch(next, { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error(`${new URL(next).pathname.replace(/[0-9a-f-]{20,}/g, '…')}: HTTP ${response.status} ${describe(await errorsOf(response))}`);
    const page = (await response.json()) as { data: T[]; links?: { next?: string } };
    items.push(...page.data);
    next = page.links?.next;
  }
  return items;
}

type Row = Record<string, string>;
interface Instance { processingDate: string; rows: Row[] }

/** Every daily instance of one report under the given requests, each as rows of column → value. */
async function instancesOf(report: { id: string }, token: string): Promise<Instance[]> {
  const instances = await allPages<{ id: string; attributes: { processingDate: string } }>(`${API}/v1/analyticsReports/${report.id}/instances?filter[granularity]=DAILY&limit=200`, token);
  const found: Instance[] = [];
  for (const instance of instances) {
    const segments = await allPages<{ attributes: { url: string } }>(`${API}/v1/analyticsReportInstances/${instance.id}/segments?limit=200`, token);
    const rows: Row[] = [];
    for (const segment of segments) {
      const response = await fetch(segment.attributes.url); // a signed download link: no token
      if (!response.ok) throw new Error(`analytics segment (${instance.attributes.processingDate}): HTTP ${response.status}`);
      const lines = gunzipSync(Buffer.from(await response.arrayBuffer())).toString('utf8').split('\n').filter(Boolean);
      const header = lines[0].split('\t');
      for (const line of lines.slice(1)) {
        const cells = line.split('\t');
        rows.push(Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ''])));
      }
    }
    found.push({ processingDate: instance.attributes.processingDate, rows });
  }
  return found;
}

/**
 * The rows of each day. Instances overlap: the snapshot runs up to the day it was made and the
 * first daily instance repeats its last days with the same numbers (seen 2027-01-01), so each day
 * is taken from one instance only, the most recently processed one that has it.
 */
function rowsByDay(instances: Instance[]): Map<string, Row[]> {
  const chosen = new Map<string, { processingDate: string; rows: Row[] }>();
  for (const instance of instances) {
    const days = new Map<string, Row[]>();
    for (const row of instance.rows) days.set(row.Date, [...(days.get(row.Date) ?? []), row]);
    for (const [day, rows] of days) {
      const current = chosen.get(day);
      if (!current || instance.processingDate > current.processingDate) chosen.set(day, { processingDate: instance.processingDate, rows });
    }
  }
  return new Map([...chosen].map(([day, { rows }]) => [day, rows]));
}

async function analyticsSection(settings: Record<string, string>, token: string, days: number) {
  const missing = ANALYTICS_REQUESTS.some((request) => !settings[request.setting]);
  if (missing && settings.ASC_ADMIN_KEY_ID && settings.ASC_ADMIN_KEY_PATH) await switchOnAnalytics(settings);
  if (!settings.ASC_ANALYTICS_REQUEST_ID) {
    console.log('\nAnalytics reports: not switched on. It needs one request from an Admin key: see the comments in ios/AppStoreConnect.local.env.');
    return;
  }
  // Both requests (the daily one and the history) offer the same reports; each report's instances from both are merged.
  const lists = await Promise.all(ANALYTICS_REQUESTS.map((request) => settings[request.setting]).filter(Boolean).map((id) =>
    allPages<{ id: string; attributes: { name: string } }>(`${API}/v1/analyticsReportRequests/${id}/reports?limit=200`, token)));
  const data = new Map<string, Map<string, Row[]>>();
  for (const name of KEY_REPORTS) {
    const instances = (await Promise.all(lists.map((list) => list.find((report) => report.attributes.name === name)).filter((report) => report !== undefined).map((report) => instancesOf(report, token)))).flat();
    data.set(name, rowsByDay(instances));
  }
  const [discovery, downloads, installs, sessions] = KEY_REPORTS.map((name) => data.get(name)!);

  const today = new Date();
  const dates = Array.from({ length: days }, (_, back) => new Date(today.getTime() - (back + 1) * 86_400_000).toISOString().slice(0, 10)).reverse();
  const byWeek = days > 14;
  const bucketOf = (day: string) => {
    if (!byWeek) return day;
    const date = new Date(`${day}T00:00:00Z`);
    return new Date(date.getTime() - ((date.getUTCDay() + 6) % 7) * 86_400_000).toISOString().slice(0, 10); // that week's Monday
  };
  /** The days a report covers: from its first to its last day with rows; a day inside with no rows is a zero. */
  const covers = (report: Map<string, Row[]>, day: string) => {
    const known = [...report.keys()].sort();
    return known.length > 0 && day >= known[0] && day <= known[known.length - 1];
  };
  const sum = (report: Map<string, Row[]>, inPeriod: string[], column: string, keep: (row: Row) => boolean = () => true) =>
    inPeriod.some((day) => covers(report, day)) ? inPeriod.flatMap((day) => report.get(day) ?? []).filter(keep).reduce((total, row) => total + Number(row[column] || 0), 0) : undefined;

  const impression = (row: Row) => row.Event === 'Impression';
  const firstTime = (row: Row) => row['Download Type'] === 'First-time download';
  const downloaded = (row: Row) => firstTime(row) || row['Download Type'] === 'Redownload';
  const cell = (value: number | undefined, width: number, format = (n: number) => String(n)) => (value === undefined ? '—' : format(value)).padStart(width);
  const line = (label: string, period: string[]) => {
    // Unique devices, summed over the report's rows (Apple's own total can be a little lower: one device can fill two rows).
    const seen = sum(discovery, period, 'Unique Counts', impression);
    const views = sum(discovery, period, 'Unique Counts', (row) => row.Event === 'Page view');
    const fresh = sum(downloads, period, 'Counts', firstTime);
    // Apple's conversion rate: first-time downloads and redownloads over the devices that saw the app,
    // over the days both reports have (downloads come a day before impressions).
    const both = sum(downloads, period.filter((day) => covers(discovery, day)), 'Counts', downloaded);
    const conversion = seen && both !== undefined ? (100 * both) / seen : undefined;
    const deleted = sum(installs, period, 'Counts', (row) => row.Event === 'Delete');
    const opened = sum(sessions, period, 'Sessions');
    const seconds = sum(sessions, period, 'Total Session Duration');
    const minutes = opened && seconds !== undefined ? seconds / opened / 60 : undefined;
    console.log(`${label.padEnd(10)}  ${cell(seen, 11)}  ${cell(views, 10)}  ${cell(fresh, 10)}  ${cell(conversion, 10, (n) => `${n.toFixed(1)}%`)}  ${cell(deleted, 9)}  ${cell(opened, 8)}  ${cell(minutes, 11, (n) => n.toFixed(1))}`);
  };

  console.log(`\nStore listing and use, ${dates[0]} to ${dates[dates.length - 1]} (App Analytics reports${byWeek ? ', weeks from Monday' : ''})\n`);
  console.log(`${byWeek ? 'week of' : 'date'}${' '.repeat(byWeek ? 3 : 6)}  impressions  page views  first-time  conversion  deletions  sessions  min/session`);
  for (const bucket of [...new Set(dates.map(bucketOf))]) line(bucket, dates.filter((day) => bucketOf(day) === bucket));
  line('total', dates);

  const shares = (report: Map<string, Row[]>, column: string, keep: (row: Row) => boolean, key: (row: Row) => string, limit = 6) => {
    const counts = new Map<string, number>();
    for (const row of dates.flatMap((day) => report.get(day) ?? []).filter(keep)) counts.set(key(row), (counts.get(key(row)) ?? 0) + Number(row[column] || 0));
    const total = [...counts.values()].reduce((a, b) => a + b, 0);
    return total ? [...counts].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([name, count]) => `${name} ${Math.round((100 * count) / total)}%`).join(', ') : 'none';
  };
  const source = (row: Row) => row['Source Type'];
  console.log(`\nImpressions by source:          ${shares(discovery, 'Unique Counts', impression, source)}`);
  console.log(`Impressions by country:         ${shares(discovery, 'Unique Counts', impression, (row) => row.Territory)}`);
  console.log(`First-time downloads by source: ${shares(downloads, 'Counts', firstTime, source)}`);
  console.log(`First-time downloads from:      ${shares(downloads, 'Counts', firstTime, (row) => row['Page Type'] === 'No page' ? 'the search or browse list' : row['Page Type'].toLowerCase())}`);
  console.log('Deletions and sessions count only the people who share analytics with developers.');
  const reach = KEY_REPORTS.map((name) => {
    const known = [...data.get(name)!.keys()].sort();
    return `${name.replace(/ Standard$/, '').replace(/^App Store /, '')} ${known.length ? `${known[0]} to ${known[known.length - 1]}` : 'none yet'}`;
  });
  console.log(`Data held: ${reach.join('; ')}`);
}

/** The analytics reports the store check reads: listing impressions and views, downloads, installs and deletions, sessions. */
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
  await analyticsSection(settings, token, days);
}

main().catch((error: unknown) => {
  console.error(`store-check: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
