// Import Internal Dependencies
import { TextureDocument } from "#src/document/TextureDocument.ts";
import {
  TextureFile,
  type TextureFileCatalog
} from "#src/file/TextureFile.ts";

export function textureFile(
  path: string,
  catalog: Partial<TextureFileCatalog> = {}
): { document: TextureDocument; file: TextureFile; } {
  const document = new TextureDocument();
  const file = new TextureFile({
    targetRecord: { id: "sky", path },
    catalog: {
      replace: () => Promise.reject(new Error("not used")),
      can: () => true,
      on: () => void 0,
      off: () => void 0,
      ...catalog
    }
  }, document);

  return { document, file };
}
