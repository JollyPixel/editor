// Import Third-party Dependencies
import {
  FONT_ASSET,
  fontDocumentKind,
  type Typeface
} from "@jolly-pixel/asset.font/client";
import type { SceneAssetSource } from "@jolly-pixel/asset.scene/contract";
import { Font } from "three/examples/jsm/loaders/FontLoader.js";

// Import Internal Dependencies
import { LeasedAssets } from "./LeasedAssets.ts";

// CONSTANTS
const kFontDocumentKind = fontDocumentKind();

export const FONT_ASSETS: SceneAssetSource<Font> = {
  descriptor: FONT_ASSET,
  documentKinds: [kFontDocumentKind],
  open: (session, updates) => new LeasedAssets(updates, {
    open: (assetId) => session.assets.open(kFontDocumentKind, assetId),
    decode: (typeface: Typeface) => new Font({
      ...typeface,
      original_font_information: {}
    })
  })
};
