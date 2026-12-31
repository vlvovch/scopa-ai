// Tells returning players, once, that there is a 3D table: a small window on the
// start screens, in the manner of OtherGameAnnouncement. Who sees it: announced.ts.

import { useEffect, useState } from 'react';
import type { TableView } from '../../hooks/useSettings';
import { useHoldUpdateReload } from '../../hooks/useUpdateReload';
import { useT } from '../../i18n/LanguageContext';
import { useBackButton } from '../../platform/backButton';
import { markTable3DKnown, shouldAnnounceTable3D } from './announced';
import picture from './announcement/table3d-announcement.webp';
import { preloadTable3D } from './load';
import styles from './Table3DAnnouncement.module.css';

interface Table3DAnnouncementProps {
  tableView: TableView;
  /** Only the choice of the table, as with the switch: the match is still theirs to begin. */
  onTry: () => void;
}

export function Table3DAnnouncement({ tableView, onTry }: Table3DAnnouncementProps) {
  const t = useT();
  const [open, setOpen] = useState(() => tableView === '2d' && shouldAnnounceTable3D());
  const close = () => {
    markTable3DKnown();
    setOpen(false);
  };
  useBackButton(open, close);
  useHoldUpdateReload(open);
  // On the window: after a click on the picture or the text nothing in here has the focus
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      markTable3DKnown();
      setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  if (!open) return null;
  return (
    <div className={styles.overlay} onClick={close} data-testid="table3d-announcement">
      <div
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="table3d-announcement-title"
        aria-describedby="table3d-announcement-text"
        onClick={(e) => e.stopPropagation()}
      >
        <img className={styles.picture} src={picture} alt="" width={880} height={550} />
        <div className={styles.body}>
          <h3 id="table3d-announcement-title" className={styles.title}>{t.table3d.announceTitle}</h3>
          <p id="table3d-announcement-text" className={styles.text}>{t.table3d.announceBody}</p>
          <div className={styles.actions}>
            <button type="button" className={styles.secondary} onClick={close}>
              {t.common.announceLater}
            </button>
            <button
              type="button"
              className={styles.primary}
              onClick={() => {
                close();
                // As with the switch: the 3D code comes while the player is still choosing
                preloadTable3D();
                onTry();
              }}
              autoFocus
            >
              {t.table3d.announceTry}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
