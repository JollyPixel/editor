// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { PaneLayout } from "../../../src/containers/dock/PaneLayout.ts";
import {
  groups,
  storedLayout
} from "../../fixtures/dockLayout.ts";

function parse(
  payload: object
) {
  const parsed = PaneLayout.parse(JSON.stringify({
    v: 1,
    ...payload
  }));
  assert.ok(parsed !== null);

  return parsed.snapshot();
}

describe("Containers.PaneLayout.parse", () => {
  test("returns null for absent, malformed or foreign input", () => {
    for (const text of [null, "", "{ not json", JSON.stringify({ v: 99, docks: {} })]) {
      assert.equal(PaneLayout.parse(text), null, String(text));
    }
  });

  test("survives a payload missing every section", () => {
    assert.deepEqual(parse({}), PaneLayout.EMPTY.snapshot());
  });

  test("drops non-finite geometry instead of storing NaN", () => {
    const { docks, floating } = parse({
      docks: {
        left: {
          size: "wide",
          groups: groups("a")
        }
      },
      floating: { b: { x: 10, y: null } }
    });

    assert.deepEqual(docks.left, {
      collapsed: false,
      groups: groups("a")
    });
    assert.deepEqual(floating.b, { x: 10 });
  });

  test("keeps only string panes in groups and arrays as columns", () => {
    const { docks } = parse({
      docks: {
        left: {
          groups: [
            {
              panes: ["a", 7, null, "b"],
              active: 7
            },
            { panes: [null] },
            "c"
          ],
          secondary: [
            {
              panes: ["d"],
              active: "missing"
            },
            { panes: [] }
          ]
        },
        right: {
          panes: ["a"],
          secondary: "nope"
        }
      }
    });

    assert.deepEqual(docks.left.groups, groups("a b"));
    assert.deepEqual(docks.left.secondary, groups("d"));
    assert.deepEqual(docks.right.groups, []);
    assert.equal(docks.right.secondary, undefined);
  });

  test("moves a secondary column into an empty primary one", () => {
    const { docks } = parse({
      docks: {
        left: {
          groups: [],
          secondary: groups("a b")
        }
      }
    });

    assert.deepEqual(docks.left.groups, groups("a b"));
    assert.deepEqual(docks.left.secondary, []);
  });

  test("round-trips a serialized snapshot", () => {
    const snapshot = storedLayout({ left: ["hierarchy"] }, {
      floating: { assets: { x: 20, y: 30, width: 320, height: 400 } },
      panes: { hierarchy: { collapsed: true } }
    });
    Object.assign(snapshot.docks.left, {
      size: 240,
      collapsed: false
    });

    const layout = PaneLayout.fromSnapshot(snapshot);

    assert.deepEqual(PaneLayout.parse(layout.serialize())?.snapshot(), snapshot);
  });
});
