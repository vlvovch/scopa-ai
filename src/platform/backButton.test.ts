import { describe, it, expect, vi } from 'vitest';
import { onBackButton, pressBack } from './backButton';

describe('the back button', () => {
  it('closes what was opened last, one thing per press, and says when nothing is open', () => {
    const settings = vi.fn(() => offSettings());
    const deckPicker = vi.fn(() => offPicker());
    const offSettings = onBackButton(settings);
    const offPicker = onBackButton(deckPicker);
    expect(pressBack()).toBe(true);
    expect(deckPicker).toHaveBeenCalledTimes(1);
    expect(settings).not.toHaveBeenCalled();
    expect(pressBack()).toBe(true);
    expect(settings).toHaveBeenCalledTimes(1);
    expect(pressBack()).toBe(false);
  });

  it('forgets what was closed in another way, also from the middle', () => {
    const lobby = vi.fn();
    const dialog = vi.fn();
    const offLobby = onBackButton(lobby);
    const offDialog = onBackButton(dialog);
    offLobby();
    offLobby();
    expect(pressBack()).toBe(true);
    expect(dialog).toHaveBeenCalledTimes(1);
    expect(lobby).not.toHaveBeenCalled();
    offDialog();
    expect(pressBack()).toBe(false);
  });
});
