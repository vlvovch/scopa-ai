// The choice of an opponent on the start screens while the 3D table is
// chosen: the three CPU opponents by their portraits, a language model by its
// dropdowns, beside the figure that will sit there. With the classic table the
// start screens have only the dropdowns.

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { ExtendedAIType } from '../../games/scopa/ai';
import { useT } from '../../i18n/LanguageContext';
import { askForPortraits, PORTRAIT_SIZE, portraitOf } from './portraits';
import styles from './OpponentSeat.module.css';

export type CpuBot = 'random' | 'heuristic' | 'expert';

export interface CpuChoice {
  bot: CpuBot;
  name: string;
  /** Stands in for a portrait that does not load. */
  icon: string;
  /** How it plays, in a sentence. */
  about: string;
}

interface OpponentSeatProps {
  label: string;
  /** Who sits there now. */
  opponent: ExtendedAIType;
  /** Stands in for the portrait of a language model. */
  icon: string;
  /** The dropdown with CPU, free AI and so on. */
  category: ReactNode;
  cpus: readonly CpuChoice[];
  onChooseCpu: (bot: CpuBot) => void;
  /** The other dropdowns, for a language model; null for the CPU. */
  models: ReactNode | null;
  /** Watch mode: two of these side by side, except on a phone. */
  narrow?: boolean;
  /** Below: what else there is to say about a language model. */
  children?: ReactNode;
}

export function OpponentSeat({ label, opponent, icon, category, cpus, onChooseCpu, models, narrow = false, children }: OpponentSeatProps) {
  const labelId = useId();
  // The radio buttons are a group with this name by themselves: a screen reader would say it twice
  const group = models === null ? {} : { role: 'group', 'aria-labelledby': labelId };
  return (
    <div
      {...group}
      className={`${styles.seat} ${narrow ? styles.narrow : ''} ${models === null ? '' : styles.withModel}`}
      data-testid="opponent-seat"
    >
      {models !== null && <Portrait of={opponent} icon={icon} />}
      <div className={styles.head}>
        <span id={labelId} className={styles.label}>{label}</span>
        {category}
      </div>
      {models === null ? (
        <CpuPicker labelId={labelId} cpus={cpus} value={opponent} onChoose={onChooseCpu} />
      ) : (
        <div className={styles.models}>{models}</div>
      )}
      {children}
    </div>
  );
}

/** Watch mode, under both seats: the player looks on from the near one. */
export function FarSeatNote() {
  return <p className={styles.note}>{useT().table3d.farSeat}</p>;
}

/** Radio buttons, so that keyboards and screen readers know what to do; the pictures are their labels. */
function CpuPicker({ labelId, cpus, value, onChoose }: {
  labelId: string;
  cpus: readonly CpuChoice[];
  value: ExtendedAIType;
  onChoose: (bot: CpuBot) => void;
}) {
  const t = useT();
  const group = useId();
  const chosen = cpus.find(({ bot }) => bot === value);
  return (
    <>
      <div role="radiogroup" aria-labelledby={labelId} className={styles.cpus}>
        {cpus.map(({ bot, name, icon, about }) => (
          <label key={bot} className={styles.cpu}>
            <input
              type="radio"
              className={styles.radio}
              name={group}
              value={bot}
              checked={bot === value}
              onChange={() => onChoose(bot)}
              title={about}
            />
            <span className={styles.card}>
              <Portrait of={bot} icon={icon} />
              <span className={styles.who}>
                <span className={styles.name}>{name}</span>{' '}
                <span className={styles.strength}>{t.table3d.strength[bot]}</span>
              </span>
            </span>
          </label>
        ))}
      </div>
      {/* Where three names do not fit side by side: that of the chosen one */}
      <p className={styles.chosen} aria-hidden="true">
        {chosen && <><strong>{chosen.name}</strong> · {t.table3d.strength[chosen.bot]}</>}
      </p>
    </>
  );
}

/** Its place is there before the picture is, and stays if that never comes. */
function Portrait({ of, icon }: { of: ExtendedAIType; icon: string }) {
  const portrait = portraitOf(of);
  const [failed, setFailed] = useState<string | null>(null);
  // By this the big files of the table know that somebody looks at it (load.ts); the download is the same as that of the <img>
  const id = portrait?.id;
  useEffect(() => {
    if (id) askForPortraits([id]);
  }, [id]);
  return (
    <span className={styles.portrait} aria-hidden="true">
      {portrait === null || failed === portrait.src ? (
        <span className={styles.icon}>{icon}</span>
      ) : (
        // With a key: the one before must not stay until this one has come
        <Picture key={portrait.src} src={portrait.src} soft={portrait.soft} onMissing={() => setFailed(portrait.src)} />
      )}
    </span>
  );
}

/** Whatever comes so soon after the page itself need not fade in: hardly anybody has seen the soft one. */
const AT_ONCE_MS = 150;

/** The soft one is part of this script and there at once; the sharp one takes its place, or fades in over it. */
function Picture({ src, soft, onMissing }: { src: string; soft: string; onMissing: () => void }) {
  const [shown, setShown] = useState<'soft' | 'sharp' | 'fading'>('soft');
  const since = useRef(0);
  // Before anything is painted: one that is there already is seen at once, and the soft one not at all
  const atHand = useCallback((sharp: HTMLImageElement | null) => {
    since.current = performance.now();
    if (sharp?.complete && sharp.naturalWidth > 0) setShown('sharp');
  }, []);
  const come = () => setShown((now) => (now !== 'soft' ? now : performance.now() - since.current < AT_ONCE_MS ? 'sharp' : 'fading'));
  return (
    <>
      <img className={styles.soft} src={soft} alt="" {...PORTRAIT_SIZE} decoding="sync" draggable={false} data-shown={shown} />
      <img
        ref={atHand} className={styles.sharp} src={src} alt="" {...PORTRAIT_SIZE} decoding="sync" draggable={false} data-shown={shown}
        onLoad={come} onError={onMissing}
      />
    </>
  );
}
