// The 3D table as the games mount it, in place of the 2D GameLayout. Only the
// loading picture and the way back to 2D are in here; the engine (three.js)
// and the overlay come with the chunk behind ui/load.ts.

import { Component, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import type { GameSettings } from '../hooks/useSettings';
import { clothIn, HOME_VENUE, type PersonaId, type TableActions, type TableSnapshot } from './contract';
import type { TableHud } from './ui/hud';
import { canShowTable3D, dropOthers, loadedTableView, loadTableView, type TableViewComponent } from './ui/load';
import { LoadingTable } from './ui/LoadingTable';
import { matchOf } from './ui/useMatchKey';
import type { Table3DControl } from './ui/useTable3D';
import styles from './Table3D.module.css';

export interface Table3DProps {
  /** Rebuilt on every render of the game; the engine works out what changed. */
  snapshot: TableSnapshot;
  actions: TableActions;
  /** Who sits across the table (adapters/persona.ts). */
  opponent: PersonaId;
  settings: GameSettings;
  hud: TableHud;
  /** A summary lies over the table: no overlay, but the scene lives on behind it. */
  covered: boolean;
  table3d: Table3DControl;
}

/** Whatever breaks in the 3D view must not take the running game with it. */
class Boundary extends Component<{ onError: () => void; children: ReactNode }, { broken: boolean }> {
  state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  componentDidCatch(error: unknown) {
    console.error('3D table:', error);
    this.props.onError();
  }

  render() {
    return this.state.broken ? null : this.props.children;
  }
}

export function Table3D(props: Table3DProps) {
  const { snapshot, opponent, settings, table3d } = props;
  const { fail } = table3d;
  // In a wrapper object: a component is a function, and state setters call functions
  const [loaded, setLoaded] = useState<{ View: TableViewComponent } | null>(() => {
    const View = canShowTable3D() ? loadedTableView() : null;
    return View && { View };
  });
  const [progress, setProgress] = useState(0);

  // An online rematch comes without a start screen in between. If another level has been
  // chosen since the last match began, the view comes up anew, with a table made for that
  const match = matchOf(snapshot.roundKey), quality = settings.view3dQuality;
  const [begun, setBegun] = useState({ match, quality });
  if (begun.match !== match) setBegun({ match, quality });

  useEffect(() => {
    if (!canShowTable3D()) {
      fail('unavailable');
      return;
    }
    if (loaded) {
      dropOthers({ opponent });
      return;
    }
    let gone = false;
    loadTableView({ opponent }).then(
      (View) => {
        if (!gone) setLoaded({ View });
      },
      (error: unknown) => {
        console.error('3D table:', error);
        if (!gone) fail('notLoaded');
      },
    );
    return () => {
      gone = true;
    };
  }, [fail, loaded, opponent]);

  // Lets the games' summaries make room for the opponent (Table3D.module.css)
  useLayoutEffect(() => {
    document.body.dataset.table3d = '';
    return () => {
      delete document.body.dataset.table3d;
    };
  }, []);

  return (
    <div className={styles.root} data-testid="table3d">
      {loaded && (
        <Boundary onError={() => fail('stopped')}>
          <loaded.View key={begun.quality} {...props} onProgress={setProgress} />
        </Boundary>
      )}
      <LoadingTable
        cloth={clothIn(HOME_VENUE[opponent], settings.tableCloth)}
        fraction={progress}
        done={!table3d.waiting}
        onGiveUp={() => table3d.choose('2d')}
      />
    </div>
  );
}
