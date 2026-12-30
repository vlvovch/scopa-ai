import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Capacitor shells for the iOS and the Android app. The web app is bundled
 * locally (webDir = the `vite build --mode ios` / `--mode android` output);
 * nothing is loaded from a remote server.url, so both games, their bots,
 * cards and sounds work offline from the first launch.
 *
 * The two apps differ in id and bundle, and this file is read once per
 * `cap <command> <platform>` call: the platform named on the command line
 * decides. A `cap sync` without a platform would give the Android project
 * the iOS bundle, so always name one (the npm scripts do).
 *
 * Bundle id: override with CAP_APP_ID at `cap sync` time for another
 * distribution identity (the value is baked into the native project by
 * `cap add`; signing lives in Xcode → Signing & Capabilities, docs/ios.md,
 * and in android/keystore.properties, docs/android.md).
 */
const android = process.argv.includes('android');

const config: CapacitorConfig = {
  // The Android id is the one the app has had on Google Play since its first
  // version, a Trusted Web Activity: with another one it would be a new app.
  appId: process.env.CAP_APP_ID ?? (android ? 'net.vovchenko.scopaai' : 'net.vvlabs.scopa'),
  appName: 'Scopa AI',
  webDir: android ? 'dist-android' : 'dist-ios',
  ios: {
    // Web content extends edge to edge; the app pads with the CSS
    // safe-area insets (index.css `html.native`).
    contentInset: 'never',
    backgroundColor: '#1B5E20',
    allowsLinkPreview: false,
  },
  android: {
    backgroundColor: '#1B5E20',
  },
  plugins: {
    SplashScreen: {
      // Hidden by src/platform/bootstrap.ts once the first frame rendered,
      // so the launch image never gives way to a blank page.
      launchAutoHide: false,
      backgroundColor: '#1B5E20',
      showSpinner: false,
    },
    // The page draws under Android's bars (viewport-fit=cover in index.html) and
    // pads with the insets it is told, from the first layout on. Only there: iOS
    // reads this too, and would change the colour of its status bar.
    ...(android ? { SystemBars: { initialViewportFitValueHint: 'cover', style: 'DARK' } } : {}),
    Keyboard: {
      // The web view shrinks above the keyboard so focused inputs
      // (nickname, join code, API keys) stay visible. iOS only: on Android
      // Capacitor's SystemBars does the same.
      resize: 'native',
    },
  },
};

export default config;
