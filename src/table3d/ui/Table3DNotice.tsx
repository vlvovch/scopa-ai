import { useEffect } from 'react';
import { useT } from '../../i18n/LanguageContext';
import type { Table3DControl } from './useTable3D';
import styles from './Table3DNotice.module.css';

const SHOWN_MS = 9000;

/** One line on the classic table saying why the 3D one is not there. */
export function Table3DNotice({ table3d: { failure, dismissFailure } }: { table3d: Table3DControl }) {
  const t = useT();
  useEffect(() => {
    if (!failure) return;
    const timer = setTimeout(dismissFailure, SHOWN_MS);
    return () => clearTimeout(timer);
  }, [failure, dismissFailure]);
  if (!failure) return null;
  return (
    <div className={styles.notice} role="status">
      <span>{t.table3d[failure]}</span>
      <button type="button" onClick={dismissFailure} aria-label={t.table3d.dismiss} title={t.table3d.dismiss}>×</button>
    </div>
  );
}
