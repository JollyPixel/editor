// Import Node.js Dependencies
import { mock } from "node:test";

// Import Third-party Dependencies
import {
  AssetCatalog,
  AssetCoordinator,
  AssetLoaderRegistry
} from "@jolly-pixel/asset";
import {
  Actor,
  Systems,
  type ActorOptions
} from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { ThreeSceneGraph } from "../../../src/scene/ThreeSceneGraph.ts";

export function createTestWorld<TFields extends object>(
  fields: TFields = {} as TFields
) {
  const graph = new ThreeSceneGraph();
  const keepAlives = new Set<() => boolean>();
  const world = {
    logger: new Systems.Logger(),
    assetCoordinator: new AssetCoordinator({
      catalog: new AssetCatalog(),
      loaders: new AssetLoaderRegistry()
    }),
    audio: graph.createAudio(),
    renderer: { source: null },
    keepAlives,
    keepAlive(
      predicate: () => boolean
    ) {
      keepAlives.add(predicate);

      return () => keepAlives.delete(predicate);
    },
    invalidate: mock.fn(),
    createActor(
      name = "actor",
      options: Partial<ActorOptions<any>> = {}
    ) {
      return new Actor(this as any, { name, ...options });
    },
    ...fields,
    sceneManager: null as unknown as Systems.SceneManager
  };
  world.sceneManager = new Systems.SceneManager(world as any, graph);

  return world;
}

export function createTestContext<TAssets extends Systems.ComponentAssetValues>(
  definition: Pick<Systems.ComponentDefinition<any, any, TAssets>, "assets">,
  values: Readonly<Record<string, unknown>> = {},
  mode: Systems.SceneMode = "edit"
): Systems.ComponentContext<TAssets> {
  const types = definition.assets ?? {} as Systems.ComponentAssetTypes<TAssets>;
  const references = Object.fromEntries(Object.keys(values).map(
    (slot) => [slot, { id: slot, kind: types[slot]?.kind.value ?? "texture" }]
  ));

  return {
    mode,
    preview: false,
    bindings: Systems.ComponentBindings.NONE,
    assets: new Systems.ComponentAssets(types, references, {
      resolve: <TValue>({ id }: { id: string; }) => values[id] as TValue | null
    })
  };
}
