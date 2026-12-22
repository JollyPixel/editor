// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import {
  panePlacement,
  type LayoutSnapshot
} from "../../../src/containers/dock/layout.ts";
import {
  PaneStepper,
  type PaneStep,
  type SteppableDock
} from "../../../src/containers/dock/PaneStepper.ts";
import type {
  DockDrop,
  DockSide
} from "../../../src/containers/dock/Dock.ts";
import {
  LAYOUT_SCENARIO,
  assertWellFormed,
  pickPane,
  replay,
  type LayoutScenario
} from "../../helpers/containers/dock/layoutScenario.ts";

// CONSTANTS
const kSteps: PaneStep[] = ["up", "down", "previous", "next", "join-previous", "join-next"];
const kIndex = fc.nat({ max: 15 });

interface StepperCase {
  scenario: LayoutScenario;
  snapshot: LayoutSnapshot;
  docks: SteppableDock[];
  steps: [number, PaneStep][];
}

const kCase: fc.Arbitrary<StepperCase> = LAYOUT_SCENARIO.chain((scenario) => fc.record({
  scenario: fc.constant(scenario),
  snapshot: fc.constant(replay(scenario)),
  docks: fc.tuple(...scenario.docks.map((layoutKey) => fc.record({
    layoutKey: fc.constant(layoutKey),
    side: fc.constantFrom<DockSide>("left", "right", "bottom", "top"),
    drop: fc.constantFrom<DockDrop>("any", "any", "tabs", "none")
  }))),
  steps: fc.array(
    fc.tuple(kIndex, fc.constantFrom(...kSteps)),
    { maxLength: 25 }
  )
}));

function findDrop(
  docks: readonly SteppableDock[],
  dock: string | undefined
): DockDrop | undefined {
  return docks.find((candidate) => candidate.layoutKey === dock)?.drop;
}

describe("PaneStepper properties", () => {
  test("any keyboard steps keep every pane placed once and never enter a dock that takes no drop", () => {
    fc.assert(
      fc.property(kCase, ({ scenario, snapshot, docks, steps }) => {
        const stepper = new PaneStepper(docks);
        let current = snapshot;
        for (const [index, step] of steps) {
          const pane = pickPane(scenario, index);
          const before = panePlacement(current, pane)?.dock;
          current = stepper.step(current, pane, step);
          const after = panePlacement(current, pane)?.dock;

          assertWellFormed(scenario, current);
          if (after !== before) {
            assert.notStrictEqual(findDrop(docks, after), "none", `${pane} entered ${after} with ${step}`);
          }
        }
      })
    );
  });

  test("a lone pane moved up and back down returns every dock column as it was", () => {
    fc.assert(
      fc.property(kCase, kIndex, ({ scenario, snapshot, docks }, index) => {
        const stepper = new PaneStepper(docks);
        const pane = pickPane(scenario, index);
        fc.pre(panePlacement(snapshot, pane)?.group.length === 1);
        const up = stepper.step(snapshot, pane, "up");
        fc.pre(up !== snapshot);

        const down = stepper.step(up, pane, "down");
        for (const [key, state] of Object.entries(snapshot.docks)) {
          assert.deepEqual(down.docks[key].groups, state.groups);
          assert.deepEqual(down.docks[key].secondary, state.secondary);
        }
      })
    );
  });

  test("next then previous brings a pane back, when its column takes drops and keeps other panes", () => {
    fc.assert(
      fc.property(kCase, kIndex, ({ scenario, snapshot, docks }, index) => {
        const stepper = new PaneStepper(docks);
        const pane = pickPane(scenario, index);
        const placement = panePlacement(snapshot, pane);
        fc.pre(
          placement !== null &&
          findDrop(docks, placement.dock) !== "none" &&
          (placement.count > 1 || placement.group.length > 1)
        );
        const next = stepper.step(snapshot, pane, "next");
        fc.pre(next !== snapshot);
        const back = panePlacement(stepper.step(next, pane, "previous"), pane);

        assert.strictEqual(back?.dock, placement.dock);
        assert.strictEqual(back.column, placement.column);
      })
    );
  });

  test("the spoken position of a docked pane counts from 1 up to the slots of its column", () => {
    fc.assert(
      fc.property(kCase, kIndex, ({ scenario, snapshot, docks }, index) => {
        const pane = pickPane(scenario, index);
        const text = new PaneStepper(docks).describe(snapshot, pane, "Pane");
        const position = /position (\d+) of (\d+)/.exec(text);
        if (panePlacement(snapshot, pane) === null) {
          assert.strictEqual(text, "Pane, floating");

          return;
        }

        assert.ok(position !== null, text);
        assert.ok(Number(position[1]) >= 1 && Number(position[1]) <= Number(position[2]), text);
      })
    );
  });
});
