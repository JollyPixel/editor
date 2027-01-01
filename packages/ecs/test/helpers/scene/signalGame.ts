// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  AssetCatalog,
  AssetCoordinator,
  AssetLoaderRegistry,
  AssetRecord
} from "@jolly-pixel/asset";

// Import Internal Dependencies
import {
  Behavior,
  SCRIPT_MODULE_ASSET,
  SignalEvent,
  type Actor
} from "../../../src/index.ts";
import { HeadlessWorld } from "../../../src/systems/HeadlessWorld.ts";
import {
  ComponentDefinitions,
  FileScene,
  type ComponentDefinition,
  type SceneActorFile,
  type SceneConnectionBodyFile,
  type SceneConnectionFile,
  type ScenePrefabs,
  type SceneTemplateFile
} from "../../../src/systems/scene/file/index.ts";
import { createCaptureLogger } from "../captureLogger.ts";
import {
  createActorFile,
  createComponentFile
} from "./sceneFile.ts";

export class Lever extends Behavior {
  readonly pulled = new SignalEvent<[force: number]>();
  lastForce: number | null = null;

  protected override onDestroy(): void {
    if (this.lastForce !== null) {
      this.pulled.emit(this.lastForce);
    }
  }
}

export class Door extends Behavior {
  readonly calls: unknown[][] = [];

  open(
    ...args: unknown[]
  ): void {
    this.calls.push(args);
  }
}

// CONSTANTS
export const ALARM = { script: { id: "signals", kind: "script" }, name: "alarm" };
export const OPEN: SceneConnectionBodyFile = { signal: "pulled", target: "door", method: "open" };

function definition(
  type: typeof Lever | typeof Door
): ComponentDefinition<null, any> {
  return {
    type: type.name,
    parse: () => null,
    create: (actor: Actor) => actor.addComponentAndGet(type),
    methods: type === Door ? { ring: (door: Door) => door.calls.push(["ring"]) } : undefined
  };
}

export function lever(
  ...connections: SceneConnectionBodyFile[]
): SceneActorFile {
  return createActorFile("lever", {
    components: [
      {
        ...createComponentFile("lever", "Lever"),
        connections: connections.map((connection, index): SceneConnectionFile => {
          return { ...connection, id: `c${index}` };
        })
      }
    ]
  });
}

export function door(
  ...connections: SceneConnectionFile[]
): SceneActorFile {
  return createActorFile("door", {
    components: [{ ...createComponentFile("door", "Door"), connections }]
  });
}

export function createSignalGame(
  options: { prefabs?: ScenePrefabs; templates?: SceneTemplateFile[]; } = {}
) {
  const { prefabs, templates } = options;
  const alarm = new SignalEvent<[force: number]>();
  const { logger, warnings } = createCaptureLogger();
  const world = new HeadlessWorld({
    logger,
    assetCoordinator: new AssetCoordinator({
      catalog: new AssetCatalog([
        new AssetRecord({ id: "signals", kind: SCRIPT_MODULE_ASSET.kind, path: "signals.ts" })
      ]),
      loaders: new AssetLoaderRegistry().register(SCRIPT_MODULE_ASSET, {
        load: async() => {
          return { alarm, notSignal: 1 };
        }
      })
    })
  });
  const components = new ComponentDefinitions().register(definition(Lever), definition(Door));

  return {
    world,
    alarm,
    warnings,
    async load(
      ...actors: SceneActorFile[]
    ): Promise<void> {
      await world.sceneManager.loadScene(new FileScene("level", {
        version: 1,
        environment: null,
        actors,
        templates
      }, { components, prefabs })).done;
      world.sceneManager.beginFrame();
      world.sceneManager.endFrame();
    },
    actor(path: string): Actor {
      const actor = world.sceneManager.findActor(path);
      assert.ok(actor, `"${path}" is not built`);

      return actor;
    },
    pull(path = "lever"): void {
      this.actor(path).findComponent(Lever)?.pulled.emit(4);
    },
    calls(path = "door"): unknown[][] | undefined {
      return this.actor(path).findComponent(Door)?.calls;
    }
  };
}
