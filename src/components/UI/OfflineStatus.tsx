// "Available offline" in the website's start-screen footers
// (src/platform/offlineCopy.ts). Until this line existed nothing showed
// whether the offline copy had arrived, so an airplane-mode launch was the
// first anyone learned that it hadn't (Chrome's own "You're offline" page).

import { useT } from '../../i18n/LanguageContext';
import { useOfflineCopy } from '../../platform/offlineCopy';

export function OfflineStatus() {
  const t = useT();
  const state = useOfflineCopy();

  if (!state) return null;
  return (
    <span style={{ opacity: 0.55, fontSize: '0.75em', whiteSpace: 'nowrap' }}>
      {' '}· {state === 'ready' ? t.start.offlineReady : t.start.offlineSaving}
    </span>
  );
}
