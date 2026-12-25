// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { InvalidAssetFileError } from "@jolly-pixel/asset-server";
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import {
  ASSET_KINDS,
  createEnvironmentFile,
  ENVIRONMENT_KIND,
  environmentAssetKind
} from "#src/index.ts";

// CONSTANTS
const kHandler = environmentAssetKind();
const { default: kDefault, night: kNight } = Systems.ENVIRONMENT_PRESETS;

function encodeJSON(
  value: unknown
): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(value));
}

describe("environmentAssetKind", () => {
  test("stores .environment.json files", () => {
    assert.deepEqual(ASSET_KINDS.handlers().map(({ kind }) => kind), [ENVIRONMENT_KIND]);
    assert.deepEqual(ASSET_KINDS.descriptors.map(({ kind }) => kind), [ENVIRONMENT_KIND]);
    assert.deepEqual(kHandler.extensions, { ".environment.json": "application/json; charset=utf-8" });
  });

  test("creates the default environment, then stores, builds and clears a loaded one", async() => {
    const state = kHandler.create("dusk");
    assert.deepEqual(state.snapshot(), kDefault);

    kHandler.load(state, encodeJSON(kNight));
    for (const content of [
      await kHandler.serialize(state),
      await kHandler.build?.build(state, {} as never)
    ]) {
      assert.deepEqual(JSON.parse(new TextDecoder().decode(content as Uint8Array)), kNight);
    }

    kHandler.clear(state);
    assert.deepEqual(state.snapshot(), kDefault);
  });

  test("hands out a preset's copy to edit", () => {
    const file = createEnvironmentFile("night");

    assert.deepEqual(file, kNight);
    assert.notEqual(file.ambient, kNight.ambient);
  });

  test("refuses a stored environment with a malformed color", () => {
    const file = { ...kDefault, sky: { kind: "color", color: "red" } };

    assert.throws(() => kHandler.load(kHandler.create("dusk"), encodeJSON(file)), InvalidAssetFileError);
  });
});
