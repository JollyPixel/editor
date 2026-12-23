// Import Internal Dependencies
import {
  AssetCatalog,
  AssetCoordinator,
  AssetLoaderRegistry,
  AssetRecord,
  AssetReference,
  AssetType,
  type AssetLoader
} from "../../src/index.ts";

// CONSTANTS
const kTextAsset = new AssetType<string>("text");
export const GREETING = new AssetReference("greeting", kTextAsset);
export const FAREWELL = new AssetReference("farewell", kTextAsset);
const kMesh = new AssetReference("mesh", new AssetType("model"));

export function createCoordinator(
  load: AssetLoader<string>["load"] = async(record) => record.path.value
): AssetCoordinator {
  return new AssetCoordinator({
    catalog: new AssetCatalog(
      [GREETING, FAREWELL, kMesh].map(({ id, kind }) => new AssetRecord({
        id,
        kind,
        path: `memory:${id}`
      }))
    ),
    loaders: new AssetLoaderRegistry().register(kTextAsset, { load })
  });
}
