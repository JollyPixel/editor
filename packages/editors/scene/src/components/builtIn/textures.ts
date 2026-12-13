// Import Third-party Dependencies
import {
  TEXTURE_ASSET,
  TEXTURE_KIND,
  type AssetRoomNotice
} from "@jolly-pixel/asset-server";
import { resolveBinarySnapshot } from "@jolly-pixel/asset-server/client";
import type { SceneAssetSource } from "@jolly-pixel/editor.host/scene";
import { SnapshotDocument } from "@jolly-pixel/history";
import {
  commandDocumentKind,
  type CommandDocumentKind
} from "@jolly-pixel/network/client";
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { LeasedAssets } from "./LeasedAssets.ts";

class TextureDocument extends SnapshotDocument<
  Uint8Array,
  Uint8Array | null
> {
  constructor() {
    super(null, (bytes) => (bytes.byteLength === 0 ? null : bytes));
  }
}

// CONSTANTS
const kTextureDocumentKind: CommandDocumentKind<
  typeof TEXTURE_KIND,
  TextureDocument,
  AssetRoomNotice
> = commandDocumentKind({
  kind: TEXTURE_KIND,
  createDocument: () => new TextureDocument(),
  keys: () => [],
  resolveSnapshot: resolveBinarySnapshot
});

export const TEXTURE_ASSETS: SceneAssetSource<THREE.Texture> = {
  descriptor: TEXTURE_ASSET,
  documentKinds: [kTextureDocumentKind],
  open: (session, updates) => new LeasedAssets(updates, {
    open: (assetId) => session.assets.open(kTextureDocumentKind, assetId),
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
