// What the page tells about the player: whether they are busy just now, and
// whether they have the table before them at all. Nobody is told to hurry up
// while a dialog lies over it, or while their hand is already on the way.

/** Seconds after its last movement in which the mouse still counts as moving. */
const MOVING = 0.8;

export class Attendance {
  private stirred = false;
  private movedAt = -Infinity;

  /** `view`: what the canvas is in; null while the table is not shown. */
  constructor(private readonly view: () => HTMLElement | null) {
    // Seen first here, whoever takes the event
    document.addEventListener('pointerdown', this.onDeed, { capture: true, passive: true });
    document.addEventListener('keydown', this.onDeed, { capture: true, passive: true });
    document.addEventListener('visibilitychange', this.onDeed);
    document.addEventListener('pointermove', this.onMove, { capture: true, passive: true });
  }

  private readonly onDeed = (): void => {
    this.stirred = true;
  };

  private readonly onMove = (): void => {
    this.movedAt = performance.now();
  };

  /** Whether they have done something since this was asked last: touched or pressed anything, come back to the tab. */
  hasStirred(): boolean {
    const { stirred } = this;
    this.stirred = false;
    return stirred;
  }

  /** The mouse is on its way, perhaps to a card. */
  get isMoving(): boolean {
    return performance.now() - this.movedAt < MOVING * 1000;
  }

  /** No dialog and no summary lies over the table. It asks the page what is where, so not for every frame. */
  seesTable(): boolean {
    const view = this.view();
    if (!view || document.hidden) return false;
    const { left, top, width, height } = view.getBoundingClientRect();
    // They all cover the whole window, and none of them is in the element that holds canvas and overlay
    const above = document.elementFromPoint(left + width / 2, top + height / 2);
    return above !== null && (view.parentElement ?? view).contains(above);
  }

  dispose(): void {
    document.removeEventListener('pointerdown', this.onDeed, { capture: true });
    document.removeEventListener('keydown', this.onDeed, { capture: true });
    document.removeEventListener('visibilitychange', this.onDeed);
    document.removeEventListener('pointermove', this.onMove, { capture: true });
  }
}
