// Where is this bundle running?
//
// IS_NATIVE_BUILD is a build-time constant (`vite build --mode ios` or
// `--mode android`, see .env.ios and .env.android). It gates everything Capacitor-specific so the website bundles
// keep zero Capacitor code: branches on it are dead-code-eliminated, and
// the native modules are only ever reached through dynamic imports inside
// those branches (src/platform/bootstrap.ts, src/platform/nativeStores.ts).
export const IS_NATIVE_BUILD = import.meta.env.VITE_NATIVE === 'true';

/** Which app this bundle is for, null for the website (which is also what the first Android app showed). */
export const NATIVE_PLATFORM: 'ios' | 'android' | null = !IS_NATIVE_BUILD
  ? null
  : import.meta.env.VITE_NATIVE_PLATFORM === 'android' ? 'android' : 'ios';

/** Whether this build carries the 3D table (src/table3d). */
export const HAS_TABLE_3D = import.meta.env.VITE_TABLE_3D !== 'false';
