// Import Internal Dependencies
import { PaneLayout } from "../../src/containers/dock/PaneLayout.ts";
import type {
  DeclaredGroup,
  DeclaredLayout,
  DockState,
  LayoutSnapshot,
  PaneGroupState
} from "../../src/containers/dock/layout.ts";

// CONSTANTS
export const DECLARED_LAYOUT = declaredLayout({
  left: ["hierarchy"],
  right: ["inspector", "layers"]
});
export const GROUPED_LAYOUT = declaredLayout({
  left: ["general *blocks paint", "layers"],
  right: []
});

function declaredGroup(
  slot: string
): DeclaredGroup {
  const names = slot.split(" ");
  const active = names.find((name) => name.startsWith("*"))?.slice(1);

  return {
    panes: names.map((name) => name.replaceAll("*", "")),
    ...active === undefined ? {} : { active }
  };
}

export function groups(
  ...slots: string[]
): PaneGroupState[] {
  return slots.map((slot) => {
    const { panes, active = panes[0] } = declaredGroup(slot);

    return {
      panes,
      active
    };
  });
}

export function declaredLayout(
  docks: Record<string, string[]>,
  rest: Partial<Omit<DeclaredLayout, "docks">> = {}
): DeclaredLayout {
  return {
    docks: Object.entries(docks).map(([key, slots]) => {
      return {
        key,
        groups: slots.map(declaredGroup)
      };
    }),
    floating: [],
    locked: [],
    ...rest
  };
}

export function doubled(
  layout: DeclaredLayout,
  ...secondary: string[]
): DeclaredLayout {
  return {
    ...layout,
    docks: layout.docks.map((dock) => (dock.key === "left" ?
      {
        ...dock,
        double: true,
        secondary: groups(...secondary)
      } :
      dock))
  };
}

export function storedLayout(
  docks: Record<string, string[]>,
  rest: Partial<Omit<LayoutSnapshot, "docks">> = {}
): LayoutSnapshot {
  return {
    ...PaneLayout.EMPTY.snapshot(),
    docks: Object.fromEntries(
      Object.entries(docks).map(([key, slots]) => [key, { groups: groups(...slots) }])
    ),
    ...rest
  };
}

export function reconcileSnapshot(
  stored: LayoutSnapshot | null,
  declared: DeclaredLayout
): LayoutSnapshot {
  const layout = stored === null ?
    PaneLayout.EMPTY :
    PaneLayout.fromSnapshot(stored);

  return layout.reconcile(declared).snapshot();
}

export function panesByDock(
  snapshot: LayoutSnapshot
): Record<string, string[]> {
  return Object.fromEntries(
    Object.entries(snapshot.docks).map(([key, state]) => [key, columns(state).flat(2)])
  );
}

export function columns(
  state: DockState
): string[][][] {
  return [state.groups, state.secondary ?? []].map(
    (column) => column.map((group) => group.panes)
  );
}
