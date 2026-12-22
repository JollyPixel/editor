// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import {
  applyLayoutChange,
  floatPane,
  joinLastGroup,
  movePane,
  reconcileLayout,
  stackPane,
  type DeclaredDock,
  type DeclaredGroup,
  type DeclaredLayout,
  type DockAddress,
  type FloatingState,
  type LayoutSnapshot
} from "../../../../src/containers/dock/layout.ts";

export type LayoutOperation =
  | {
    kind: "move";
    pane: number;
    to: number;
    secondary: boolean;
    index: number;
  }
  | {
    kind: "stack";
    pane: number;
    to: number;
    secondary: boolean;
    slot: number;
    index: number;
  }
  | {
    kind: "join";
    pane: number;
    to: number;
    secondary: boolean;
  }
  | {
    kind: "float";
    pane: number;
    geometry: FloatingState;
  }
  | {
    kind: "resizeFloating";
    pane: number;
    geometry: FloatingState;
  }
  | {
    kind: "activate";
    pane: number;
  }
  | {
    kind: "dock";
    to: number;
    size?: number;
    collapsed?: boolean;
  }
  | {
    kind: "collapsePane";
    pane: number;
    collapsed: boolean;
  };

export interface LayoutScenario {
  declared: DeclaredLayout;
  panes: string[];
  docks: string[];
  operations: LayoutOperation[];
}

// CONSTANTS
const kIndex = fc.nat({ max: 15 });
const kGeometry: fc.Arbitrary<FloatingState> = fc.record(
  {
    x: fc.integer({ min: -200, max: 2000 }),
    y: fc.integer({ min: -200, max: 2000 }),
    width: fc.integer({ min: 0, max: 1200 }),
    height: fc.integer({ min: 0, max: 1200 })
  },
  { requiredKeys: [] }
);

const kOperation: fc.Arbitrary<LayoutOperation> = fc.oneof(
  fc.record({
    kind: fc.constant("move" as const),
    pane: kIndex,
    to: kIndex,
    secondary: fc.boolean(),
    index: kIndex
  }),
  fc.record({
    kind: fc.constant("stack" as const),
    pane: kIndex,
    to: kIndex,
    secondary: fc.boolean(),
    slot: fc.nat({ max: 4 }),
    index: fc.nat({ max: 4 })
  }),
  fc.record({
    kind: fc.constant("join" as const),
    pane: kIndex,
    to: kIndex,
    secondary: fc.boolean()
  }),
  fc.record({
    kind: fc.constant("float" as const),
    pane: kIndex,
    geometry: kGeometry
  }),
  fc.record({
    kind: fc.constant("resizeFloating" as const),
    pane: kIndex,
    geometry: kGeometry
  }),
  fc.record({
    kind: fc.constant("activate" as const),
    pane: kIndex
  }),
  fc.record(
    {
      kind: fc.constant("dock" as const),
      to: kIndex,
      size: fc.integer({ min: 0, max: 800 }),
      collapsed: fc.boolean()
    },
    { requiredKeys: ["kind", "to"] }
  ),
  fc.record({
    kind: fc.constant("collapsePane" as const),
    pane: kIndex,
    collapsed: fc.boolean()
  })
);

const kSlot = fc.record({
  dock: kIndex,
  secondary: fc.boolean(),
  group: fc.nat({ max: 2 }),
  floating: fc.boolean()
});

export const LAYOUT_SCENARIO: fc.Arbitrary<LayoutScenario> = fc
  .record({
    paneSlots: fc.array(kSlot, { minLength: 1, maxLength: 8 }),
    doubles: fc.array(fc.boolean(), { minLength: 1, maxLength: 3 }),
    sizes: fc.array(
      fc.option(fc.integer({ min: 100, max: 600 }), { nil: undefined }),
      { minLength: 3, maxLength: 3 }
    ),
    actives: fc.array(kIndex, { minLength: 9, maxLength: 9 }),
    operations: fc.array(kOperation, { maxLength: 30 })
  })
  .map(({ paneSlots, doubles, sizes, actives, operations }) => {
    const panes = paneSlots.map((_, index) => `p${index}`);
    const docks = doubles.map((_, index) => `d${index}`);
    const declaredDocks: DeclaredDock[] = docks.map((key, index) => {
      const size = sizes[index];

      return {
        key,
        ...size === undefined ? {} : { size },
        double: doubles[index],
        groups: [],
        ...doubles[index] ? { secondary: [] } : {}
      };
    });
    const floating: DeclaredLayout["floating"] = [];
    const groups = new Map<string, DeclaredGroup>();
    paneSlots.forEach((slot, index) => {
      const pane = panes[index];
      if (slot.floating) {
        floating.push({
          key: pane,
          geometry: {
            x: index * 10,
            y: index * 10
          }
        });

        return;
      }

      const dock = declaredDocks[slot.dock % declaredDocks.length];
      const secondary = slot.secondary ? dock.secondary : undefined;
      const column = secondary ?? dock.groups;
      const id = `${dock.key}/${secondary !== undefined}/${slot.group}`;
      let group = groups.get(id);
      if (group === undefined) {
        group = { panes: [] };
        groups.set(id, group);
        column.push(group);
      }
      group.panes.push(pane);
    });
    [...groups.values()].forEach((group, index) => {
      const pick = actives[index % actives.length];
      if (pick < group.panes.length) {
        group.active = group.panes[pick];
      }
    });

    return {
      declared: {
        docks: declaredDocks,
        floating,
        locked: []
      },
      panes,
      docks,
      operations
    };
  });

