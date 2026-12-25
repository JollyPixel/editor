// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Internal Dependencies
import {
  PropertyRow,
  type PropertyType,
  type PropertyValue
} from "../../../src/shared/properties/PropertyRow.ts";
import { PropertyRows } from "../../../src/shared/properties/PropertyRows.ts";

describe("PropertyRow", () => {
  test("starts as an empty text row, and keeps the other field when patched", () => {
    const row = new PropertyRow("speed", 12);

    assert.deepEqual(new PropertyRow(), new PropertyRow("", ""));
    assert.deepEqual(row.with({ key: "pace" }), new PropertyRow("pace", 12));
    assert.deepEqual(row.with({ value: 3 }), new PropertyRow("speed", 3));
  });

  test("retypes its value", () => {
    const cases: [PropertyValue, PropertyType, PropertyValue][] = [
      ["12.5", "number", 12.5],
      [" 4 ", "number", 4],
      ["door", "number", 0],
      [true, "number", 1],
      [false, "number", 0],
      ["TRUE", "boolean", true],
      ["door", "boolean", false],
      [2, "boolean", true],
      [0, "boolean", false],
      [12, "string", "12"],
      [true, "string", "true"],
      ["door", "string", "door"]
    ];

    for (const [value, type, expected] of cases) {
      const row = new PropertyRow("key", value).retype(type);

      assert.deepEqual(row, new PropertyRow("key", expected), `${value} to ${type}`);
      assert.equal(row.type, type);
    }
  });
});

describe("PropertyRows", () => {
  test("round-trips stored values with their types, apart from the ones it cannot edit", () => {
    const editable = {
      speed: 12,
      solid: true,
      tag: "door"
    };
    const uneditable = {
      nested: { depth: 1 },
      far: Infinity
    };
    const properties = { ...editable, ...uneditable };

    assert.deepEqual(PropertyRows.from(properties).toProperties(), editable);
    assert.deepEqual(PropertyRows.uneditable(properties), uneditable);
  });

  test("drops a blank key, trims keys and lets the last duplicate win", () => {
    const rows = new PropertyRows([
      new PropertyRow("", "orphan"),
      new PropertyRow("   ", "orphan"),
      new PropertyRow(" speed ", 1),
      new PropertyRow("speed", 2)
    ]);

    assert.deepEqual(rows.toProperties(), { speed: 2 });
  });

  test("equals rows that save the same record, ignoring a blank row", () => {
    const rows = PropertyRows.from({ speed: 12 });

    assert.equal(rows.equals(new PropertyRows([...rows, new PropertyRow()])), true);
    assert.equal(rows.equals(PropertyRows.from({ speed: "12" })), false);
    assert.equal(rows.equals(PropertyRows.from({ speed: 12, solid: true })), false);
    assert.equal(rows.equals(new PropertyRows()), false);
  });
});
