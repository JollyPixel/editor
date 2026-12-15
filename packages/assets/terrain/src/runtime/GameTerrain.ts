// Import Third-party Dependencies
import {
  loadTerrainSnapshot,
  TerrainModel,
  TerrainStream,
  type ChunkCoord,
  type TerrainChanges,
  type TerrainReader,
  type TerrainView
} from "@jolly-pixel/terrain.renderer";
import type {
  OpenTerrain,
  TerrainSource
} from "@jolly-pixel/terrain.renderer/engine";

// Import Internal Dependencies
import type { TerrainPack } from "../asset/TerrainPack.ts";
import { TerrainMaterialBridge } from "./TerrainMaterialBridge.ts";

export type TerrainImages = ReadonlyMap<string, Uint8Array>;

export class GameTerrain implements TerrainSource {
  #pack: TerrainPack;
  #images: TerrainImages;

  constructor(
    pack: TerrainPack,
    images: TerrainImages
  ) {
    this.#pack = pack;
    this.#images = images;
  }

  open(): OpenTerrain {
    return new OpenGameTerrain(this.#pack, this.#images);
  }
}

class OpenGameTerrain implements OpenTerrain {
  #model = new TerrainModel();
  #stream: TerrainStream;
  #images: TerrainImages;
  #bridge: TerrainMaterialBridge | null = null;

  constructor(
    pack: TerrainPack,
    images: TerrainImages
  ) {
    this.#images = images;
    loadTerrainSnapshot(this.#model, pack.manifest);
    const stream = new TerrainStream(this.#model.terrain, this.#model.pointsOfInterest);
    stream.connect({
      subscribe: (coords) => {
        for (const coord of coords) {
          const chunk = pack.chunk(coord);
          if (chunk !== null) {
            stream.received(coord, chunk);
          }
        }
      },
      unsubscribe: () => undefined,
      read: (coords) => Promise.resolve(
        coords.flatMap((coord) => pack.chunk(coord) ?? [])
      )
    });
    this.#stream = stream;
  }

  get terrain(): TerrainReader {
    return this.#model.terrain;
  }

  get changes(): TerrainChanges {
    return this.#stream;
  }

  get decoding(): boolean {
    return this.#bridge?.decoding ?? false;
  }

  follow(
    chunk: ChunkCoord
  ): void {
    this.#stream.follow(chunk);
  }

  attach(
    view: TerrainView
  ): () => void {
    const bridge = new TerrainMaterialBridge({
      materials: this.#model.materials,
      view,
      images: {
        hold: (assetId) => {
          return {
            read: () => Promise.resolve(this.#images.get(assetId) ?? null),
            release: () => undefined
          };
        }
      },
      failed: (assetId, error) => console.warn(`[terrain] Texture ${assetId} cannot be drawn.`, error)
    });
    this.#bridge = bridge;
    view.focusOn(this.#model.pointsOfInterest.pointsOfInterest());

    return () => {
      bridge.dispose();
      this.#bridge = null;
    };
  }
}
