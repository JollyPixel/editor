// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { AccessDraft } from "../../../../src/project/AccessDraft.ts";
import type { AccessDraftEvent } from "../../../../src/shell/settings/access/AccessEvents.ts";
import { RoleRulesEditor } from "../../../../src/shell/settings/access/RoleRulesEditor.ts";
import { mount } from "../../../helpers/elements.ts";

// CONSTANTS
const kSection = {
  join: "open",
  guests: false,
  listed: false,
  description: "",
  defaultRole: "guest",
  roles: {
    guest: {
      "voxelmap.*": "write",
      "*": "read"
    }
  }
} as const;

describe("RoleRulesEditor", () => {
  test("edits, moves, adds and removes the rules of a role", async() => {
    using editor = await mount(Object.assign(new RoleRulesEditor(), {
      draft: AccessDraft.from(kSection),
      role: "guest"
    }));
    const drafts: unknown[] = [];
    editor.element.addEventListener("access-draft", (event) => {
      drafts.push(Object.entries((event as AccessDraftEvent).draft.rules("guest").toJSON()));
    });

    await editor.change("[data-rule='0'] jolly-text", " ");
    await editor.change("[data-rule='0'] jolly-text", " scene.* ");
    await editor.change("[data-rule='1'] jolly-select", "void");
    for (const [key, altKey] of [["ArrowUp", true], ["ArrowUp", false], ["a", true]] as const) {
      editor.find("[data-rule='1']").dispatchEvent(new KeyboardEvent("keydown", { key, altKey }));
    }
    await editor.click("[data-action=add-rule]");
    await editor.click("[data-rule='0'] jolly-button");

    assert.deepEqual(drafts, [
      [["scene.*", "write"], ["*", "read"]],
      [["voxelmap.*", "write"], ["*", "void"]],
      [["*", "read"], ["voxelmap.*", "write"]],
      [["room.*", "read"], ["voxelmap.*", "write"], ["*", "read"]],
      [["*", "read"]]
    ]);
  });

  test("tells which rule decides a room event", async() => {
    using editor = await mount(Object.assign(new RoleRulesEditor(), {
      draft: AccessDraft.from(kSection),
      role: "guest"
    }));

    editor.find("[data-field=probe]").dispatchEvent(new CustomEvent("jolly-input", {
      detail: { value: "voxelmap.place" }
    }));
    await editor.element.updateComplete;

    assert.equal(editor.text("[data-probe-result]"), "Rule 1 (voxelmap.*) gives write.");
    assert.ok(editor.find("[data-rule='0']").hasAttribute("data-matched"));
  });
});
