// Import Third-party Dependencies
import type {
  AssetLoadContext,
  AssetLoader,
  AssetRecord
} from "@jolly-pixel/asset";
import { MATERIAL_MAPS } from "@jolly-pixel/terrain.renderer";
import type { TerrainSource } from "@jolly-pixel/terrain.renderer/engine";
import * as THREE from "three";

// Import Internal Dependencies
import { TerrainPack } from "../asset/TerrainPack.ts";
import { GameTerrain } from "./GameTerrain.ts";

export class TerrainLoader implements AssetLoader<TerrainSource> {
  #manager: THREE.LoadingManager;

  constructor(
    manager: THREE.LoadingManager
  ) {
    this.#manager = manager;
  }

  async load(
    record: AssetRecord,
    context: AssetLoadContext
  ): Promise<TerrainSource> {
    const pack = TerrainPack.parse(await this.#read(record));
    const assetIds = new Set((pack.manifest.materials ?? []).flatMap(
      (material) => MATERIAL_MAPS.flatMap((map) => material[map]?.id ?? [])
    ));
    const images = new Map<string, Uint8Array>();
    await Promise.all(Array.from(assetIds, async(assetId) => {
      const image = context.assets.catalog.find(assetId);
      if (image !== undefined) {
        images.set(assetId, await this.#read(image));
      }
    }));

    return new GameTerrain(pack, images);
  }

  async #read(
    record: AssetRecord
  ): Promise<Uint8Array> {
    const path = record.path.toString();
    const content = await new THREE.FileLoader(this.#manager)
      .setResponseType("arraybuffer")
      .loadAsync(path);
    if (typeof content === "string") {
      throw new TypeError(`"${path}" was not read as binary.`);
    }

    return new Uint8Array(content);
  }
}
