// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Internal Dependencies
import {
  MaterialMenu,
  type MaterialMenuTarget
} from "../../../src/features/materials/MaterialMenu.ts";
import { choices } from "../../helpers/menus.ts";

// CONSTANTS
const kPoint = {
  x: 0,
  y: 0
};

function open(
  target: Partial<MaterialMenuTarget> = {},
  exists = true
) {
  const ran: string[] = [];
  const session = new MaterialMenu({
    editable: true,
    pristine: false,
    blockUse: "apply",
    ...target
  }).session({
    exists: () => exists,
    run: (command) => {
      ran.push(command);
    }
  });

  return {
    session,
    ran
  };
}

describe("MaterialMenu", () => {
  it("offers what the material, its blockset and the selected block allow", () => {
    const edits = ["rename", "duplicate", "reset", "delete"];

    for (const [target, expected] of [
      [{}, ["apply", ...edits]],
      [{ blockUse: "unapply" }, ["unapply", ...edits]],
      [{ blockUse: "blocked" }, edits],
      [{ editable: false }, ["apply"]],
      [{ pristine: true }, ["apply", "rename", "duplicate", "delete"]]
    ] as const) {
      assert.deepEqual(choices(open(target).session.items), expected, JSON.stringify(target));
    }
  });

  it("runs only the commands it shows, while the material exists", async() => {
    const readOnly = open({ editable: false });
    const gone = open({}, false);

    await readOnly.session.run("delete", kPoint);
    await readOnly.session.run("apply", kPoint);
    await gone.session.run("rename", kPoint);

    assert.deepEqual(readOnly.ran, ["apply"]);
    assert.deepEqual(gone.ran, []);
  });
});
