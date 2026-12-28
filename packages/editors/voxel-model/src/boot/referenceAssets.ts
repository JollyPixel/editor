// Import Third-party Dependencies
import {
  CATALOG_CREATE,
  TEXTURE_ASSET,
  TEXTURE_KIND
} from "@jolly-pixel/asset-server/client";
import {
  PIXEL_ART_ASSET,
  PIXEL_ART_KIND,
  type PixelArtDocumentKind
} from "@jolly-pixel/asset.pixel-art/client";
import type { EditorSession } from "@jolly-pixel/editor.host";
import { TEXTURE_DOCUMENT_KIND } from "@jolly-pixel/asset.scene/contract";
import { errorMessage } from "@jolly-pixel/utils";
import { pickFiles } from "@jolly-pixel/utils/dom";

// Import Internal Dependencies
import type { ReferenceAssets } from "../features/reference/ReferenceImages.ts";
import { ImageFileReference } from "./ImageFileReference.ts";
import { PixelArtReference } from "./PixelArtReference.ts";

// CONSTANTS
const kFolder = "references/";
const kImageTypes = "image/png,image/jpeg,image/webp,image/gif,image/bmp";
const kCompressedExtension = ".ktx2";

export function sessionReferenceAssets(
  session: Pick<EditorSession, "catalog" | "assets" | "pickAsset">,
  pixelKind: PixelArtDocumentKind
): ReferenceAssets {
  const { assets, catalog } = session;

  return {
    has: ({ id, kind }) => catalog.record(id)?.kind === kind,
    canImport: () => catalog.can(CATALOG_CREATE),
    pick: () => session.pickAsset({
      kinds: [PIXEL_ART_ASSET, TEXTURE_ASSET],
      title: "Pick a reference image",
      accepts: ({ id }) => {
        const path = catalog.record(id)?.path ?? "";

        return !path.toLowerCase().endsWith(kCompressedExtension);
      }
    }),
    async importImage() {
      const [file] = await pickFiles({ accept: kImageTypes });
      if (file === undefined) {
        return null;
      }

      const id = await catalog.create(
        `${kFolder}${file.name}`,
        new Uint8Array(await file.arrayBuffer()),
        {
          kind: TEXTURE_KIND,
          onConflict: "suffix"
        }
      );

      return { id, kind: TEXTURE_KIND };
    },
    open({ id, kind }) {
      try {
        return kind === PIXEL_ART_KIND ?
          new PixelArtReference(assets.open(pixelKind, id)) :
          new ImageFileReference(assets.open(TEXTURE_DOCUMENT_KIND, id));
      }
      catch (error) {
        return {
          picture: null,
          problem: errorMessage(error),
          subscribe: () => () => undefined,
          release: () => undefined
        };
      }
    },
    subscribe(listener) {
      catalog.on("change", listener);
      catalog.on("rights", listener);

      return () => {
        catalog.off("change", listener);
        catalog.off("rights", listener);
      };
    }
  };
}
