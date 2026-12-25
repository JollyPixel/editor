// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  SignalTargets,
  type SignalComponent
} from "#src/features/signals/SignalTargets.ts";

// CONSTANTS
const kForce = { name: "force", type: "number" };
const kPulled = { key: "pulled", params: [kForce] };
const kComponents: SignalComponent[] = [
  {
    id: "lever",
    actorName: "Lever",
    label: "Lever script",
    signals: { signals: [kPulled], methods: [] }
  },
  {
    id: "door",
    actorName: "Door",
    label: "Door script",
    signals: {
      signals: [],
      methods: [
        { key: "open", params: [kForce] },
        { key: "slam", params: [{ name: "force", type: "" }, { name: "noise", type: "" }] }
      ]
    }
  },
  {
    id: "gate",
    actorName: "Gate",
    label: "Gate script",
    signals: null
  }
];
const kTargets = new SignalTargets(
  (id) => kComponents.find((component) => component.id === id) ?? null
);

function connection(
  target: string,
  method: string
) {
  return { id: "c1", signal: "pulled", target, method };
}

describe("SignalTargets", () => {
  test("offers the components that have methods, grouped by actor", () => {
    assert.deepEqual(kTargets.options(kComponents.map(({ id }) => id)), [
      { value: "door", label: "Door script", group: "Door" }
    ]);
    assert.deepEqual(
      kTargets.methodOptions("door").map(({ label }) => label),
      ["open(force: number)", "slam(force, noise)"]
    );
  });

  test("reports a removed target or a method it lacks or cannot call, but not one still loading", () => {
    for (const [target, method, problem] of [
      ["door", "open", null],
      ["gate", "close", null],
      ["ghost", "open", "The target component no longer exists."],
      ["door", "lock", "Door script has no method lock."],
      ["door", "slam", "slam takes 2 arguments, the signal sends 1."]
    ] as const) {
      assert.equal(kTargets.problem(connection(target, method), kPulled), problem, `${target}.${method}`);
    }
  });

  test("names the target of a connection by actor and component", () => {
    assert.equal(kTargets.describe(connection("door", "open")), "Door › Door script.open()");
    assert.equal(kTargets.describe(connection("ghost", "open")), "Missing component.open()");
  });
});
