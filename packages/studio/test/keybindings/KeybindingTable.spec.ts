// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  CAMERA_PREFERENCES,
  RUNTIME_PREFERENCES
} from "@jolly-pixel/editor.host/preferences";
import {
  ChordConflictError,
  defineKeyBindings,
  Preferences
} from "@jolly-pixel/preferences";

// Import Internal Dependencies
import {
  KeybindingTable,
  type KeybindingRow
} from "../../src/keybindings/KeybindingTable.ts";

// CONSTANTS
const kMap = defineKeyBindings({
  name: "map-keys",
  label: "Voxel map",
  defaults: {
    "tool.brush": "b",
    "edit.undo": "Mod+z",
    "edit.redo": ["Mod+y", "Mod+Shift+z"]
  },
  actions: {
    "tool.brush": {
      label: "Brush tool",
      group: "Tools"
    },
    "edit.undo": {
      label: "Undo",
      group: "Editing"
    },
    "edit.redo": {
      label: "Redo",
      group: "Editing"
    }
  }
});
const kPlatform = {
  apple: false
};

function rows(
  table: KeybindingTable,
  query?: string
): KeybindingRow[] {
  return table.sections(query)
    .flatMap((section) => section.groups)
    .flatMap((group) => group.rows);
}

describe("KeybindingTable", () => {
  test("lists each scope with chords, groups and what was customized", () => {
    const table = new KeybindingTable([RUNTIME_PREFERENCES, kMap], new Preferences({
      overrides: [["map-keys", { "tool.brush": ["p"] }]]
    }), kPlatform);
    const [section, ...others] = table.sections();

    assert.deepEqual(table.scopes, [kMap]);
    assert.equal(others.length, 0);
    assert.equal(section.customized, true);
    assert.deepEqual(section.groups.map((group) => [
      group.label,
      group.rows.map((row) => [row.label, row.chords.map((chord) => chord.label), row.customized])
    ]), [
      ["Tools", [["Brush tool", ["P"], true]]],
      ["Editing", [["Undo", ["Ctrl+Z"], false], ["Redo", ["Ctrl+Y", "Ctrl+Shift+Z"], false]]]
    ]);
  });

  test("filters by action label or chord label", () => {
    const table = new KeybindingTable([kMap], new Preferences(), kPlatform);

    for (const [query, actions] of [
      ["shift+z", ["edit.redo"]],
      [" BRUSH ", ["tool.brush"]],
      ["nothing like it", []]
    ] as const) {
      assert.deepEqual(rows(table, query).map((row) => row.action), actions, query);
    }
    assert.deepEqual(table.sections("nothing like it"), []);
  });

  test("labels held keys as the keyboard prints them, a two-sided modifier once", () => {
    const table = new KeybindingTable([CAMERA_PREFERENCES], new Preferences(), {
      ...kPlatform,
      layout: { layout: new Map([["KeyW", "z"]]) }
    });

    assert.deepEqual(
      rows(table)
        .filter((row) => row.action === "forward" || row.action === "down")
        .map((row) => [row.kind, row.chords.map((chord) => chord.label)]),
      [["key", ["Z", "↑"]], ["key", ["Shift"]]]
    );
  });

  test("names the unmodified shortcuts of other scopes a held key also triggers", () => {
    const table = new KeybindingTable([CAMERA_PREFERENCES], new Preferences({
      overrides: [["camera", {
        forward: ["KeyN"],
        left: ["KeyB"],
        back: ["KeyZ"]
      }]]
    }), {
      ...kPlatform,
      layout: { layout: new Map([["KeyN", "b"], ["KeyB", "n"]]) },
      shortcutScopes: [CAMERA_PREFERENCES, kMap]
    });

    assert.deepEqual(
      rows(table)
        .filter((row) => row.clashes.length > 0)
        .map((row) => [row.action, row.clashes]),
      [["forward", ["\"Brush tool\" (Voxel map)"]]]
    );
  });

  test("names the action that already owns a refused chord", () => {
    const table = new KeybindingTable([kMap], new Preferences(), kPlatform);

    for (const [chord, owner, message] of [
      ["Mod+z", "edit.undo", "Ctrl+Z is already bound to \"Undo\"."],
      ["not a chord", "retired", "not a chord is already bound to \"retired\"."]
    ]) {
      const error = new ChordConflictError(kMap.name, chord, "tool.brush", owner);

      assert.equal(table.conflictMessage(error, kMap), message);
    }
  });
});
