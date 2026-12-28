// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { ScriptOutline } from "@jolly-pixel/scripting";

// Import Internal Dependencies
import {
  scriptForm,
  scriptRequirements,
  scriptSignals
} from "#src/sceneComponents/scriptForm.ts";

// CONSTANTS
const kSignals = {
  signals: [{ key: "jumped", params: [{ name: "height", type: "number" }] }],
  methods: [{ key: "jump", params: [] }]
};
const kOutline: ScriptOutline = {
  behaviors: [
    {
      name: "Player",
      requires: ["RigidBody"],
      properties: [
        { key: "speed", type: "number", label: "Speed", description: "", default: 2 },
        { key: "target", type: "Actor", label: "target", description: "", default: null },
        { key: "jump", type: "Sound", label: "Jump sound", description: "", default: null }
      ],
      ...kSignals
    },
    {
      name: "Idle",
      requires: [],
      properties: [],
      signals: [],
      methods: []
    }
  ]
};

function picked(
  behavior: string
) {
  return {
    behavior,
    properties: {}
  };
}

describe("scriptForm", () => {
  test("offers the behaviors, and the properties and asset slots of the picked one", () => {
    const [behavior, properties, jump, ...rest] = scriptForm(picked("Player"), kOutline);

    assert.ok(behavior.control === "choice");
    assert.deepEqual(behavior.options.map(({ value }) => value), ["", "Player", "Idle"]);
    assert.ok(properties.control === "properties");
    assert.deepEqual(properties.declared?.map(({ key }) => key), ["speed"]);
    assert.ok(jump.control === "asset");
    assert.deepEqual(
      [jump.slot, jump.label, jump.type.kind.value],
      ["property:jump", "Jump sound", "sound"]
    );
    assert.deepEqual(rest, []);
  });

  test("keeps a behavior the script no longer declares visible as missing", () => {
    const [behavior] = scriptForm(picked("Removed"), kOutline);

    assert.ok(behavior.control === "choice");
    assert.deepEqual(behavior.options.at(-1), { value: "Removed", label: "Removed (missing)" });
  });

  test("falls back to a text field while the outline is not loaded", () => {
    assert.equal(scriptForm(picked(""), null)[0].control, "text");
  });
});

describe("scriptSignals", () => {
  test("lists what the picked behavior declares, and knows nothing without an outline", () => {
    assert.deepEqual(scriptSignals(picked("Player"), kOutline), kSignals);
    assert.deepEqual(scriptSignals(picked("Removed"), kOutline), { signals: [], methods: [] });
    assert.equal(scriptSignals(picked("Player"), null), null);
  });
});

test("scriptRequirements lists what the picked behavior requires, and nothing it does not know", () => {
  assert.deepEqual(scriptRequirements(picked("Player"), kOutline), ["RigidBody"]);
  assert.deepEqual(scriptRequirements(picked("Removed"), kOutline), []);
  assert.deepEqual(scriptRequirements(picked("Player"), null), []);
});
