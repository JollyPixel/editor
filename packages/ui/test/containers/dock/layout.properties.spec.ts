// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import {
  movePane,
  panePlacement,
  reconcileLayout,
  type LayoutSnapshot
} from "../../../src/containers/dock/layout.ts";
import {
  LAYOUT_SCENARIO,
  applyOperation,
  assertWellFormed,
  layoutHistory,
  pickPane,
  replay,
  scenarioAddress
} from "../../helpers/dock/layoutScenario.ts";

// CONSTANTS
const kIndex = fc.nat({ max: 15 });

function persisted(
  snapshot: LayoutSnapshot
): LayoutSnapshot {
  return JSON.parse(JSON.stringify(snapshot));
}

describe("dock layout properties", () => {
  test("every sequence of edits keeps each pane placed exactly once in well-formed groups", () => {
    fc.assert(
      fc.property(LAYOUT_SCENARIO, (scenario) => {
        for (const snapshot of layoutHistory(scenario)) {
          assertWellFormed(scenario, snapshot);
        }
      })
    );
  });

  test("an edit never mutates the snapshot it was given", () => {
    fc.assert(
      fc.property(LAYOUT_SCENARIO, (scenario) => {
        let snapshot = reconcileLayout(null, scenario.declared);
        for (const operation of scenario.operations) {
          const before = structuredClone(snapshot);
          const next = applyOperation(scenario, snapshot, operation);

          assert.deepEqual(snapshot, before);
          snapshot = next;
        }
      })
    );
  });

  test("a layout restored from storage equals the layout that was saved", () => {
    fc.assert(
      fc.property(LAYOUT_SCENARIO, (scenario) => {
        const snapshot = replay(scenario);

        assert.deepEqual(
          reconcileLayout(persisted(snapshot), scenario.declared),
          snapshot
        );
      })
    );
  });

  test("a pane moved into a dock lands there alone and active", () => {
    fc.assert(
      fc.property(LAYOUT_SCENARIO, kIndex, kIndex, fc.boolean(), kIndex, (
        scenario,
        pane,
        to,
        secondary,
        index
      ) => {
        const key = pickPane(scenario, pane);
        const target = scenarioAddress(scenario, to, secondary);
        const snapshot = replay(scenario);
        const next = movePane(snapshot, key, target, index);
        fc.pre(next !== snapshot);
        const placement = panePlacement(next, key);

        assert.strictEqual(placement?.dock, target.dock);
        assert.deepEqual(placement.group, [key]);
        assert.strictEqual(placement.active, true);
        assert.strictEqual(next.floating[key], undefined);
      })
    );
  });
});
