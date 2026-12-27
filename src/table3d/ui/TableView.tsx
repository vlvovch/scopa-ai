// The 3D view itself: the engine's canvas and the overlay around it. Comes
// with the lazy chunk (ui/load.ts); Table3D.tsx mounts it.

import { useEffect, useRef } from 'react';
import { useT } from '../../i18n/LanguageContext';
import type { Table3DProps } from '../Table3D';
import { CardList } from './CardList';
import { Celebration } from './Celebration';
import { Controls } from './Controls';
import { HandNotes } from './HandNotes';
import { PlaceLabels } from './PlaceLabels';
import { ScorePlate } from './ScorePlate';
import { SpeechBubble } from './SpeechBubble';
import { TurnPanel } from './TurnPanel';
import { useEngineOptions } from './engineOptions';
import { useEngine } from './useEngine';
import styles from './TableView.module.css';

// For the start screen, before there is a view. This file is the chunk's only door.
// eslint-disable-next-line react-refresh/only-export-components
export { dismissTable, prepareTable } from '../TableEngine';

interface TableViewProps extends Table3DProps {
  onProgress: (fraction: number) => void;
}

export function TableView({ snapshot, actions, opponent, settings, hud, covered, table3d, onProgress }: TableViewProps) {
  const t = useT();
  const stage = useRef<HTMLDivElement>(null);
  const corners = useRef<HTMLDivElement>(null);
  const options = useEngineOptions(opponent, settings);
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
          <SpeechBubble engine={engine} corners={corners} always={settings.speechBubbles} />
          <HandNotes snapshot={snapshot} notes={hud.cardNotes} />
          <TurnPanel snapshot={snapshot} hud={hud} speed={settings.animationSpeed} />
          <CardList engine={engine} snapshot={snapshot} actions={actions} hud={hud} />
          {hud.celebrations?.map((celebration) => <Celebration key={celebration.kind} {...celebration} />)}
        </div>
      )}
    </>
  );
}
