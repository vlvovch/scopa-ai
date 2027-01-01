// The apps' own Invite plugin (ios/App/App/InvitePlugin.swift,
// android/.../InvitePlugin.java): the system's share sheet with the
// invitation to an online game. Only imported from native code paths.
import { registerPlugin } from '@capacitor/core';

export interface InvitePlugin {
  /** The place of the button, in CSS pixels: beside it an iPad opens the sheet. */
  share(options: { text: string; url: string; x: number; y: number; width: number; height: number }): Promise<void>;
}

const Invite = registerPlugin<InvitePlugin>('Invite');

export async function shareInvite(text: string, url: string, { x, y, width, height }: DOMRect, plugin: InvitePlugin = Invite): Promise<void> {
  // Without the sheet the code and the link are still there to be copied
  await plugin.share({ text, url, x, y, width, height }).catch((error) => console.warn('[native] no share sheet:', error));
}
