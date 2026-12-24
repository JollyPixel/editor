// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  InvalidPreferencesError,
  Preferences,
  type PreferenceChange,
  type PreferenceOverrides
} from "#src/index.ts";
import { VIEW } from "./helpers/scopes.ts";

function record(
  overrides: PreferenceOverrides = {}
) {
  const changes: PreferenceChange[] = [];
  const seen: number[] = [];
  const preferences = new Preferences({
    overrides: [["view", overrides]],
    write: (change) => changes.push(change)
  });
  preferences.watch(VIEW, (values) => seen.push(values.speed));

  return { changes, seen, preferences };
}

describe("Preferences", () => {
  test("update writes and announces each change once, and skips a patch that changes nothing", () => {
    const { changes, seen, preferences } = record({ grid: false, tabs: { a: "1" } });
    const patch = { background: "#A0B1C2", speed: 2, tabs: { a: "2" } };

    preferences.update(VIEW, patch);
    preferences.update(VIEW, patch);
    preferences.assign(VIEW, "tabs", { a: "3" });
    preferences.assign(VIEW, "speed", 2);
    assert.throws(() => preferences.assign(VIEW, "speed", 5), InvalidPreferencesError);

    const stored = { ...patch, background: "#a0b1c2" };
    assert.deepEqual(changes, [
      {
        scope: "view",
        patch: stored,
        overrides: { grid: false, ...stored }
      },
      {
        scope: "view",
        patch: { tabs: { a: "3" } },
        overrides: { grid: false, ...stored, tabs: { a: "3" } }
      }
    ]);
    assert.deepEqual(seen, [2, 2]);
  });

  test("receive announces changed overrides without writing them", () => {
    const { changes, seen, preferences } = record();

    preferences.receive("view", { speed: 2 });
    preferences.receive("view", { speed: 2 });
    preferences.receive("other", { speed: 3 });

    assert.deepEqual(seen, [2]);
    assert.deepEqual(changes, []);
    assert.deepEqual([...preferences], [["view", { speed: 2 }], ["other", { speed: 3 }]]);
  });

  test("reset writes one field, then every field, back to its default", () => {
    const { changes, preferences } = record({ grid: false, speed: 2 });

    preferences.reset(VIEW, "retired");
    preferences.reset(VIEW, "grid");
    preferences.reset(VIEW);

    assert.deepEqual(changes, [
      {
        scope: "view",
        patch: { grid: true },
        overrides: { speed: 2 }
      },
      {
        scope: "view",
        patch: VIEW.defaults,
        overrides: {}
      }
    ]);
    assert.deepEqual(preferences.values(VIEW), VIEW.defaults);
    assert.deepEqual([...preferences], []);
  });

  test("replace writes the given overrides in place of the scope's, once", () => {
    const { changes, preferences } = record({ grid: false });

    preferences.replace(VIEW, { speed: 2 });
    preferences.replace(VIEW, { speed: 2 });

    assert.deepEqual(changes, [
      {
        scope: "view",
        patch: { grid: true, speed: 2 },
        overrides: { speed: 2 }
      }
    ]);
  });

  test("a view shares values and writes, and its disposal drops only its own listeners", () => {
    const { changes, seen, preferences } = record();
    const view = preferences.view();
    const calls: string[] = [];
    function listener(
      scope: string,
      { speed }: PreferenceOverrides
    ): void {
      calls.push(`${scope} ${speed}`);
    }
    view.subscribe(listener);
    const unsubscribe = preferences.subscribe(listener);

    view.assign(VIEW, "speed", 2);
    view.dispose();
    view.subscribe(listener);
    preferences.assign(VIEW, "speed", 3);
    unsubscribe();
    preferences.assign(VIEW, "speed", 4);

    assert.deepEqual(calls, ["view 2", "view 2", "view 3"]);
    assert.deepEqual(seen, [2, 3, 4]);
    assert.equal(view.values(VIEW).speed, 4);
    assert.equal(changes.length, 3);
  });
});
