// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CapabilityTable } from "#src/index.ts";
import { FakeGrants } from "#src/testing/index.ts";

// CONSTANTS
const kTable = new CapabilityTable<"stroke" | "palette-changed", "pixels" | "palette">([
  { name: "pixels", label: "Pixels", events: ["stroke"] },
  { name: "palette", label: "Palette", events: ["palette-changed"] }
]);

describe("FakeGrants", () => {
  test("starts with every capability of its table", () => {
    const grants = new FakeGrants(kTable);

    assert.equal(grants.current, kTable.full);
  });

  test("grant() replaces the capabilities and reports the change", () => {
    const grants = new FakeGrants(kTable);
    const changes: boolean[] = [];
    grants.on("change", (current) => changes.push(current.has("palette")));

    grants.grant("pixels");
    grants.viewOnly();

    assert.deepEqual(changes, [false, false]);
    assert.equal(grants.current.readOnly, true);
  });

  test("deny() reports a refused event", () => {
    const grants = new FakeGrants(kTable, kTable.none);
    const denied: string[] = [];
    grants.on("denied", (event) => denied.push(event));

    grants.deny("stroke");

    assert.deepEqual(denied, ["stroke"]);
  });
});
