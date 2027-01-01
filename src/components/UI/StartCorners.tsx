// Beside the card of both start screens, in the corners on small screens:
// settings and fullscreen on the left, the language on the right. Inside the
// card, so that they can stand next to it (StartCorners.module.css).

import { useT } from '../../i18n/LanguageContext';
import { FullscreenButton } from './FullscreenButton';
import { LanguageToggle } from './LanguageToggle';
import styles from './StartCorners.module.css';

export function StartCorners({ onOpenSettings }: { onOpenSettings?: () => void }) {
  const t = useT();
  return (
    <>
      <LanguageToggle />
      <div className={styles.left}>
        {onOpenSettings && (
          <button type="button" className={styles.button} onClick={onOpenSettings} title={t.settings.title} aria-label={t.settings.title}>
            ⚙️
          </button>
        )}
        <FullscreenButton className={styles.button} />
      </div>
    </>
  );
}
