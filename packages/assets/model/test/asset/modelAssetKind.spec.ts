// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { assertVerdicts } from "@jolly-pixel/asset.common/testing";
import { MAX_KIND_CONTENT_BYTES } from "@jolly-pixel/asset-server";
import { roomBinding } from "@jolly-pixel/asset-server/testing";
import { SchemaParser } from "@jolly-pixel/network";

// Import Internal Dependencies
import {
  ASSET_KINDS,
  MODEL_KIND,
  modelAssetKind
} from "#src/index.ts";

// CONSTANTS
const kBytesPerMb = 1024 * 1024;
const kRefLimit = 256 * 1024;

test("ASSET_KINDS stores .glb, .gltf, .fbx and .obj files up to 64 MB, or to maxFileMb", () => {
  const [byDefault] = ASSET_KINDS.handlers();
  const [configured] = ASSET_KINDS.handlers({ maxFileMb: 100 });

  assert.equal(byDefault.kind, "model");
  assert.deepEqual(Object.keys(byDefault.extensions), [".glb", ".gltf", ".fbx", ".obj"]);
  assert.equal(byDefault.maxContentBytes, 64 * kBytesPerMb);
  assert.equal(configured.maxContentBytes, 100 * kBytesPerMb);
});

test("ASSET_KINDS takes maxFileMb in whole megabytes up to MAX_KIND_CONTENT_BYTES", () => {
  const parser = new SchemaParser(ASSET_KINDS.optionsSchema);
  const ceilingMb = MAX_KIND_CONTENT_BYTES / kBytesPerMb;

  assertVerdicts(parser, [
    {},
    { maxFileMb: 1 },
    { maxFileMb: ceilingMb }
  ], [
    { maxFileMb: 0 },
    { maxFileMb: ceilingMb + 1 },
    { maxFileMb: 1.5 },
    { maxFileMb: "64" },
    { maxFile: 64 }
  ]);
});

test("modelAssetKind compresses its content, sent as a reference above 256 KiB", async() => {
  const handler = modelAssetKind();
  const state = handler.create("model-1");
  const ref = { type: "ref", hash: "0".repeat(64), size: 1, ticket: "t" } as const;
  const live = handler.commands?.live?.(roomBinding({
    kind: MODEL_KIND,
    state,
    contentRef: async(_bytes, options) => {
      assert.equal(options?.compress, true);

      return ref;
    }
  }));

  assert.equal(live?.compressSnapshot, true);
  for (const [size, expected] of [[kRefLimit, null], [kRefLimit + 1, ref]] as const) {
    handler.load(state, new Uint8Array(size));
    assert.deepEqual(await live.encodeSnapshot?.(), expected, `${size} bytes`);
  }
});