export function pickPane(
  scenario: LayoutScenario,
  index: number
): string {
  return scenario.panes[index % scenario.panes.length];
}

export function scenarioAddress(
  scenario: LayoutScenario,
  to: number,
  secondary: boolean
): DockAddress {
  return {
    dock: scenario.docks[to % scenario.docks.length],
    column: secondary ? "secondary" : "primary"
  };
}

export function applyOperation(
  scenario: LayoutScenario,
  snapshot: LayoutSnapshot,
  operation: LayoutOperation
): LayoutSnapshot {
  switch (operation.kind) {
    case "move":
      return movePane(
        snapshot,
        pickPane(scenario, operation.pane),
        scenarioAddress(scenario, operation.to, operation.secondary),
        operation.index
      );
    case "stack":
      return stackPane(
        snapshot,
        pickPane(scenario, operation.pane),
        scenarioAddress(scenario, operation.to, operation.secondary),
        operation.slot,
        operation.index
      );
    case "join":
      return joinLastGroup(
        snapshot,
        pickPane(scenario, operation.pane),
        scenarioAddress(scenario, operation.to, operation.secondary)
      );
    case "float":
      return floatPane(snapshot, pickPane(scenario, operation.pane), operation.geometry);
    case "resizeFloating":
      return applyLayoutChange(snapshot, {
        type: "floating",
        pane: pickPane(scenario, operation.pane),
        geometry: operation.geometry
      });
    case "activate":
      return applyLayoutChange(snapshot, {
        type: "group",
        pane: pickPane(scenario, operation.pane)
      });
    case "dock":
      return applyLayoutChange(snapshot, {
        type: "dock",
        dock: scenario.docks[operation.to % scenario.docks.length],
        ...operation.size === undefined ? {} : { size: operation.size },
        ...operation.collapsed === undefined ? {} : { collapsed: operation.collapsed }
      });
    case "collapsePane":
      return applyLayoutChange(snapshot, {
        type: "pane",
        pane: pickPane(scenario, operation.pane),
        collapsed: operation.collapsed
      });
  }
}

export function* layoutHistory(
  scenario: LayoutScenario
): IterableIterator<LayoutSnapshot> {
  let snapshot = reconcileLayout(null, scenario.declared);
  yield snapshot;
  for (const operation of scenario.operations) {
    snapshot = applyOperation(scenario, snapshot, operation);
    yield snapshot;
  }
}

export function replay(
  scenario: LayoutScenario
): LayoutSnapshot {
  return scenario.operations.reduce(
    (snapshot, operation) => applyOperation(scenario, snapshot, operation),
    reconcileLayout(null, scenario.declared)
  );
}

export function assertWellFormed(
  scenario: LayoutScenario,
  snapshot: LayoutSnapshot
): void {
  const placed: string[] = [...Object.keys(snapshot.floating)];
  for (const [key, state] of Object.entries(snapshot.docks)) {
    const double = scenario.declared.docks.find((dock) => dock.key === key)?.double === true;
    assert.strictEqual(
      state.secondary !== undefined,
      double,
      `${key} has a secondary column only when double`
    );
    if (state.groups.length === 0) {
      assert.deepEqual(
        state.secondary ?? [],
        [],
        `${key} never keeps a secondary column without a primary one`
      );
    }
    for (const group of [...state.groups, ...state.secondary ?? []]) {
      assert.ok(group.panes.length > 0, `${key} keeps no empty group`);
      assert.ok(
        group.panes.includes(group.active),
        `${key} group active ${group.active} is one of its panes`
      );
      placed.push(...group.panes);
    }
  }

  assert.deepEqual(
    placed.toSorted(),
    scenario.panes.toSorted(),
    "every pane is placed exactly once"
  );
}
