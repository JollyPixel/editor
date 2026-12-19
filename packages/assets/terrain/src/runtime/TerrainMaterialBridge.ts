// Import Third-party Dependencies
import {
  MATERIAL_MAPS,
  MaterialTextureLoader,
  type DecodedMaterialImage,
  type MaterialImageSource,
  type MaterialMap,
  type TerrainMaterialsReader,
  type TerrainView
} from "@jolly-pixel/terrain.renderer";

export interface MaterialImageHold extends MaterialImageSource {
  release(): void;
}

export interface MaterialImages {
  hold(
    assetId: string,
    changed: () => void
  ): MaterialImageHold;
}

export interface TerrainMaterialBridgeOptions {
  materials: TerrainMaterialsReader;
  view: Pick<
    TerrainView,
    "materialTextureSize" | "materialChanged" | "materialRemoved" | "writeMaterialMap" | "cliff"
  >;
  images: MaterialImages;
  decode?(bytes: Uint8Array, size: number): Promise<DecodedMaterialImage>;
  failed?(assetId: string, error: unknown): void;
}

class HeldImage implements MaterialImageSource {
  readonly assetId: string;
  readonly hold: MaterialImageHold;

  constructor(
    assetId: string,
    hold: MaterialImageHold
  ) {
    this.assetId = assetId;
    this.hold = hold;
  }

  read(): Promise<Uint8Array | null> {
    return this.hold.read();
  }
}

export class TerrainMaterialBridge {
  #options: TerrainMaterialBridgeOptions;
  #loader: MaterialTextureLoader<HeldImage>;
  #held = new Map<string, HeldImage>();
  #slots = new Set<number>();

  constructor(
    options: TerrainMaterialBridgeOptions
  ) {
    this.#options = options;
    const { failed } = options;
    this.#loader = new MaterialTextureLoader({
      view: options.view,
      decode: options.decode,
      failed: (image, error) => failed?.(image.assetId, error)
    });
    this.sync();
  }

  get decoding(): boolean {
    return this.#loader.decoding;
  }

  sync(): void {
    const { view, materials } = this.#options;
    const bySlot = new Map(
      materials.materials().map((material) => [material.slot, material])
    );
    for (const slot of this.#slots) {
      if (!bySlot.has(slot)) {
        this.#slots.delete(slot);
        for (const map of MATERIAL_MAPS) {
          this.#release(slot, map);
        }
        this.#loader.forget(slot);
        view.materialRemoved(slot);
      }
    }
    this.#loader.textureSize = materials.textureSize;
    for (const material of bySlot.values()) {
      this.#slots.add(material.slot);
      view.materialChanged(material.slot, {
        tiling: material.tiling,
        stochastic: material.stochastic,
        heightBlend: material.heightBlend
      });
      for (const map of MATERIAL_MAPS) {
        this.#assign(material.slot, map, material[map]?.id ?? null);
      }
    }
    const { cliff } = materials;
    const cliffMaterial = cliff.material === null ? undefined : materials.material(cliff.material);
    view.cliff = cliffMaterial === undefined ? null : { slot: cliffMaterial.slot, angle: cliff.angle };
  }

  dispose(): void {
    this.#loader.dispose();
    for (const image of this.#held.values()) {
      image.hold.release();
    }
    this.#held.clear();
    this.#slots.clear();
  }

  #assign(
    slot: number,
    map: MaterialMap,
    assetId: string | null
  ): void {
    const key = `${slot}:${map}`;
    if ((this.#held.get(key)?.assetId ?? null) !== assetId) {
      this.#release(slot, map);
      if (assetId !== null) {
        const hold = this.#options.images.hold(assetId, () => this.#loader.reload(slot, map));
        this.#held.set(key, new HeldImage(assetId, hold));
      }
    }
    this.#loader.assign(slot, map, this.#held.get(key) ?? null);
  }

  #release(
    slot: number,
    map: MaterialMap
  ): void {
    const key = `${slot}:${map}`;
    this.#held.get(key)?.hold.release();
    this.#held.delete(key);
  }
}
