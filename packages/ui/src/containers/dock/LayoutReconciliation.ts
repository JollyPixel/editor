// Import Internal Dependencies
import {
  LAYOUT_VERSION,
  type DeclaredGroup,
  type DeclaredLayout,
  type DockAddress,
  type DockColumn,
  type DockState,
  type FloatingState,
  type LayoutSnapshot,
  type PaneGroupState,
  type PaneState
} from "./layout.ts";
import { resolveOrder } from "../../core/storage/keys.ts";

interface DeclaredSlot extends DockAddress {
  group: DeclaredGroup;
}

export class LayoutReconciliation {
  readonly #stored: LayoutSnapshot;
  readonly #declared: DeclaredLayout;
  readonly #groups = new Map<string, DeclaredGroup>();
  readonly #homes = new Map<string, DockAddress | null>();
  readonly #placement: ReadonlyMap<string, DockAddress | null>;

  constructor(
    stored: LayoutSnapshot,
    declared: DeclaredLayout
  ) {
    this.#stored = stored;
    this.#declared = declared;

    for (const { dock, column, group } of this.#slots()) {
      for (const pane of group.panes) {
        if (!this.#homes.has(pane)) {
          this.#homes.set(pane, {
            dock,
            column
          });
          this.#groups.set(pane, group);
        }
      }
    }
    for (const { key } of declared.floating) {
      if (!this.#homes.has(key)) {
        this.#homes.set(key, null);
      }
    }
    this.#placement = this.#place();
  }

  snapshot(): LayoutSnapshot {
    const geometry = this.#geometry();

    return {
      v: LAYOUT_VERSION,
      docks: this.#docks(),
      floating: this.#floating(geometry),
      geometry,
      panes: this.#panes(),
      folders: this.#stored.folders
    };
  }

  * #slots(): IterableIterator<DeclaredSlot> {
    for (const dock of this.#declared.docks) {
      for (const group of dock.groups) {
        yield {
          dock: dock.key,
          column: "primary",
          group
        };
      }
      if (dock.double !== true) {
        continue;
      }

      for (const group of dock.secondary ?? []) {
        yield {
          dock: dock.key,
          column: "secondary",
          group
        };
      }
    }
  }

  #place(): Map<string, DockAddress | null> {
    const locked = new Set(this.#declared.locked);
    const placement = new Map<string, DockAddress | null>();
    for (const [pane, site] of this.#storedSites()) {
      if (
        this.#homes.has(pane) &&
        !placement.has(pane) &&
        !locked.has(pane)
      ) {
        placement.set(pane, site);
      }
    }
    for (const [pane, home] of this.#homes) {
      if (!placement.has(pane)) {
        placement.set(pane, home);
      }
    }

    return placement;
  }

  * #storedSites(): IterableIterator<[string, DockAddress | null]> {
    const doubles = new Map(
      this.#declared.docks.map((dock) => [dock.key, dock.double === true])
    );
    for (const [dock, state] of Object.entries(this.#stored.docks)) {
      const double = doubles.get(dock);
      if (double === undefined) {
        continue;
      }

      for (const pane of state.groups.flatMap((group) => group.panes)) {
        yield [pane, {
          dock,
          column: "primary"
        }];
      }
      for (const pane of (state.secondary ?? []).flatMap((group) => group.panes)) {
        yield [pane, {
          dock,
          column: double ? "secondary" : "primary"
        }];
      }
    }
    for (const pane of Object.keys(this.#stored.floating)) {
      yield [pane, null];
    }
  }

  #docks(): Record<string, DockState> {
    const docks: Record<string, DockState> = {};
    for (const dock of this.#declared.docks) {
      const double = dock.double === true;
      const stored = this.#stored.docks[dock.key];
      const size = stored?.size ?? dock.size;
      const primary = stored?.groups ?? [];
      const secondary = stored?.secondary ?? [];
      docks[dock.key] = {
        ...size === undefined ? {} : { size },
        collapsed: stored?.collapsed === true,
        groups: this.#arrange(
          double ? primary : [...primary, ...secondary],
          this.#present(dock.key, "primary")
        ),
        ...double ?
          {
            secondary: this.#arrange(
              secondary,
              this.#present(dock.key, "secondary")
            )
          } :
          {}
      };
    }

    return docks;
  }

  #present(
    dock: string,
    column: DockColumn
  ): string[] {
    return [...this.#homes.keys()].filter((pane) => {
      const site = this.#placement.get(pane);

      return site?.dock === dock && site.column === column;
    });
  }

  #arrange(
    stored: readonly PaneGroupState[],
    present: readonly string[]
  ): PaneGroupState[] {
    const presentKeys = new Set(present);
    const order = resolveOrder(
      stored.flatMap((group) => group.panes),
      present
    );
    const groupOf = new Map<string, number>();
    const actives: (string | undefined)[] = [];
    for (const group of stored) {
      const id = actives.length;
      actives.push(group.active);
      for (const pane of group.panes) {
        if (presentKeys.has(pane) && !groupOf.has(pane)) {
          groupOf.set(pane, id);
        }
      }
    }

    const declaredIds = new Map<DeclaredGroup, number>();
    const built = new Map<number, PaneGroupState>();
    for (const pane of order) {
      let id = groupOf.get(pane);
      if (id === undefined) {
        const declaredGroup = this.#groups.get(pane);
        id = (declaredGroup === undefined ? undefined : declaredIds.get(declaredGroup)) ??
          declaredGroup?.panes
            .filter((other) => other !== pane)
            .map((other) => groupOf.get(other))
            .find((other) => other !== undefined);
        if (id === undefined) {
          id = actives.length;
          actives.push(declaredGroup?.active);
        }
        if (declaredGroup !== undefined) {
          declaredIds.set(declaredGroup, id);
        }
        groupOf.set(pane, id);
      }

      const group = built.get(id);
      if (group === undefined) {
        built.set(id, {
          panes: [pane],
          active: pane
        });
      }
      else {
        group.panes.push(pane);
      }
    }
    for (const [id, group] of built) {
      const wanted = actives[id];
      if (wanted !== undefined && group.panes.includes(wanted)) {
        group.active = wanted;
      }
    }

    return [...built.values()];
  }

  #geometry(): Record<string, FloatingState> {
    const declared = new Map(
      this.#declared.floating.map(({ key, geometry }) => [key, geometry])
    );
    const remembered: Record<string, FloatingState> = {};
    for (const pane of this.#homes.keys()) {
      const geometry = this.#stored.floating[pane] ??
        this.#stored.geometry[pane] ??
        declared.get(pane);
      if (geometry !== undefined) {
        remembered[pane] = geometry;
      }
    }

    return remembered;
  }

  #floating(
    geometry: Readonly<Record<string, FloatingState>>
  ): Record<string, FloatingState> {
    const floating: Record<string, FloatingState> = {};
    for (const pane of this.#homes.keys()) {
      if (this.#placement.get(pane) === null) {
        floating[pane] = { ...geometry[pane] };
      }
    }

    return floating;
  }

  #panes(): Record<string, PaneState> {
    const panes: Record<string, PaneState> = {};
    for (const pane of this.#homes.keys()) {
      const collapsed = this.#stored.panes[pane]?.collapsed;
      if (collapsed !== undefined) {
        panes[pane] = { collapsed };
      }
    }

    return panes;
  }
}
