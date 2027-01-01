// Stored settings from older installs are brought up to date on load:
// the thinking knob from the old boolean, and former default models to
// the current default of their provider (only those, and only once: the
// settings version records that it happened, so a chosen model stays).
import { afterEach, describe, it, expect, vi } from 'vitest';
import { migrateStoredSettings, settingsToStore, tableViewFromSearch } from './useSettings';

describe('migrateStoredSettings', () => {
  it('moves the former default models to the defaults of settings version 2', () => {
    const s = migrateStoredSettings({ geminiModel: 'gemini-3.5-flash', openaiModel: 'gpt-5-mini', openrouterModel: 'openai/gpt-5-mini', thinkingLevel: 'medium' });
    expect(s.geminiModel).toBe('gemini-3.8-flash');
    // Luna, the default of 2026-09: not Sol, today's default at ten times the price
    expect(s.openaiModel).toBe('gpt-5.6-luna');
    expect(s.openrouterModel).toBe('openai/gpt-5.6-luna');
    expect(s.claudeModel).toBe('claude-sonnet-5');
    expect(s.thinkingLevel).toBe('medium');
  });

  it('leaves a model the player chose alone', () => {
    const s = migrateStoredSettings({ geminiModel: 'gemini-3.5-flash-lite', openaiModel: 'gpt-5.5', openrouterModel: 'anthropic/claude-opus-5', thinkingLevel: 'off' });
    expect(s.geminiModel).toBe('gemini-3.5-flash-lite');
    expect(s.openaiModel).toBe('gpt-5.5');
    expect(s.openrouterModel).toBe('anthropic/claude-opus-5');
  });

  it('moves a former default only once: re-selected after the migration, it stays', () => {
    const s = migrateStoredSettings({ geminiModel: 'gemini-3.5-flash', openaiModel: 'gpt-5-mini', openrouterModel: 'openai/gpt-5-mini', settingsVersion: 2 });
    expect(s.geminiModel).toBe('gemini-3.5-flash');
    expect(s.openaiModel).toBe('gpt-5-mini');
    expect(s.openrouterModel).toBe('openai/gpt-5-mini');
  });

  it('stamps the current version on what it returns, so the migration is recorded once saved', () => {
    expect(migrateStoredSettings({ openaiModel: 'gpt-5-mini' }).settingsVersion).toBe(2);
    expect(migrateStoredSettings({}).settingsVersion).toBe(2);
  });

  it('derives the thinking knob for installs that predate it', () => {
    expect(migrateStoredSettings({ useThinking: false }).thinkingLevel).toBe('off');
    expect(migrateStoredSettings({ useThinking: true }).thinkingLevel).toBe('high');
    expect(migrateStoredSettings({}).geminiModel).toBe('gemini-3.8-flash');
  });

  it('keeps installs that predate the 3D table on the classic one', () => {
    const s = migrateStoredSettings({ tableStyle: 'tablecloth', settingsVersion: 2 });
    expect(s.tableView).toBe('2d');
    expect(s.view3dQuality).toBe('auto');
    expect(s.tableStyle).toBe('tablecloth');
    expect(s.tableCloth).toBe('place');
    expect(s.opponentVoice).toBe('speech');
    expect(s.tableMusic).toBe(true);
    expect(s.speechBubbles).toBe(false);
  });

  it("keeps Briscola's opponents, language models too, and replaces names it does not know", () => {
    const before = migrateStoredSettings({ briscolaCpuBot: 'heuristic', settingsVersion: 2 });
    expect([before.briscolaCpuBot, before.briscolaWatch1, before.briscolaWatch2]).toEqual(['heuristic', 'heuristic', 'expert']);
    const kept = migrateStoredSettings({ briscolaCpuBot: 'claude', briscolaWatch1: 'gemini-free', briscolaWatch2: 'random' });
    expect([kept.briscolaCpuBot, kept.briscolaWatch1, kept.briscolaWatch2]).toEqual(['claude', 'gemini-free', 'random']);
    const damaged = migrateStoredSettings({ briscolaCpuBot: 'toString', briscolaWatch1: null, briscolaWatch2: { name: 'claude' } });
    expect([damaged.briscolaCpuBot, damaged.briscolaWatch1, damaged.briscolaWatch2]).toEqual(['heuristic', 'heuristic', 'expert']);
  });

  it("keeps Briscola's single-turn choice and falls back to multi-turn", () => {
    expect(migrateStoredSettings({ briscolaConversationMode: 'singleturn' }).briscolaConversationMode).toBe('singleturn');
    expect(migrateStoredSettings({}).briscolaConversationMode).toBe('multiturn');
    expect(migrateStoredSettings({ briscolaConversationMode: 'conversation' }).briscolaConversationMode).toBe('multiturn');
  });

  it('keeps the chosen table view, quality, cloth, voices, music and bubbles, and replaces values it does not know', () => {
    const kept = migrateStoredSettings({ tableView: '3d', view3dQuality: 'low', tableCloth: 'lemon', opponentVoice: 'murmur', tableMusic: false, speechBubbles: true });
    expect(kept.tableView).toBe('3d');
    expect(kept.view3dQuality).toBe('low');
    expect(kept.tableCloth).toBe('lemon');
    expect(kept.opponentVoice).toBe('murmur');
    expect(kept.tableMusic).toBe(false);
    expect(kept.speechBubbles).toBe(true);
    expect(migrateStoredSettings({ opponentVoice: 'off' }).opponentVoice).toBe('off');
    const damaged = migrateStoredSettings({ tableView: 'vr', view3dQuality: 7, tableCloth: 'velvet', opponentVoice: true, tableMusic: 'loud', speechBubbles: 'yes' });
    expect(damaged.tableView).toBe('2d');
    expect(damaged.view3dQuality).toBe('auto');
    expect(damaged.tableCloth).toBe('place');
    expect(damaged.opponentVoice).toBe('speech');
    expect(damaged.tableMusic).toBe(true);
    expect(damaged.speechBubbles).toBe(false);
    expect(migrateStoredSettings({ tableCloth: null }).tableCloth).toBe('place');
  });

  it('vibrates unless the player has turned it off', () => {
    expect(migrateStoredSettings({}).vibration).toBe(true);
    expect(migrateStoredSettings({ vibration: false }).vibration).toBe(false);
    expect(migrateStoredSettings({ vibration: 'no' }).vibration).toBe(true);
  });
});

