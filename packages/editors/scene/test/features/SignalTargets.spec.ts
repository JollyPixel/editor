// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { SceneConnectionBodyJSON } from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import { SignalTargets } from "#src/features/signals/SignalTargets.ts";
import {
  ALARM,
  signalLevel,
  wired
} from "../helpers/signals.ts";

// CONSTANTS
const kOpenHome = { id: "c1", signal: "pulled", target: "home/hinge", method: "open" };

describe("SignalTargets", () => {
  test("offers the scene's components that have methods, those inside instances included", () => {
    const targets = new SignalTargets(signalLevel().editing);

    assert.deepEqual(targets.componentOptions(), [
      { value: "leaf", label: "Door", group: "Door" },
      { value: "bell", label: "Bell", group: "Door" },
      { value: "home/hinge", label: "Door", group: "House / Gate" }
    ]);
    assert.deepEqual(
      ["leaf", "bell"].map((id) => targets.methodOptions(id).map(({ label }) => label)),
      [["open(force: number)", "slam(force: number, noise)"], ["ring()"]]
    );
    assert.deepEqual(targets.actorOptions().at(-1), {
      value: "home/handle",
      label: "Handle",
      group: "House"
    });
  });

  test("lists what an actor can connect, and inside an instance only what emits", () => {
    const targets = new SignalTargets(signalLevel().editing);

    assert.deepEqual(
      ["door", "home", "home/gate", "ghost"].map(
        (id) => targets.emitters(id).map(({ entry }) => entry.id)
      ),
      [["leaf", "bell"], ["home/grip"], ["home/hinge"], []]
    );
  });

  test("lists the connections that call an actor or one of its components", () => {
    const { editing } = signalLevel([
      kOpenHome,
      { id: "c2", signal: "pulled", actor: "home/gate", action: "hide" },
      { id: "c3", signal: "pulled", target: "leaf", method: "open" }
    ]);

    assert.deepEqual(
      Array.from(
        new SignalTargets(editing).incoming("home/gate"),
        ({ source, connection }) => [source.actorName, connection.id]
      ),
      [["Lever", "c1"], ["Lever", "c2"], ["House / Handle", "kit"]]
    );
  });

  test("describes a connection and what is wrong with it, unless its declarations still load", () => {
    const { editing, level } = signalLevel();
    level.addActor({ id: "slow", name: "Slow", components: [wired("slow-script", "Loading")] });
    const targets = new SignalTargets(editing);
    const cases: [SceneConnectionBodyJSON, text: string, problem: string | null][] = [
      [kOpenHome, "House / Gate › Door.open()", null],
      [
        { ...kOpenHome, target: "ghost" },
        "Missing component.open()",
        "The target component no longer exists."
      ],
      [{ ...kOpenHome, target: "slow-script" }, "Slow › Loading.open()", null],
      [{ ...kOpenHome, method: "lock" }, "House / Gate › Door.lock()", "Door has no method lock."],
      [
        { ...kOpenHome, method: "slam" },
        "House / Gate › Door.slam()",
        "slam takes 2 arguments, the signal sends 1."
      ],
      [{ signal: "pulled", actor: "home", action: "destroy" }, "Destroy House", null],
      [
        { signal: "pulled", actor: "ghost", action: "show" },
        "Show Missing actor",
        "The target actor no longer exists."
      ],
      [{ signal: "pulled", emit: ALARM }, "Emit alarm (Overworld)", null],
      [
        { signal: "pulled", emit: { ...ALARM, name: "gone" } },
        "Emit gone (Overworld)",
        "Overworld exports no signal gone."
      ],
      [{ on: ALARM, actor: "lever", action: "hide" }, "Hide this actor", null]
    ];

    for (const [connection, text, problem] of cases) {
      assert.equal(targets.describe("pull", connection), text);
      assert.equal(targets.problem("pull", connection), problem, text);
    }
    const slam = { on: ALARM, target: "leaf", method: "slam" };
    assert.equal(targets.describe("leaf", slam), "slam()");
    assert.equal(targets.problem("leaf", slam), "slam takes 2 arguments, the signal sends 1.");
    editing.assetSlots.canLoad = () => false;
    assert.equal(
      targets.problem("pull", { signal: "pulled", emit: ALARM }),
      "The script of the game signal no longer exists."
    );
  });
});
