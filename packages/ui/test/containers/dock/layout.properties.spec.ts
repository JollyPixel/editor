// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import { PaneLayout } from "../../../src/containers/dock/PaneLayout.ts";
import {
  LAYOUT_SCENARIO,
  applyOperation,
  assertWellFormed,
  layoutHistory,
  pickPane,
  replay,
  scenarioAddress
} from "../../helpers/containers/dock/layoutScenario.ts";

// CONSTANTS
const kIndex = fc.nat({ max: 15 });

function persisted(
  layout: PaneLayout
): PaneLayout {
  const restored = PaneLayout.parse(layout.serialize());
  assert.ok(restored !== null);

  return restored;
}

describe("dock layout properties", () => {
  test("every sequence of edits keeps each pane placed exactly once in well-formed groups", () => {
    fc.assert(
      fc.property(LAYOUT_SCENARIO, (scenario) => {
        for (const layout of layoutHistory(scenario)) {
          assertWellFormed(scenario, layout);
        }
      })
    );
  });

  test("an edit never mutates the layout it was given", () => {
    fc.assert(
      fc.property(LAYOUT_SCENARIO, (scenario) => {
        let layout = PaneLayout.EMPTY.reconcile(scenario.declared);
        for (const operation of scenario.operations) {
          const before = layout.snapshot();
          const next = applyOperation(scenario, layout, operation);

          assert.deepEqual(layout.snapshot(), before);
          layout = next;
        }
      })
    );
  });

  test("a layout restored from storage equals the layout that was saved", () => {
    fc.assert(
      fc.property(LAYOUT_SCENARIO, (scenario) => {
        const layout = replay(scenario);

        assert.deepEqual(persisted(layout).reconcile(scenario.declared).snapshot(), layout.snapshot());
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
        const layout = replay(scenario);
        const next = layout.move(key, target, index);
        fc.pre(next !== layout);
        const placement = next.placement(key);

        assert.strictEqual(placement?.dock, target.dock);
        assert.deepEqual(placement.group, [key]);
        assert.strictEqual(placement.active, true);
        assert.strictEqual(next.snapshot().floating[key], undefined);
      })
    );
  });
});
