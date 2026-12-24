// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  MAX_ENTRIES_LENGTH,
  PreferenceScope,
  defineKeyBindings,
  type PreferenceField
} from "#src/index.ts";
import { VIEW } from "./helpers/scopes.ts";

// CONSTANTS
const kEntryLength = MAX_ENTRIES_LENGTH - JSON.stringify({ a: "" }).length;

describe("PreferenceScope", () => {
  test("resolves overrides over the field defaults, frozen", () => {
    const values = VIEW.resolve({ lighting: "night", speed: 5 });

    assert.deepEqual(values, {
      grid: true,
      lighting: "night",
      undo: ["Mod+z"],
      speed: 1,
      background: null,
      copy: ["Mod+c"],
      forward: ["KeyW"],
      tabs: {}
    });
    assert.ok(Object.isFrozen(values));
  });

  test("parse and prune keep valid overrides", () => {
    for (const [key, value, stored = value] of [
      ["grid", false],
      ["lighting", "night"],
      ["speed", 0.25],
      ["speed", 4],
      ["background", "#A0B1C2", "#a0b1c2"],
      ["undo", []],
      ["undo", ["a", "b", "c", "x".repeat(64)]],
      ["forward", ["ArrowUp", "KeyZ"]],
      ["tabs", { a: "x".repeat(kEntryLength) }]
    ] as const) {
      assert.deepEqual(VIEW.parse({ [key]: value }), { [key]: stored }, key);
      assert.deepEqual(VIEW.prune({ [key]: value }), { [key]: stored }, key);
    }
  });

  test("parse refuses and prune drops unknown fields and invalid values", () => {
    for (const [key, value] of [
      ["retired", true],
      ["grid", "yes"],
      ["lighting", "dusk"],
      ["speed", 0.2],
      ["speed", 5],
      ["background", "red"],
      ["undo", ["a", "b", "c", "d", "e"]],
      ["undo", [""]],
      ["undo", ["x".repeat(65)]],
      ["forward", ["Mod+w"]],
      ["forward", ["KeyA", "KeyB", "KeyC", "KeyD", "KeyE"]],
      ["tabs", { a: "x".repeat(kEntryLength + 1) }]
    ] as const) {
      assert.throws(() => VIEW.parse({ [key]: value }), {
        name: "InvalidPreferencesError",
        scope: "view"
      }, key);
      assert.deepEqual(VIEW.prune({ [key]: value }), {}, key);
    }
    assert.throws(() => VIEW.parse(null), { name: "InvalidPreferencesError" });
    assert.deepEqual(VIEW.prune(null), {});
  });

  test("values equal to the default are not stored", () => {
    const overrides = { undo: ["Mod+u"], tabs: { a: "1" }, speed: 2 };

    assert.deepEqual(VIEW.parse(VIEW.defaults), {});
    assert.deepEqual(VIEW.prune(VIEW.defaults), {});
    assert.deepEqual(VIEW.update(overrides, { undo: ["Mod+z"], tabs: {} }), { speed: 2 });
    assert.deepEqual(overrides, { undo: ["Mod+u"], tabs: { a: "1" }, speed: 2 });
  });

  test("splits binding fields from form fields, by group", () => {
    assert.deepEqual([VIEW.form, VIEW.keyBindings].map((groups) => groups.map(
      ({ label, fields }) => [label, fields.map(([key]) => key)]
    )), [
      [[null, ["grid", "speed", "tabs"]], ["Scene", ["lighting", "background"]]],
      [[null, ["undo", "forward"]], ["Clipboard", ["copy"]]]
    ]);
  });

  test("a chord belongs to one field, which another can take by trading", () => {
    const conflict = {
      name: "ChordConflictError",
      chord: "Mod+z",
      key: "copy",
      owner: "undo"
    };

    assert.throws(() => VIEW.update({}, { copy: ["Mod+z"] }), conflict);
    assert.throws(() => VIEW.update({}, { undo: ["Mod+c"] }), {
      chord: "Mod+c",
      key: "undo",
      owner: "copy"
    });
    assert.throws(
      () => VIEW.update({ undo: ["Mod+u"] }, { copy: ["Mod+z"], undo: ["Mod+z"] }),
      conflict
    );
    const traded = { undo: ["Mod+c"], copy: ["Mod+z"] };
    assert.deepEqual(VIEW.update({}, traded), traded);
  });

  test("bindings falls back to the default of a missing or invalid override", () => {
    assert.deepEqual([...VIEW.bindings({ undo: [], copy: "Mod+x" })], [
      ["undo", []],
      ["forward", ["KeyW"]],
      ["copy", ["Mod+c"]]
    ]);
  });

  test("round-trips through its JSON descriptor, refusing a malformed one", () => {
    const descriptor = JSON.parse(JSON.stringify(VIEW));

    assert.deepEqual(PreferenceScope.from(descriptor).toJSON(), VIEW.toJSON());
    for (const malformed of [
      { name: "View" },
      { label: "" },
      { fields: { grid: { type: "boolean", label: "Grid" } } }
    ]) {
      assert.throws(() => PreferenceScope.from({ ...descriptor, ...malformed }));
    }
  });

  test("refuses an invalid definition", () => {
    const speed: PreferenceField = {
      type: "range",
      label: "Speed",
      min: 1,
      max: 2,
      default: 3
    };
    for (const [name, field, message] of [
      ["View", VIEW.fields.grid, /not kebab-case/],
      ["view", speed, /refuses its default/],
      ["view", { ...speed, min: 4 }, /min above max/]
    ] as const) {
      assert.throws(
        () => new PreferenceScope({ name, label: "View", fields: { field } }),
        { name: "InvalidPreferencesError", message }
      );
    }
    const { undo } = VIEW.fields;
    assert.throws(
      () => new PreferenceScope({ name: "view", label: "View", fields: { undo, redo: undo } }),
      { name: "ChordConflictError" }
    );
  });
});

test("defineKeyBindings declares one chord field per action", () => {
  const keys = defineKeyBindings({
    name: "keys",
    label: "Keys",
    defaults: {
      undo: "Mod+z",
      copy: ["Mod+c", "Mod+Insert"]
    },
    actions: {
      undo: { label: "Undo" },
      copy: { label: "Copy", group: "Clipboard" }
    }
  });

  assert.deepEqual(keys.toJSON(), {
    name: "keys",
    label: "Keys",
    fields: {
      undo: { type: "chord", label: "Undo", default: ["Mod+z"] },
      copy: {
        type: "chord",
        label: "Copy",
        group: "Clipboard",
        default: ["Mod+c", "Mod+Insert"]
      }
    }
  });
});
