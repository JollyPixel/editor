// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { InvalidEntryError } from "@jolly-pixel/asset.common";

// Import Internal Dependencies
import { AnimationSet } from "#src/model/AnimationSet.ts";
import type {
  AnimationClipJSON,
  AnimationCommand
} from "#src/network/types.ts";
import {
  clip,
  clipAdded,
  key,
  keySet
} from "../helpers/clips.ts";

function createSet(
  ...commands: AnimationCommand[]
): AnimationSet {
  const set = new AnimationSet();
  for (const command of commands) {
    assert.equal(set.accepts(command), true, command.action);
    set.apply(command);
  }

  return set;
}

describe("AnimationSet", () => {
  test("a track path in another case or spacing is the same track", () => {
    const set = createSet(
      clipAdded("walk"),
      keySet("Body/Arm", "position", key(0, 1)),
      keySet("body/ ARM ", "position", key(12, 2)),
      clipAdded("run", { tracks: [{ path: "BODY/arm" }, { path: "Leg" }] })
    );

    assert.deepEqual(set.clip("walk")?.toJSON().tracks, [
      { path: "Body/Arm", position: [key(0, 1), key(12, 2)] }
    ]);
    assert.equal(set.clip("walk")?.keyAt("BODY/arm", "position", 12)?.value.x, 2);
    assert.deepEqual(set.trackPaths(), ["Body/Arm", "Leg"]);
  });

  test("renames a track in place with its keys", () => {
    const position = [key(0, 1)];
    const set = createSet(
      clipAdded("walk", { tracks: [{ path: "Body/Arm", position }, { path: "Leg" }] }),
      { action: "track-renamed", clipId: "walk", path: "body/arm", to: "BODY/ARM" },
      { action: "track-renamed", clipId: "walk", path: "body/arm", to: "Torso/Arm" }
    );

    assert.deepEqual(set.clip("walk")?.toJSON().tracks, [{ path: "Torso/Arm", position }, { path: "Leg" }]);
  });

  test("compares clip names trimmed and in any case, and finds a free one", () => {
    const set = createSet(
      clipAdded("walk", { name: "Walk" }),
      clipAdded("walk-2", { name: "Walk 2" })
    );

    assert.equal(set.clipNameTaken(" walk "), true);
    assert.equal(set.clipNameTaken("WALK", "walk"), false);
    assert.equal(set.freeClipName("Run"), "Run");
    assert.equal(set.freeClipName("walk 2"), "walk 3");
  });

  test("places a clip before a sibling, dropping a beforeId that names none", () => {
    const placed = { ...clipAdded("idle"), beforeId: "walk" } as AnimationCommand;
    const set = createSet(
      clipAdded("walk"),
      clipAdded("run"),
      placed,
      { action: "clip-moved", id: "run", beforeId: "idle" }
    );

    assert.deepEqual([...set.clips()].map(({ id }) => id), ["run", "idle", "walk"]);
    assert.equal(set.size, 3);
    assert.equal(set.nextClipAfter("idle"), "walk");
    assert.equal(set.nextClipAfter("walk"), undefined);
    assert.deepEqual(set.placeable(placed), placed);
    assert.deepEqual(
      set.placeable({ action: "clip-moved", id: "run", beforeId: "missing" }),
      { action: "clip-moved", id: "run" }
    );
  });

  test("keeps keys in tick order, one per tick, dropping emptied channels and tracks", () => {
    const set = createSet(
      clipAdded("walk"),
      keySet("arm", "rotation", key(12000, 90)),
      keySet("arm", "rotation", key(0, 0)),
      keySet("arm", "rotation", key(12000, 45, "step")),
      keySet("arm", "scale", key(0, 2))
    );
    const steps: [channel: "rotation" | "scale", tick: number, left: AnimationClipJSON["tracks"]][] = [
      ["scale", 0, [{ path: "arm", rotation: [key(0, 0), key(12000, 45, "step")] }]],
      ["rotation", 0, [{ path: "arm", rotation: [key(12000, 45, "step")] }]],
      ["rotation", 12000, []]
    ];

    for (const [channel, tick, left] of steps) {
      set.apply({ action: "key-removed", clipId: "walk", path: "arm", channel, tick });
      assert.deepEqual(set.clip("walk")?.toJSON().tracks, left, `${channel} at ${tick}`);
    }
  });

  test("refuses commands that name missing or repeated entries, or an fps off the tick grid", () => {
    const set = createSet(clipAdded("walk", { tracks: [{ path: "Arm" }, { path: "Leg" }] }));
    const renamed = { action: "track-renamed", clipId: "walk", path: "arm" } as const;
    const refused: AnimationCommand[] = [
      clipAdded("walk"),
      clipAdded("run", { fps: 7 }),
      clipAdded("run", { tracks: [{ path: "Body/Arm" }, { path: "body/arm" }] }),
      { action: "clip-added", clip: clip("run"), beforeId: "missing" },
      { action: "clip-removed", id: "run" },
      { action: "clip-changed", id: "run", patch: { name: "Run" } },
      { action: "clip-changed", id: "walk", patch: {} },
      { action: "clip-changed", id: "walk", patch: { fps: 7 } },
      { action: "clip-moved", id: "run" },
      { action: "clip-moved", id: "walk", beforeId: "walk" },
      keySet("arm", "scale", key(0, 1), "run"),
      { action: "key-removed", clipId: "walk", path: "arm", channel: "scale", tick: 0 },
      { action: "track-removed", clipId: "walk", path: "hand" },
      { action: "track-removed", clipId: "run", path: "arm" },
      { ...renamed, path: "hand", to: "Foot" },
      { ...renamed, to: "LEG" },
      { ...renamed, to: "Arm" }
    ];

    for (const command of refused) {
      assert.equal(set.accepts(command), false, JSON.stringify(command));
    }
  });

  test("changes only the clip fields a patch names", () => {
    const patch = { name: "Stroll", loop: false, fps: 30 };
    const set = createSet(clipAdded("walk"), { action: "clip-changed", id: "walk", patch });

    assert.deepEqual(set.clip("walk")?.toJSON(), clip("walk", patch));
  });

  test("rejects an inconsistent snapshot, keeping the set", () => {
    const set = createSet({ action: "rig-renamed", rig: "Humanoid" }, clipAdded("walk"));
    const before = set.toJSON();
    const cases: Record<string, AnimationClipJSON[]> = {
      "is repeated": [clip("a"), clip("a")],
      "repeats the track body/arm": [clip("a", { tracks: [{ path: "Body/Arm" }, { path: "body/arm" }] })],
      "position keys of arm out of order": [
        clip("a", { tracks: [{ path: "arm", position: [key(10, 0), key(5, 0)] }] })
      ]
    };

    for (const [problem, clips] of Object.entries(cases)) {
      assert.throws(() => set.load({ rig: "", clips }), (error) => (
        error instanceof InvalidEntryError && error.message.includes(problem)
      ), problem);
    }
    assert.deepEqual(set.toJSON(), before);
  });
});
