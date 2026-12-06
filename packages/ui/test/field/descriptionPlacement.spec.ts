// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { placeDescription } from "../../src/field/descriptionPlacement.ts";

describe("Field.placeDescription", () => {
  test("places nothing without a description", () => {
    assert.equal(placeDescription("caption", "", true), "none");
    assert.equal(placeDescription("tooltip", "", true), "none");
  });

  test("keeps the block and tooltip displays as they are", () => {
    assert.equal(placeDescription("block", "Help", true), "block");
    assert.equal(placeDescription("tooltip", "Help", true), "tooltip");
    assert.equal(placeDescription("tooltip", "Help", false), "tooltip");
  });

  test("puts a caption under the label of a labelled field", () => {
    assert.equal(placeDescription("caption", "Help", true), "caption");
  });

  test("falls back to the block line when the field has no label", () => {
    assert.equal(placeDescription("caption", "Help", false), "block");
  });
});
