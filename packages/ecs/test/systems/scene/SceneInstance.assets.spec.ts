// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { AssetType } from "@jolly-pixel/asset";

// Import Internal Dependencies
import type { ComponentDefinition } from "../../../src/systems/scene/file/index.ts";
import {
  createInstance,
  TAG_DEFINITION,
  TagComponent
} from "../../helpers/scene/sceneInstance.ts";
import {
  createActorFile,
  createComponentFile
} from "../../helpers/scene/sceneFile.ts";

// CONSTANTS
const kTexture = new AssetType<string>("texture");

describe("Systems.SceneInstance assets", () => {
  test("builds again every component that references a refreshed asset, built or waiting", () => {
    const loaded = new Set(["value:a"]);
    const { instance } = createInstance("edit", {
      definitions: [loadedMapDefinition(loaded)]
    });
    instance.add([
      createActorFile("actor", {
        components: [
          createComponentFile("built", "LoadedMap", {}, { map: { kind: "texture", id: "a" } }),
          createComponentFile("waiting", "LoadedMap", {}, { map: { kind: "texture", id: "b" } })
        ]
      })
    ]);
    const built = instance.component("built");
    assert.strictEqual(instance.component("waiting"), null);

    loaded.add("value:b");
    assert.equal(instance.refreshAsset("b"), true);
    assert.strictEqual((instance.component("waiting") as TagComponent).label, "value:b");
    assert.strictEqual(instance.component("built"), built);

    assert.equal(instance.refreshAsset("a"), true);
    assert.notStrictEqual(instance.component("built"), built);
    assert.equal(instance.refreshAsset("unused"), false);
  });

  test("rebuilds a refreshed component with the data last applied to it", () => {
    const { instance } = createInstance("edit", {
      definitions: [{
        ...TAG_DEFINITION,
        type: "Applied",
        apply: () => true
      }]
    });
    instance.add([
      createActorFile("actor", {
        components: [
          createComponentFile("tag", "Applied", { label: "old" }, { map: { kind: "texture", id: "a" } })
        ]
      })
    ]);

    assert.equal(instance.applyComponent("tag", "Applied", { label: "new" }), true);
    instance.refreshAsset("a");

    assert.strictEqual((instance.component("tag") as TagComponent).label, "new");
  });

  test("forgets the components waiting for an asset when their actor goes", () => {
    const { instance } = createInstance("edit", {
      definitions: [loadedMapDefinition(new Set())]
    });
    instance.add([
      createActorFile("actor", {
        components: [
          createComponentFile("waiting", "LoadedMap", {}, { map: { kind: "texture", id: "a" } })
        ]
      })
    ]);

    instance.remove("actor");

    assert.equal(instance.refreshAsset("a"), false);
  });
});

function loadedMapDefinition(
  loaded: ReadonlySet<string>
): ComponentDefinition<unknown, TagComponent> {
  return {
    type: "LoadedMap",
    assets: { map: kTexture },
    parse: (data) => data,
    create: (actor, _data, context) => {
      const map = context.assets.resolveSlot("map", kTexture);

      return map === null || !loaded.has(map) ?
        null :
        actor.addComponentAndGet(TagComponent, { label: map, context });
    }
  };
}
