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
  ENVIRONMENT_ASSET,
  type EnvironmentFile
} from "../../../src/systems/environment/EnvironmentFile.ts";

// CONSTANTS
export const SCENE_ASSET = new AssetType<string>("scene-asset");

export type SceneAssets = ReturnType<typeof createSceneAssets>;

export function createSceneAssets(
  ids: readonly string[] = [],
  environments: Readonly<Record<string, EnvironmentFile>> = {}
) {
  const requested: string[] = [];
  const pending = new Map(
    ids.map((id) => [id, Promise.withResolvers<string>()])
  );
  const catalog = new AssetCatalog([
    ...ids.map((id) => new AssetRecord({
      id,
      kind: SCENE_ASSET.kind,
      path: `${id}.bin`
    })),
    ...Object.keys(environments).map((id) => new AssetRecord({
      id,
      kind: ENVIRONMENT_ASSET.kind,
      path: `${id}.environment`
    }))
  ]);
  const loaders = new AssetLoaderRegistry()
    .register(SCENE_ASSET, {
      load: async({ id }) => {
        requested.push(id.value);

        return await pending.get(id.value)?.promise ?? "";
      }
    })
    .register(ENVIRONMENT_ASSET, {
      load: async({ id }) => environments[id.value]
    });

  return {
    coordinator: new AssetCoordinator({ catalog, loaders }),
    requested,
    reference: (id: string) => new AssetReference(id, SCENE_ASSET),
    resolve: (id: string) => pending.get(id)?.resolve(id),
    reject: (id: string, error: Error) => pending.get(id)?.reject(error)
  };
}
