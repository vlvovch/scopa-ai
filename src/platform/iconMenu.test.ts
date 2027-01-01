// The menu of the app's icon is written down three times: for iOS, for
// Android, and in what the web layer makes of its links.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseIncomingLink, type IconChoice } from './links';

const file = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const all = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map((match) => match[1]);

const CHOICES: IconChoice[] = ['scopa', 'briscola', 'friend'];
const RES = 'android/app/src/main/res';

describe("the menu of the app's icon", () => {
  it('offers the same on both systems', () => {
    expect(all(file('ios/App/App/Info.plist'), /ShortcutItemType<\/key>\s*<string>(.*?)</g)).toEqual(CHOICES);
    const shortcuts = file('android/app/src/main/iconMenu/xml-v26/shortcuts.xml');
    expect(all(shortcuts, /android:data="playscopa:\/\/(.*?)"/g)).toEqual(CHOICES);
    expect(all(shortcuts, /android:shortcutId="(.*?)"/g)).toEqual(CHOICES);
  });

  it('leads to links the web layer knows', () => {
    const read = CHOICES.map((choice) => parseIncomingLink(`playscopa://${choice}`));
    expect(read.map(({ friend, game }) => (friend ? 'friend' : game))).toEqual(CHOICES);
  });

  it('speaks both languages', () => {
    for (const language of ['en', 'it']) {
      const [ios] = all(file(`ios/App/App/${language}.lproj/InfoPlist.strings`), /"PlayWithAFriend" = "(.*?)"/g);
      const [android] = all(file(`${RES}/values${language === 'it' ? '-it' : ''}/strings.xml`), /name="shortcut_friend">(.*?)</g);
      expect(ios).toBeTruthy();
      expect(android).toBe(ios);
    }
  });
});
