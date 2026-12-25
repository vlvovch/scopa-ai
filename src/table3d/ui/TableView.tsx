// The 3D view itself: the engine's canvas and the overlay around it. Comes
// with the lazy chunk (ui/load.ts); Table3D.tsx mounts it.

import { useEffect, useMemo, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';
import { useLanguage } from '../../i18n/LanguageContext';
import type { Table3DProps } from '../Table3D';
import { CardList } from './CardList';
import { Celebration } from './Celebration';
import { Controls } from './Controls';
import { HandNotes } from './HandNotes';
import { PlaceLabels } from './PlaceLabels';
import { ScorePlate } from './ScorePlate';
import { SpeechBubble } from './SpeechBubble';
import { TurnPanel } from './TurnPanel';
import { useEngine } from './useEngine';
import styles from './TableView.module.css';

interface TableViewProps extends Table3DProps {
  onProgress: (fraction: number) => void;
}

export function TableView({ snapshot, actions, opponent, settings, hud, covered, table3d, onProgress }: TableViewProps) {
  const { language, t } = useLanguage();
  const calm = useReducedMotion() ?? false;
  const stage = useRef<HTMLDivElement>(null);
  const corners = useRef<HTMLDivElement>(null);
  const { deck, tableCloth, animationSpeed, view3dQuality, soundEnabled } = settings;
  const options = useMemo(
    () => ({
      opponent, deck, tableCloth, speed: animationSpeed, quality: view3dQuality, soundEnabled, language, calm,
    }),
    [opponent, deck, tableCloth, animationSpeed, view3dQuality, soundEnabled, language, calm],
  );
  const engine = useEngine(stage, { options, actions, snapshot }, table3d, onProgress);
  useEffect(() => engine?.setCovered(covered), [engine, covered]);
  const showHud = engine !== null && !covered && !table3d.waiting;

  return (
    <>
      <div ref={stage} className={styles.stage} role="img" aria-label={t.table3d.sceneLabel} />
      {showHud && (
        <div className={styles.hud}>
          <div ref={corners}>
            <ScorePlate snapshot={snapshot} hud={hud} />
            <Controls hud={hud} onLeave={() => table3d.choose('2d')} />
          </div>
          <PlaceLabels engine={engine} snapshot={snapshot} hud={hud} onPileClick={actions.onPileClick} />
          <SpeechBubble engine={engine} corners={corners} />
          <HandNotes snapshot={snapshot} notes={hud.cardNotes} />
          <TurnPanel hud={hud} />
          <CardList engine={engine} snapshot={snapshot} actions={actions} hud={hud} />
          {hud.celebrations?.map((celebration) => <Celebration key={celebration.kind} {...celebration} />)}
        </div>
      )}
    </>
  );
}
