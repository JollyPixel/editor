// Import Third-party Dependencies
import { TEXTURE_ASSET } from "@jolly-pixel/asset-server";
import {
  TEXTURE_DOCUMENT_KIND,
  type SceneAssetSource
} from "@jolly-pixel/editor.host/scene";
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { LeasedAssets } from "./LeasedAssets.ts";

export const TEXTURE_ASSETS: SceneAssetSource<THREE.Texture> = {
  descriptor: TEXTURE_ASSET,
  documentKinds: [TEXTURE_DOCUMENT_KIND],
  open: (session, updates) => new LeasedAssets(updates, {
    open: (assetId) => session.assets.open(TEXTURE_DOCUMENT_KIND, assetId),
    async decode(
      bytes: Uint8Array
    ): Promise<THREE.Texture> {
      const url = URL.createObjectURL(new Blob([bytes.slice()]));
      try {
        const texture = await new THREE.TextureLoader().loadAsync(url);
        texture.colorSpace = THREE.SRGBColorSpace;

        return texture;
      }
      finally {
        URL.revokeObjectURL(url);
      }
    },
    dispose: (texture) => texture.dispose()
  })
};
