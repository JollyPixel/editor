// Import Third-party Dependencies
import type { AssetReferenceData } from "@jolly-pixel/asset";
import {
  SHADER_KIND,
  textDocumentKind,
  type ScriptDocument
} from "@jolly-pixel/asset.script/client";
import type { AssetLease } from "@jolly-pixel/asset-server/client";
import type {
  SceneAssetContext,
  SceneAssetResolver,
  SceneAssetUpdates
} from "@jolly-pixel/asset.scene/contract";
import type { Shader } from "@jolly-pixel/backend.three";
import type { ShaderModule } from "@jolly-pixel/scripting/three";

// Import Internal Dependencies
import { LeasedCompilation } from "../compilation/LeasedCompilation.ts";

interface OpenShader {
  lease: AssetLease<ScriptDocument>;
  compilation: LeasedCompilation<ShaderModule>;
}

// CONSTANTS
export const SHADER_DOCUMENT_KIND = textDocumentKind(SHADER_KIND);

export class SceneShaders implements SceneAssetResolver<Shader> {
  #session: SceneAssetContext;
  #updates: SceneAssetUpdates;
  #shaders = new Map<string, OpenShader>();

  constructor(
    session: SceneAssetContext,
    updates: SceneAssetUpdates
  ) {
    this.#session = session;
    this.#updates = updates;
  }

  resolve(
    reference: AssetReferenceData
  ): Shader | null {
    return this.#open(reference.id).compilation.value;
  }

  dispose(): void {
    for (const { lease, compilation } of this.#shaders.values()) {
      compilation.dispose();
      lease.release();
    }
    this.#shaders.clear();
  }

  #open(
    assetId: string
  ): OpenShader {
    let open = this.#shaders.get(assetId);
    if (open === undefined) {
      const lease = this.#session.assets.open(SHADER_DOCUMENT_KIND, assetId);
      const path = () => this.#session.catalog.record(assetId)?.path ?? assetId;
      open = {
        lease,
        compilation: new LeasedCompilation({
          lease,
          name: path,
          changed: () => this.#updates.loaded(assetId),
          load: async(source, name) => {
            const { loadShader } = await import("@jolly-pixel/scripting/three");

            return loadShader(source, name);
          },
          failed: (error) => {
            console.warn(`Shader "${path()}" kept its last working version`, error);
          }
        })
      };
      this.#shaders.set(assetId, open);
    }

    return open;
  }
}
