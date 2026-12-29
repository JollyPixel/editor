// Import Third-party Dependencies
import { TEXTURE_ASSET } from "@jolly-pixel/asset-server/client";
import {
  decodeTexture,
  TEXTURE_DOCUMENT_KIND,
  type SceneAssetSource
} from "@jolly-pixel/asset.scene/contract";
import type * as THREE from "three/webgpu";

// Import Internal Dependencies
import { LeasedAssets } from "./LeasedAssets.ts";

export const TEXTURE_ASSETS: SceneAssetSource<THREE.Texture> = {
  descriptor: TEXTURE_ASSET,
  documentKinds: [TEXTURE_DOCUMENT_KIND],
  open: (session, updates) => new LeasedAssets(updates, {
    open: (assetId) => session.assets.open(TEXTURE_DOCUMENT_KIND, assetId),
    decode: decodeTexture,
    dispose: (texture) => texture.dispose()
  })
};
