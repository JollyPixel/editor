// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  AssetCatalog,
  AssetCoordinator,
  AssetLoaderRegistry,
  AssetRecord,
  AssetReference,
  AssetType
} from "@jolly-pixel/asset";

// Import Internal Dependencies
import {
  Behavior,
  SceneProperty,
  ScriptDefinition
} from "../../../src/index.ts";
import { HeadlessWorld } from "../../../src/systems/HeadlessWorld.ts";
import {
  ComponentDefinitions,
  type SceneComponentFile
} from "../../../src/systems/scene/file/index.ts";
import { createComponentFile } from "../../helpers/scene/sceneFile.ts";

describe("ComponentDefinitions capture of a script", () => {
  class Jingle {}
  class Chest extends Behavior {
    opened: Jingle | null = null;
    closed: Jingle | null = null;
  }
  SceneProperty({ type: "Sound" })(Chest.prototype, "opened");
  SceneProperty({ type: "Sound" })(Chest.prototype, "closed");
  class Key extends Behavior {}

  const script = { id: "chest-script", kind: "script" };
  const creak = { id: "creak", kind: "sound" };
  const slam = { id: "slam", kind: "sound" };
  const bell = { id: "bell", kind: "sound" };
  const jingleAsset = new AssetType<Jingle>("sound");

  async function createChest() {
    const assetCoordinator = new AssetCoordinator({
      catalog: new AssetCatalog([creak, slam, bell].map(({ id, kind }) => new AssetRecord({
        id,
        kind,
        path: `sounds/${id}.ogg`
      }))),
      loaders: new AssetLoaderRegistry().register(jingleAsset, {
        load: async() => new Jingle()
      })
    });
    const loaded = new Map<string, Jingle>();
    for (const { id } of [creak, slam, bell]) {
      loaded.set(id, await assetCoordinator.load(new AssetReference(id, jingleAsset)));
    }
    const components = new ComponentDefinitions().register(
      new ScriptDefinition({}, { assetTypes: { Sound: jingleAsset } })
    );
    const world = new HeadlessWorld({ assetCoordinator });
    const actor = world.createActor("chest");
    world.sceneManager.awake();
    function build(
      entry: SceneComponentFile
    ) {
      return components.create(actor, entry, {
        mode: "play",
        preview: false,
        resolver: {
          resolve: ({ id }) => (id === script.id ? { Chest, Key, Coffer: Chest } : loaded.get(id)) as any
        },
        scene: {
          actor: () => null,
          component: () => null
        }
      });
    }
    const entry = createComponentFile("chest", "Script", {
      behavior: "Chest",
      properties: {}
    }, {
      script,
      "property:opened": creak,
      "property:closed": slam
    });
    const chest = build(entry);
    assert.ok(chest instanceof Chest);

    return { actor, components, build, entry, chest, loaded };
  }

  test("keeps the script of a behavior added by code, which builds again", async() => {
    const { actor, components, build, chest } = await createChest();
    const key = components.capture(actor.addComponentAndGet(Key));
    assert.deepEqual(key?.assets, { script });
    assert.ok(build(key) instanceof Key);

    const copy = actor.addComponentAndGet(Chest);
    copy.opened = chest.closed;
    const saved = components.capture(copy);
    assert.deepEqual(saved?.assets, { script, "property:opened": slam });
    const again = build(saved);
    assert.ok(again instanceof Chest);
    assert.deepEqual([again.opened, again.closed], [chest.closed, null]);
  });

  test("keeps the export name a behavior was built from when its class has several", async() => {
    const { components, build, entry } = await createChest();
    const coffer = { ...entry, id: "coffer", data: { behavior: "Coffer", properties: {} } };
    const built = build(coffer);
    assert.ok(built instanceof Chest);
    assert.deepEqual(components.capture(built), coffer);
  });

  test("writes the sounds its fields hold now, and keeps the file's when it does not know one", async() => {
    const { components, entry, chest, loaded } = await createChest();
    assert.deepEqual(components.capture(chest), entry);
    chest.opened = loaded.get(bell.id) ?? null;
    assert.deepEqual(components.capture(chest)?.assets, {
      script,
      "property:opened": bell,
      "property:closed": slam
    });
    chest.opened = null;
    chest.closed = new Jingle();
    assert.deepEqual(components.capture(chest)?.assets, { script, "property:closed": slam });
  });
});
