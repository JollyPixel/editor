// Import Third-party Dependencies
import {
  isMaterialCommand,
  type TerrainDocument
} from "@jolly-pixel/asset.terrain/client";
import {
  TerrainMaterialBridge,
  type MaterialImageHold,
  type TerrainMaterialBridgeOptions
} from "@jolly-pixel/asset.terrain/runtime";

// Import Internal Dependencies
import type {
  TextureLease,
  TextureLeases
} from "../model/TextureLeases.ts";

export interface MaterialTexturesOptions extends Omit<TerrainMaterialBridgeOptions, "materials" | "images"> {
  document: Pick<TerrainDocument, "materials" | "subscribe">;
  leases: Pick<TextureLeases, "hold">;
}

class LeasedImage implements MaterialImageHold {
  readonly #lease: TextureLease;

  constructor(
    lease: TextureLease
  ) {
    this.#lease = lease;
  }

  async read(): Promise<Uint8Array | null> {
    await this.#lease.ready;

    return this.#lease.document.bytes;
  }

  release(): void {
    this.#lease.release();
  }
}

export class MaterialTextures {
  #bridge: TerrainMaterialBridge;
  #unsubscribe: Array<() => void>;

  constructor(
    options: MaterialTexturesOptions
  ) {
    const { document, leases, ...bridgeOptions } = options;
    this.#bridge = new TerrainMaterialBridge({
      ...bridgeOptions,
      materials: document.materials,
      images: {
        hold: (assetId, changed) => new LeasedImage(leases.hold(assetId, changed))
      }
    });
    this.#unsubscribe = [
      document.subscribe("change", ({ command }) => {
        if (isMaterialCommand(command)) {
          this.#bridge.sync();
        }
      }),
      document.subscribe("reset", () => this.#bridge.sync())
    ];
  }

  get decoding(): boolean {
    return this.#bridge.decoding;
  }

  dispose(): void {
    for (const unsubscribe of this.#unsubscribe.splice(0)) {
      unsubscribe();
    }
    this.#bridge.dispose();
  }
}
