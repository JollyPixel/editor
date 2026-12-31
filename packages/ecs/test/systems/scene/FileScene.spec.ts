// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  type Actor,
  Behavior,
  SignalEvent
} from "../../../src/index.ts";
import { HeadlessWorld } from "../../../src/systems/HeadlessWorld.ts";
import { HeadlessSceneGraph } from "../../../src/systems/scene/HeadlessSceneGraph.ts";
import {
  ComponentDefinitions,
  FileScene,
  type ComponentDefinition,
  type FileSceneOptions,
  type SceneActorFile,
  type SceneConnectionFile,
  type SceneFile
} from "../../../src/systems/scene/file/index.ts";
import {
  ENVIRONMENT_PRESETS,
  type EnvironmentFile
} from "../../../src/systems/environment/index.ts";
import { createCaptureLogger } from "../../helpers/captureLogger.ts";
import {
  createSceneAssets,
  SCENE_ASSET
} from "../../helpers/scene/sceneAssets.ts";
import {
  createActorFile,
  createComponentFile,
  createPrefabInstance,
  createPrefabs
} from "../../helpers/scene/sceneFile.ts";

class Model extends Behavior {
  model: string | null = null;
}

class Lever extends Behavior {
  readonly pulled = new SignalEvent<[force: number]>();

  awake() {
    this.pulled.emit(1);
  }
}

class Door extends Behavior {
  readonly forces: number[] = [];

  open(
    force: number
  ) {
    this.forces.push(force);
  }
}

// CONSTANTS
const kDusk: EnvironmentFile = {
  ...ENVIRONMENT_PRESETS.default,
  sky: { kind: "color", color: "#ff0000" }
};
const kModelDefinition: ComponentDefinition<null, Model, { model: string; }> = {
  type: "Model",
  assets: { model: SCENE_ASSET },
  parse: () => null,
  create: (actor, _data, { assets }) => Object.assign(actor.addComponentAndGet(Model), {
    model: assets.resolve("model")
  })
};
const kConnection: SceneConnectionFile = {
  id: "c1",
  signal: "pulled",
  target: "door",
  method: "open"
};

function modelActor(
  id: string,
  assetId: string,
  kind = SCENE_ASSET.kind.value
): SceneActorFile {
  return createActorFile(id, {
    components: [createComponentFile("model", "Model", {}, { model: { id: assetId, kind } })]
  });
}

function leverAndDoor(
  ...connections: SceneConnectionFile[]
): SceneActorFile[] {
  return [
    createActorFile("lever", {
      components: [{ ...createComponentFile("lever", "Lever"), connections }]
    }),
    createActorFile("door", { components: [createComponentFile("door", "Door")] })
  ];
}

function createLevel(
  actors: SceneActorFile[],
  options: Partial<FileSceneOptions> & { deferred?: boolean; environment?: string; } = {}
) {
  const { deferred = false, environment, ...sceneOptions } = options;
  const environments: (EnvironmentFile | "disposed")[] = [];
  class EnvironmentGraph extends HeadlessSceneGraph {
    override createEnvironment() {
      return {
        apply: (applied: EnvironmentFile) => environments.push(applied),
        dispose: () => environments.push("disposed")
      };
    }
  }
  const { logger, warnings } = createCaptureLogger();
  const assets = createSceneAssets(["knight", "mage"], { dusk: kDusk });
  assets.resolve("knight");
  assets.resolve("mage");
  const world = new HeadlessWorld({
    logger,
    graph: new EnvironmentGraph(),
    assetCoordinator: assets.coordinator
  });
  const file: SceneFile = {
    version: 1,
    environment: environment === undefined ? null : { id: environment, kind: "environment" },
    actors
  };
  const scene = new FileScene("level", deferred ? async() => file : file, {
    components: new ComponentDefinitions().register(kModelDefinition, ...[Lever, Door].map((type) => {
      return {
        type: type.name,
        parse: () => null,
        create: (actor: Actor) => actor.addComponentAndGet(type)
      };
    })),
    ...sceneOptions
  });

  return {
    world,
    file,
    scene,
    assets,
    warnings,
    environments,
    async load() {
      await world.sceneManager.loadScene(scene).done;
      world.sceneManager.beginFrame();
    },
    find<T extends Behavior>(path: string, type: new (...args: any[]) => T): T {
      const component = world.sceneManager.findActor(path)?.findComponent(type);
      assert.ok(component, `${type.name} of "${path}" is not built`);

      return component;
    }
  };
}

