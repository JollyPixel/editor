// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { assertVerdicts } from "@jolly-pixel/asset.common/testing";
import {
  FoldedAsset,
  LiveAssetSession
} from "@jolly-pixel/asset-server/testing";
import { MessageParser } from "@jolly-pixel/network";

// Import Internal Dependencies
import { voxelAnimationAssetKind } from "#src/index.ts";
import { animationCommandProtocol } from "#src/network/AnimationCommand.schema.ts";
import { voxelAnimationDocumentKind } from "#src/network/client.ts";
import type { AnimationCommand } from "#src/network/types.ts";
import {
  clipAdded,
  key,
  keySet
} from "../helpers/clips.ts";

// CONSTANTS
const kHeader = { clientId: "A", seq: 1, timestamp: 1 };

async function setup() {
  const session = new LiveAssetSession(voxelAnimationAssetKind(), voxelAnimationDocumentKind(), {
    converged: ({ set }, state) => assert.deepEqual(set.toJSON(), state.toJSON())
  });
  await session.send("A", clipAdded("walk"));
  await session.send("A", clipAdded("run"));
  const { document } = await session.join("B");
  assert.deepEqual([...document.set.clipIds()], ["walk", "run"]);

  return {
    document,
    async settle(
      peer: AnimationCommand
    ): Promise<void> {
      await session.send("A", peer);
      await session.settle();
    }
  };
}

describe("voxel-animation convergence", () => {
  test("a local key and a peer key on other ticks both land", async() => {
    const { document, settle } = await setup();

    document.writeKey("walk", "arm", "rotation", key(0, 10));
    await settle(keySet("arm", "rotation", key(12000, 90)));

    assert.deepEqual(document.set.clip("walk")?.toJSON().tracks, [
      { path: "arm", rotation: [key(0, 10), key(12000, 90)] }
    ]);
  });

  test("a key set in a clip a peer removed meanwhile is dropped everywhere", async() => {
    const { document, settle } = await setup();

    document.writeKey("run", "leg", "position", key(0, 1));
    await settle({ action: "clip-removed", id: "run" });

    assert.equal(document.set.has("run"), false);
  });

  test("concurrent renames of the rig settle on the last one received", async() => {
    const { document, settle } = await setup();

    document.renameRig("Humanoid");
    await settle({ action: "rig-renamed", rig: "Biped" });

    assert.equal(document.set.rig, "Humanoid");
  });
});

test("arbitration refuses an undo removing a clip that a peer edited after its basis", () => {
  const live = new FoldedAsset(voxelAnimationAssetKind())
    .command({ ...kHeader, ...clipAdded("walk") })
    .live();
  assert.equal(live.arbitrate({ ...kHeader, action: "clip-removed", id: "run" }), null);
  live.arbitrate({ ...kHeader, action: "clip-changed", id: "walk", patch: { fps: 30 } })?.commit?.(5);

  for (const [basis, accepted] of [[3, false], [5, true], [undefined, true]] as const) {
    const removal = live.arbitrate({
      ...kHeader,
      action: "clip-removed",
      id: "walk",
      clientId: "B",
      basis
    });
    assert.equal(removal !== null, accepted, `basis ${basis}`);
  }
});

test("the protocol bounds ticks, lengths and paths, and refuses unknown patch fields", () => {
  const parser = new MessageParser(animationCommandProtocol);
  const patched = { action: "clip-changed", id: "walk" };
  assertVerdicts(parser, [
    keySet("arm", "scale", key(0, 1)),
    { ...patched, patch: { length: 1 } }
  ], [
    keySet("arm", "scale", key(-1, 1)),
    keySet("arm", "scale", key(0.5, 1)),
    keySet("", "scale", key(0, 1)),
    { ...patched, patch: { length: 0 } },
    { ...patched, patch: { tracks: [] } },
    { action: "track-renamed", clipId: "walk", path: "arm", to: "" }
  ], kHeader);
});
