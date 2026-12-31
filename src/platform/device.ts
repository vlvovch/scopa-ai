// What kind of device is this? Only for defaults and for what Settings offers;
// how quick its graphics chip is the 3D table finds out for itself
// (src/table3d/stage/aptitude.ts).

type Browser = Pick<Navigator, 'userAgent' | 'maxTouchPoints'>;

/** An iPhone or iPad, in a browser or in the app. An iPad says it is a Mac, but no Mac has a touch screen. */
export function isAppleTouchDevice(browser: Browser | undefined = typeof navigator === 'undefined' ? undefined : navigator): boolean {
  if (!browser) return false;
  return /iphone|ipad|ipod/i.test(browser.userAgent) || (/macintosh/i.test(browser.userAgent) && browser.maxTouchPoints > 1);
}

/**
 * An Android phone or tablet, in a browser or in the app. One that shows the
 * desktop site (Chrome does so by itself on large tablets) says it is a Linux
 * computer, and its touch screen gives it away. A Linux laptop with a touch
 * screen is taken for one too.
 */
export function isAndroidDevice(browser: Browser | undefined = typeof navigator === 'undefined' ? undefined : navigator): boolean {
  if (!browser) return false;
  return /android/i.test(browser.userAgent) || (/linux/i.test(browser.userAgent) && browser.maxTouchPoints > 0);
}

/** The widest phone held upright, in the page's pixels; an unfolded one counts as a tablet. */
const WIDEST_PHONE = 600;

/** A phone: used with the finger, on a small screen. The screen counts and not the window, which may be split. */
export function isPhone(
  touched: boolean = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches,
  size: Pick<Screen, 'width' | 'height'> | undefined = typeof screen === 'undefined' ? undefined : screen,
): boolean {
  return touched && size !== undefined && Math.min(size.width, size.height) < WIDEST_PHONE;
}
