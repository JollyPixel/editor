// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { ScriptOutline } from "@jolly-pixel/scripting";

// Import Internal Dependencies
import {
  scriptClassNames,
  scriptForm,
  scriptProblems,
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
      certain: true,
      bases: ["Walker", "Behavior"],
      requires: ["RigidBody"],
      properties: [
        { key: "speed", type: "number", label: "Speed", description: "", default: 2 },
        { key: "target", type: "Actor", label: "target", description: "", default: null },
        { key: "door", component: "Door", label: "Door", description: "", default: null },
        { key: "jump", type: "Sound", label: "Jump sound", description: "", default: null }
      ],
      ...kSignals
    },
    {
      name: "Idle",
      certain: true,
      bases: ["Behavior"],
      requires: [],
      properties: [],
      signals: [],
      methods: []
    }
  ],
  signals: []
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
  test("offers the behaviors, and the properties, asset slots and references of the picked one", () => {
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
    assert.deepEqual(rest, [
      { control: "reference", slot: "property:target", label: "target" },
      { control: "reference", slot: "property:door", label: "Door", component: "Door" }
    ]);
  });

  test("keeps a behavior the script no longer declares visible as missing", () => {
    const [behavior] = scriptForm(picked("Removed"), kOutline);

    assert.ok(behavior.control === "choice");
    assert.deepEqual(behavior.options.at(-1), { value: "Removed", label: "Removed (missing)" });
  });

  test("falls back to a text field while the outline is not loaded", () => {
    assert.equal(scriptForm(picked(""), null)[0].control, "text");
  });

  test("leaves the declared properties unknown without the picked behavior", () => {
    const declared = [
      scriptForm(picked("Idle"), kOutline),
      scriptForm(picked("Removed"), kOutline),
      scriptForm(picked("Player"), null)
    ].map(([, row]) => (row.control === "properties" ? row.declared : null));

    assert.deepEqual(declared, [[], undefined, undefined]);
  });
});

describe("scriptSignals", () => {
  test("lists what the picked behavior declares, and knows nothing without an outline", () => {
    assert.deepEqual(scriptSignals(picked("Player"), kOutline), kSignals);
    assert.deepEqual(scriptSignals(picked("Removed"), kOutline), { signals: [], methods: [] });
    assert.equal(scriptSignals(picked("Player"), null), null);
  });
});

test("scriptClassNames gives the picked behavior and the classes it extends", () => {
  assert.deepEqual(scriptClassNames(picked("Player"), kOutline), ["Player", "Walker", "Behavior"]);
  assert.deepEqual(scriptClassNames(picked("Player"), null), ["Player"]);
});

test("scriptRequirements lists what the picked behavior requires, and nothing it does not know", () => {
  assert.deepEqual(scriptRequirements(picked("Player"), kOutline), ["RigidBody"]);
  assert.deepEqual(scriptRequirements(picked("Removed"), kOutline), []);
  assert.deepEqual(scriptRequirements(picked("Player"), null), []);
});

describe("a script without a working behavior", () => {
  const [, idle] = kOutline.behaviors;
  const onlyIdle: ScriptOutline = { behaviors: [idle], signals: [] };
  const unsure: ScriptOutline = { behaviors: [{ ...idle, certain: false }], signals: [] };

  test("is reported, with a fix when the script has a single behavior, automatic when it is certain", () => {
    const useIdle = { label: "Use Idle", data: { behavior: "Idle" }, automatic: true };
    const cases: Array<[behavior: string, outline: ScriptOutline | null, problem?: RegExp, fix?: object]> = [
      ["Idle", kOutline],
      ["Idle", unsure],
      ["", null],
      ["Removed", null],
      ["", kOutline, /^No behavior picked/],
      ["Removed", kOutline, /has no "Removed" behavior/],
      ["", onlyIdle, /^No behavior picked/, useIdle],
      ["Removed", unsure, /has no "Removed" behavior/, { ...useIdle, automatic: false }],
      ["Removed", { behaviors: [], signals: [] }, /Export a class that extends Behavior/]
    ];

    for (const [behavior, outline, message, fix] of cases) {
      const problems = scriptProblems(picked(behavior), outline);

      assert.equal(problems.length, message === undefined ? 0 : 1, behavior);
      if (message !== undefined) {
        assert.match(problems[0].message, message);
        assert.deepEqual(problems[0].fix, fix);
      }
    }
  });
});