describe('what depends on the device', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  const settingsOn = async (device: { userAgent: string; touch: boolean; width: number; height: number }) => {
    vi.resetModules();
    vi.stubGlobal('navigator', { userAgent: device.userAgent, maxTouchPoints: device.touch ? 5 : 0 });
    vi.stubGlobal('screen', { width: device.width, height: device.height });
    vi.stubGlobal('matchMedia', () => ({ matches: device.touch }));
    return import('./useSettings');
  };
  const iPhone = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)', touch: true, width: 393, height: 852 };
  const iPad = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', touch: true, width: 1024, height: 1366 };
  const android = { userAgent: 'Mozilla/5.0 (Linux; Android 16; Pixel 9)', touch: true, width: 412, height: 915 };
  const mac = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', touch: false, width: 1728, height: 1117 };

  it('shows speech bubbles on iPhones and iPads until the player says otherwise', async () => {
    for (const [device, bubbles] of [[iPhone, true], [iPad, true], [android, false], [mac, false]] as const) {
      const { migrateStoredSettings: load } = await settingsOn(device);
      expect(load({}).speechBubbles).toBe(bubbles);
      expect(load({ speechBubbles: !bubbles }).speechBubbles).toBe(!bubbles);
    }
  });

  it('has no high quality on phones, also when it was stored', async () => {
    for (const [device, quality] of [[iPhone, 'auto'], [android, 'auto'], [iPad, 'high'], [mac, 'high']] as const) {
      const { migrateStoredSettings: load, VIEW_3D_QUALITIES } = await settingsOn(device);
      expect(VIEW_3D_QUALITIES.includes('high')).toBe(quality === 'high');
      expect(load({ view3dQuality: 'high' }).view3dQuality).toBe(quality);
      expect(load({ view3dQuality: 'medium' }).view3dQuality).toBe('medium');
    }
  });

  it('knows only the classic table in a build without the 3D one', async () => {
    vi.stubEnv('VITE_TABLE_3D', 'false');
    const { migrateStoredSettings: load, tableViewFromSearch: asked } = await settingsOn(iPhone);
    expect(load({ tableView: '3d' }).tableView).toBe('2d');
    expect(asked('?table=3d')).toBeNull();
  });
});

describe('tableViewFromSearch', () => {
  it('reads the view a link asks for and ignores anything else', () => {
    expect(tableViewFromSearch('?table=3d')).toBe('3d');
    expect(tableViewFromSearch('?join=SCOPA-ABCD&table=2D')).toBe('2d');
    expect(tableViewFromSearch('?table=4d')).toBeNull();
    expect(tableViewFromSearch('')).toBeNull();
  });
});

describe('settingsToStore', () => {
  it('saves everything on the real site, the default view too', () => {
    for (const tableView of ['2d', '3d']) {
      const settings = migrateStoredSettings({ tableView });
      expect(settingsToStore(settings, '2d')).toEqual(settings);
    }
  });

  it('does not save the view the 3D test version opens with as a choice, but saves the other one', () => {
    const settings = migrateStoredSettings({ tableView: '3d', tableCloth: 'lemon' });
    const stored = settingsToStore(settings, '3d');
    expect(stored).not.toHaveProperty('tableView');
    expect({ ...stored, tableView: '3d' }).toEqual(settings);
    // The real site, which reads the same storage
    expect(migrateStoredSettings(stored).tableView).toBe('2d');
    expect(settingsToStore({ ...settings, tableView: '2d' }, '3d').tableView).toBe('2d');
  });
});
