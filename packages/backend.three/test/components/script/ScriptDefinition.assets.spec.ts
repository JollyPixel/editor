// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { AssetReference } from "@jolly-pixel/asset";
import {
  Behavior,
  SceneProperty,
  ScriptDefinition,
  Systems,
  scriptPropertySlot
} from "@jolly-pixel/ecs";

// Import Internal Dependencies
import {
  SCRIPT_ASSET_TYPES,
  Sound,
  SoundAssetType
} from "../../../src/index.ts";
import { fakeAudioBuffer } from "../../helpers/audio/FakeAudioContext.ts";
import {
  createTestContext,
  createTestWorld
} from "../../helpers/scene/testWorld.ts";

// CONSTANTS
const kAssets = {
  [scriptPropertySlot("theme")]: { id: "theme", kind: "sound" },
  [scriptPropertySlot("hit")]: { id: "crate", kind: "texture" },
  stray: { id: "other", kind: "sound" }
};

class Jukebox extends Behavior {
  theme: Sound | null = null;
  hit: Sound | null = null;
  scratch: Sound | null = null;
}
for (const name of ["theme", "hit", "scratch"] as const) {
  SceneProperty({ type: "Sound" })(Jukebox.prototype, name);
}

describe("Components.ScriptDefinition asset properties", () => {
  const definition = new ScriptDefinition({ Jukebox }, { assetTypes: SCRIPT_ASSET_TYPES });

  test("hands a Sound property the sound set in its slot, and null otherwise", () => {
    const world = createTestWorld();
    const actor = world.createActor("jukebox");
    const theme = new Sound(fakeAudioBuffer());
    const jukebox = definition.create(actor, definition.parse({ behavior: "Jukebox" }), {
      ...createTestContext(definition, {}, "play"),
      assets: new Systems.ComponentAssets(definition.assets, kAssets, {
        resolve: <TValue>() => theme as TValue
      })
    }) as Jukebox;
    world.sceneManager.awake();

    assert.deepStrictEqual([jukebox.theme, jukebox.hit, jukebox.scratch], [theme, null, null]);
  });

  test("lists the sounds of Sound properties among the assets a scene loads", () => {
    const references = [...new Systems.ComponentDefinitions().register(definition).assets({
      actors: [
        {
          id: "a1",
          name: "jukebox",
          components: [{ id: "c1", type: "Script", data: { behavior: "Jukebox" }, assets: kAssets }]
        } as any
      ]
    })];

    assert.equal(references.length, 1);
    assert.ok(references[0].equals(new AssetReference("theme", SoundAssetType)));
  });
});
