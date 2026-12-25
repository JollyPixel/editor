// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { NameDraft } from "#src/shared/dialogs/NameDraft.ts";

describe("NameDraft", () => {
  test("resolves its trimmed text, or its fallback, and validates that name", () => {
    const taken = new Set(["Arm", ""]);
    const draft = NameDraft.from({
      defaultName: "Block",
      validate: (name) => (taken.has(name) ? "taken" : null)
    });

    assert.deepEqual([draft.text, draft.name, draft.error], ["Block", "Block", null]);
    const arm = draft.edit(" Arm ");
    assert.deepEqual([arm.text, arm.name, arm.error], [" Arm ", "Arm", "taken"]);
    const blank = draft.edit("  ");
    assert.deepEqual([blank.name, blank.error], ["Block", null]);

    taken.add("Block");
    assert.equal(blank.error, null);
    assert.equal(blank.revalidate().error, "taken");
    assert.equal(blank.revalidate().text, "  ");
    assert.equal(new NameDraft("Block").error, null);
  });
});
