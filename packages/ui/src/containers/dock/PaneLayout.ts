// Import Internal Dependencies
import {
  LAYOUT_VERSION,
  type DeclaredLayout,
  type DockAddress,
  type FloatingState,
  type FolderState,
  type LayoutChange,
  type LayoutSnapshot,
  type PaneGroupState,
  type PanePlacement
} from "./layout.ts";
import { parseLayout } from "./layoutParser.ts";
import { LayoutReconciliation } from "./LayoutReconciliation.ts";
import { LayoutState } from "./LayoutState.ts";

// CONSTANTS
const kGeometryKeys = ["x", "y", "width", "height"] as const;

export class PaneLayout {
  static readonly EMPTY = new PaneLayout(new LayoutState({
    v: LAYOUT_VERSION,
    docks: {},
    floating: {},
    geometry: {},
    panes: {},
    folders: {}
  }));

  static fromSnapshot(
    snapshot: LayoutSnapshot
  ): PaneLayout {
    return new PaneLayout(new LayoutState(snapshot).copy());
  }

  static parse(
    raw: string | null
  ): PaneLayout | null {
    const snapshot = parseLayout(raw);

    return snapshot === null ? null : new PaneLayout(new LayoutState(snapshot));
  }

  readonly #state: LayoutState;

  private constructor(
    state: LayoutState
  ) {
    state.settle();
    this.#state = state;
  }

  snapshot(): LayoutSnapshot {
    return this.#state.copy().data;
  }

  serialize(): string {
    return JSON.stringify(this.#state.data);
  }

  reconcile(
    declared: DeclaredLayout
  ): PaneLayout {
    const reconciled = new LayoutReconciliation(this.#state.data, declared);

    return this.#edited(
      new LayoutState(reconciled.snapshot()).copy()
    );
  }

  groups(
    to: DockAddress | string
  ): readonly PaneGroupState[] | null {
    return structuredClone(this.#state.column(to) ?? null);
  }

  geometry(
    pane: string
  ): FloatingState | null {
    return structuredClone(this.#state.data.geometry[pane] ?? null);
  }

  folders(
    pane: string
  ): Record<string, FolderState> {
    return structuredClone(this.#state.data.folders[pane] ?? {});
  }

  placement(
    pane: string
  ): PanePlacement | null {
    const location = this.#state.locate(pane);
    if (location === null) {
      return null;
    }

    const { dock, column, slot, groups } = location;
    const group = groups[slot];

    return {
      dock,
      column,
      index: slot,
      count: groups.length,
      group: [...group.panes],
      active: group.active === pane
    };
  }

  isVisible(
    pane: string
  ): boolean {
    const { docks, floating, panes } = this.#state.data;
    const folded = panes[pane]?.collapsed === true;
    if (floating[pane] !== undefined) {
      return !folded;
    }

    const placement = this.placement(pane);
    if (placement === null) {
      return false;
    }

    return docks[placement.dock].collapsed !== true &&
      placement.active &&
      (placement.group.length > 1 || !folded);
  }

  activePanes(): string[] {
    return Object.values(this.#state.data.docks).flatMap(
      (dock) => [...dock.groups, ...dock.secondary ?? []].map((group) => group.active)
    );
  }

  move(
    pane: string,
    to: DockAddress | string,
    index: number
  ): PaneLayout {
    const next = this.#state.copy();
    const dock = next.dock(to);
    const groups = next.column(to);
    if (dock === undefined || groups === undefined) {
      return this;
    }

    const anchor = groups
      .slice(Math.max(index, 0))
      .find((group) => group.panes.some((key) => key !== pane));
    next.detach(pane);
    dock.collapsed = false;
    PaneLayout.#insertBefore(groups, anchor, {
      panes: [pane],
      active: pane
    });

    return this.#edited(next);
  }

  stack(
    pane: string,
    to: DockAddress | string,
    slot: number,
    index: number
  ): PaneLayout {
    const next = this.#state.copy();
    const dock = next.dock(to);
    const target = next.column(to)?.[slot];
    if (
      dock === undefined ||
      target === undefined ||
      target.panes.every((key) => key === pane)
    ) {
      return this;
    }

    const active = target.panes.includes(pane) ? target.active : pane;
    const anchor = target.panes
      .slice(Math.max(index, 0))
      .find((key) => key !== pane);
    next.detach(pane);
    dock.collapsed = false;
    PaneLayout.#insertBefore(target.panes, anchor, pane);
    target.active = active;

    return this.#edited(next);
  }

  join(
    pane: string,
    to: DockAddress | string
  ): PaneLayout {
    const groups = this.#state.column(to) ?? [];
    const last = groups.at(-1);

    return last === undefined ?
      this.move(pane, to, 0) :
      this.stack(pane, to, groups.length - 1, last.panes.length);
  }

  float(
    pane: string,
    geometry: FloatingState
  ): PaneLayout {
    const next = this.#state.copy();
    next.undock(pane);
    next.data.floating[pane] = { ...geometry };
    next.data.geometry[pane] = { ...geometry };

    return this.#edited(next);
  }

  apply(
    change: LayoutChange
  ): PaneLayout {
    const next = this.#state.copy();
    const { floating, geometry, panes, folders } = next.data;

    switch (change.type) {
      case "dock": {
        const dock = next.dock(change.dock);
        if (dock === undefined) {
          return this;
        }

        if (change.size !== undefined) {
          dock.size = change.size;
        }
        if (change.collapsed !== undefined) {
          dock.collapsed = change.collapsed;
        }
        break;
      }
      case "floating": {
        if (!Object.hasOwn(floating, change.pane)) {
          return this;
        }

        const frame = { ...floating[change.pane] };
        for (const key of kGeometryKeys) {
          const value = change.geometry[key];
          if (value !== undefined) {
            frame[key] = value;
          }
        }
        floating[change.pane] = frame;
        geometry[change.pane] = { ...frame };
        break;
      }
      case "group": {
        const location = next.locate(change.pane);
        if (location === null) {
          return this;
        }

        location.groups[location.slot].active = change.pane;
        break;
      }
      case "pane":
        panes[change.pane] = {
          collapsed: change.collapsed
        };
        break;
      case "folder":
        folders[change.pane] = {
          ...folders[change.pane],
          [change.folder]: {
            open: change.open
          }
        };
        break;
      default:
        return this;
    }

    return this.#edited(next);
  }

  #edited(
    state: LayoutState
  ): PaneLayout {
    const next = new PaneLayout(state);

    return next.serialize() === this.serialize() ? this : next;
  }

  static #insertBefore<TItem>(
    list: TItem[],
    anchor: TItem | undefined,
    item: TItem
  ): void {
    list.splice(
      anchor === undefined ? list.length : list.indexOf(anchor),
      0,
      item
    );
  }
}