describe("FileScene assets", () => {
  test("loads a deferred file, then its assets and environment, disposed when unloaded", async() => {
    const { world, file, scene, assets, environments, load, find } = createLevel(
      [modelActor("hero", "knight")],
      { deferred: true, environment: "dusk" }
    );
    assert.throws(() => scene.file, /Scene "level" has not loaded its file yet/);
    await load();
    assert.equal(scene.file, file);
    assert.deepEqual(
      Array.from(scene.assetsToLoad(assets.coordinator), (reference) => reference.toJSON()),
      [assets.reference("knight").toJSON(), file.environment]
    );
    assert.equal(find("hero", Model).model, "knight");
    assert.deepEqual(environments, [kDusk]);
    world.sceneManager.unloadScene(scene);
    assert.deepEqual(environments, [kDusk, "disposed"]);
  });

  test("renders the default environment without one, or when it is gone", async() => {
    for (const environment of [undefined, "ghost"]) {
      const { environments, load } = createLevel([], { environment });
      await load();
      assert.deepEqual(environments, [ENVIRONMENT_PRESETS.default]);
    }
  });

  test("loads and builds the assets of its prefabs, with the overrides of each instance", async() => {
    const mage = { id: "mage", kind: SCENE_ASSET.kind.value };
    const { scene, assets, load, find } = createLevel([
      createPrefabInstance("castle", "keep"),
      createPrefabInstance("tower", "keep", { components: { model: { assets: { model: mage } } } })
    ], {
      prefabs: createPrefabs({ keep: [modelActor("hero", "knight")] })
    });
    await load();
    assert.deepEqual(assets.requested, ["knight", "mage"]);
    assert.equal(find("castle/hero", Model).model, "knight");
    assert.equal(find("tower/hero", Model).model, "mage");
    assert.deepEqual(
      scene.capture().actors.slice(0, 2).map(({ id, parentId, prefab }) => [id, parentId, prefab]),
      [["castle", null, undefined], ["castle/hero", "castle", undefined]]
    );
  });

  test("never includes its own scene through a prefab cycle", async() => {
    const actors = [modelActor("hero", "knight"), createPrefabInstance("castle", "keep")];
    const { world, scene, assets, load } = createLevel(actors, {
      sceneId: "level",
      prefabs: createPrefabs({
        level: actors,
        keep: [createPrefabInstance("back", "level")]
      })
    });
    await load();
    assert.equal([...scene.assetsToLoad(assets.coordinator)].length, 1);
    assert.deepEqual(world.sceneManager.findActor("castle/back")?.children, []);
  });

  test("skips a component whose asset is gone or of another kind, and builds the rest", async() => {
    const { world, warnings, load, find } = createLevel([
      modelActor("gone", "ghost"),
      modelActor("other", "mage", "texture"),
      modelActor("hero", "knight")
    ]);
    await load();
    assert.equal(find("hero", Model).model, "knight");
    for (const [index, [actor, assetId]] of [["gone", "ghost"], ["other", "mage"]].entries()) {
      assert.equal(world.sceneManager.findActor(actor)?.hasComponent(Model), false);
      assert.deepEqual(warnings[index][1], { actor, type: "Model", assetId });
    }
    assert.equal(warnings.length, 2);
  });

  test("keeps the live persistent actor over the file actor that shares its id", async() => {
    const { world, load } = createLevel([
      createActorFile("player", { name: "saved player" }),
      createActorFile("sword", { parentId: "player" }),
      createActorFile("rock")
    ]);
    const player = world.createActor("player", { persistentId: "player", persistent: true });
    await load();
    const { tree } = world.sceneManager;
    assert.deepEqual(tree.children, [player, tree.findActor("rock")]);
    assert.deepEqual(player.children, []);
  });
});

describe("FileScene signals", () => {
  test("are wired before the actors awake, until their target is destroyed", async() => {
    const { world, load, find } = createLevel(leverAndDoor(kConnection));
    await load();
    const door = find("door", Door);
    const { pulled } = find("lever", Lever);
    pulled.emit(4);
    door.actor.removeComponent(door);
    pulled.emit(5);
    world.sceneManager.endFrame();
    pulled.emit(6);
    assert.deepEqual(door.forces, [1, 4]);
  });

  test("disconnect after the first emit when once, which a capture keeps", async() => {
    const once = { ...kConnection, once: true };
    const { scene, load, find } = createLevel(leverAndDoor(once));
    await load();
    find("lever", Lever).pulled.emit(4);
    assert.deepEqual(find("door", Door).forces, [1]);
    assert.deepEqual(scene.capture().actors[0].components[0].connections, [once]);
  });

  test("skip a broken connection with a warning, and wire the others", async() => {
    const { warnings, load, find } = createLevel(leverAndDoor(
      { ...kConnection, signal: "pushed" },
      { ...kConnection, target: "ghost" },
      { ...kConnection, method: "slam" },
      kConnection
    ));
    await load();
    assert.deepEqual(find("door", Door).forces, [1]);
    assert.deepEqual(
      warnings.map(([message]) => message),
      ["signal not found", "target not built", "method not found"].map(
        (problem) => `[WARN] [ecs.file-scene] Signal connection skipped: ${problem}`
      )
    );
  });

  test("stay inside each instance of a prefab", async() => {
    const { load, find } = createLevel(
      [createPrefabInstance("east", "keep"), createPrefabInstance("west", "keep")],
      { prefabs: createPrefabs({ keep: leverAndDoor(kConnection) }) }
    );
    await load();
    find("east/lever", Lever).pulled.emit(4);
    assert.deepEqual(find("east/door", Door).forces, [1, 4]);
    assert.deepEqual(find("west/door", Door).forces, [1]);
  });
});
