// Import Internal Dependencies
import type {
  DockAddress,
  DockColumn,
  DockState,
  LayoutSnapshot,
  PaneGroupState
} from "./layout.ts";

// CONSTANTS
const kColumns: readonly DockColumn[] = ["primary", "secondary"];

export interface PaneLocation extends DockAddress {
  groups: PaneGroupState[];
  slot: number;
  tab: number;
}

export class LayoutState {
  readonly data: LayoutSnapshot;

  constructor(
    data: LayoutSnapshot
  ) {
    this.data = data;
  }

  copy(): LayoutState {
    return new LayoutState(structuredClone(this.data));
  }

  dock(
    to: DockAddress | string
  ): DockState | undefined {
    const key = typeof to === "string" ? to : to.dock;

    return Object.hasOwn(this.data.docks, key) ? this.data.docks[key] : undefined;
  }

  column(
    to: DockAddress | string
  ): PaneGroupState[] | undefined {
    const dock = this.dock(to);

    return typeof to === "string" || to.column === "primary" ?
      dock?.groups :
      dock?.secondary;
  }

  locate(
    pane: string
  ): PaneLocation | null {
    for (const dock of Object.keys(this.data.docks)) {
      for (const column of kColumns) {
        const groups = this.column({ dock, column }) ?? [];
        for (let slot = 0; slot < groups.length; slot++) {
          const tab = groups[slot].panes.indexOf(pane);
          if (tab !== -1) {
            return {
              dock,
              column,
              groups,
              slot,
              tab
            };
          }
        }
      }
    }

    return null;
  }

  undock(
    pane: string
  ): void {
    const location = this.locate(pane);
    if (location === null) {
      return;
    }

    const { groups, slot, tab } = location;
    const group = groups[slot];
    group.panes.splice(tab, 1);
    if (group.panes.length === 0) {
      groups.splice(slot, 1);
    }
    else if (group.active === pane) {
      group.active = group.panes[Math.min(tab, group.panes.length - 1)];
    }
  }

  detach(
    pane: string
  ): void {
    this.undock(pane);
    delete this.data.floating[pane];
  }

  settle(): void {
    for (const dock of Object.values(this.data.docks)) {
      if (
        dock.secondary !== undefined &&
        dock.secondary.length > 0 &&
        dock.groups.length === 0
      ) {
        dock.groups = dock.secondary;
        dock.secondary = [];
      }
    }
  }
}
