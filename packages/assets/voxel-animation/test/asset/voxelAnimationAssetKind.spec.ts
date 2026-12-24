// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as EventStore from "@jolly-pixel/event-store";
import { MemoryAssetSource } from "@jolly-pixel/asset-source";
import {
  createAssetBackend,
  InvalidAssetFileError
} from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import {
  VOXEL_ANIMATION_FILE,
  VOXEL_ANIMATION_KIND,
  voxelAnimationAssetKind
} from "#src/index.ts";
import {
  clip,
  key
} from "../helpers/clips.ts";

// CONSTANTS
const kEmptySet = { version: 1, rig: "", clips: [] };

describe("voxel animation file", () => {
  test("loads and serializes a set, storing linear keys without their interpolation", async() => {
    const handler = voxelAnimationAssetKind();
    const state = handler.create("set");
    const rotation = [key(0, 15), key(12, 30, "smooth")];
    const clips = [clip("walk", { tracks: [{ path: "body", rotation }] })];

    handler.load(state, VOXEL_ANIMATION_FILE.encode({ version: 1, rig: "Humanoid", clips }));
    assert.deepEqual(state.toJSON(), { rig: "Humanoid", clips });

    const stored = JSON.parse(new TextDecoder().decode(await handler.serialize(state)));
    assert.deepEqual(stored, {
      version: 1,
      rig: "Humanoid",
      clips: [clip("walk", {
        tracks: [{
          path: "body",
          rotation: [{ tick: 0, value: { x: 15, y: 0, z: 0 } }, rotation[1]] as typeof rotation
        }]
      })]
    });

    handler.clear(state);
    assert.deepEqual(state.toJSON(), { rig: "", clips: [] });
  });

  test("rejects bytes that are not JSON, not a set, or an inconsistent set", () => {
    const handler = voxelAnimationAssetKind();
    const cases = [
      "{",
      JSON.stringify({ version: 1, rig: "" }),
      JSON.stringify({ ...kEmptySet, version: 2 }),
      JSON.stringify({ ...kEmptySet, clips: [clip("walk"), clip("walk")] })
    ];

    for (const content of cases) {
      assert.throws(
        () => handler.load(handler.create("set"), new TextEncoder().encode(content)),
        InvalidAssetFileError,
        content
      );
    }
  });

  test("an asset created without content is an empty set", async() => {
    await using eventStore = EventStore.persistence.memory();
    const source = new MemoryAssetSource();
    await using backend = await createAssetBackend({
      source,
      eventStore,
      handlers: [voxelAnimationAssetKind()],
      reconcile: {
        watch: false
      }
    });
    const path = "animations/humanoid.voxelanim.json";

    const created = (await backend.writer.create({
      path,
      kind: VOXEL_ANIMATION_KIND,
      actor: { type: "user", id: "alice" }
    })).unwrap();
    await backend.flush();

    const record = backend.catalog.snapshot().assets
      .find(({ id }) => id === created.assetId);
    assert.equal(record?.kind, VOXEL_ANIMATION_KIND);
    assert.deepEqual(VOXEL_ANIMATION_FILE.decode(await source.read(path)), kEmptySet);
  });
});
