// Android app only: the offer to bring over what the first app (a Trusted Web
// Activity) left in the browser, how it went, and the link on the start screens
// for those who said "not now". docs/android.md; the state is in
// src/platform/previousApp.ts. The look is OtherGameAnnouncement's.

import { useSyncExternalStore } from 'react';
import { useLanguage } from '../../i18n/LanguageContext';
import { useBackButton } from '../../platform/backButton';
import { NATIVE_PLATFORM } from '../../platform/native';
import { previousApp } from '../../platform/previousApp';
import styles from './OtherGameAnnouncement.module.css';

const usePreviousApp = () => useSyncExternalStore(previousApp.subscribe, previousApp.get);

function Dialog() {
  const { t, language } = useLanguage();
  const { dialog, moved } = usePreviousApp();
  const close = () => {
    if (dialog === 'offer') void import('../../platform/previousAppStart').then(({ notNow }) => notNow());
    previousApp.set({ dialog: null });
  };
  useBackButton(dialog !== null, close);
  if (!dialog) return null;
  const s = t.previousApp;
  // Stays open meanwhile: whoever comes back from the browser without the data finds it here
  const bring = () => {
    void import('../../platform/previousAppStart')
      .then(({ bringOver }) => bringOver(language))
      .catch(() => previousApp.set({ dialog: 'failed' }));
  };
  const lines = !moved ? [] : [
    moved.scopa > 0 && s.scopa(moved.scopa),
    moved.briscola > 0 && s.briscola(moved.briscola),
    moved.settings && s.settings,
    moved.apiKeys > 0 && s.apiKeys(moved.apiKeys),
    moved.match === 'moved' && s.match,
  ].filter((line): line is string => !!line);
  const title = dialog === 'offer' ? s.offerTitle : dialog === 'failed' ? s.failedTitle : lines.length ? s.movedTitle : s.emptyTitle;
  return (
    // Over everything, the first-visit chooser and a resumed match included
    <div className={styles.overlay} style={{ zIndex: 1100 }} data-testid="previous-app">
      <div className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="previous-app-title">
        <div className={styles.body}>
          <h3 id="previous-app-title" className={styles.title}>{title}</h3>
          {dialog === 'offer' && <p className={styles.text}>{s.offerBody}</p>}
          {dialog === 'offer' && <p className={styles.text}>{s.offerHow}</p>}
          {dialog === 'failed' && <p className={styles.text}>{s.failedBody}</p>}
          {dialog === 'moved' && (
            <p className={styles.text}>
              {lines.length ? lines.map((line) => <span key={line} style={{ display: 'block' }}>{line}</span>) : s.emptyBody}
            </p>
          )}
          {dialog === 'moved' && moved?.match === 'kept' && <p className={styles.text}>{s.matchKept}</p>}
          {dialog === 'moved' && !!moved?.left && <p className={styles.text}>{s.left(moved.left)}</p>}
          <div className={styles.actions}>
            {dialog === 'moved' ? (
              <button type="button" className={styles.primary} onClick={close} autoFocus>{s.done}</button>
            ) : (
              <>
                <button type="button" className={styles.secondary} onClick={close}>{s.later}</button>
                <button type="button" className={styles.primary} onClick={bring} autoFocus>{dialog === 'failed' ? s.again : s.bring}</button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function PreviousAppImport() {
  return NATIVE_PLATFORM === 'android' ? <Dialog /> : null;
}

function Link() {
  const { t } = useLanguage();
  const { available } = usePreviousApp();
  if (!available) return null;
  return (
    <>
      {' | '}
      <a href="#" role="button" onClick={(e) => { e.preventDefault(); previousApp.set({ dialog: 'offer' }); }}>{t.previousApp.link}</a>
    </>
  );
}

/** The start screens' footer entry: " | " and the link, or nothing. */
export function PreviousAppLink() {
  return NATIVE_PLATFORM === 'android' ? <Link /> : null;
}
