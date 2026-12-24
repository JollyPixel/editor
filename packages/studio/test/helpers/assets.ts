// Import Third-party Dependencies
import type { AssetRecordData } from "@jolly-pixel/asset";

// Import Internal Dependencies
import {
  AssetKindSet,
  type AssetKindEntry,
  type KindEditor
} from "../../src/catalog/AssetKindSet.ts";
import { AssetPath } from "../../src/catalog/AssetPath.ts";
import { folderNodeId } from "../../src/catalog/AssetTreeModel.ts";

export function record(
  id: string,
  kind: string,
  path: string
): AssetRecordData {
  return {
    id,
    kind,
    path
  };
}

export function kindEntry(
  kind: string,
  label: string,
  extensions: string[],
  fields: Partial<AssetKindEntry> = {}
): AssetKindEntry {
  return {
    kind,
    label,
    extension: extensions[0],
    extensions,
    ...fields
  };
}

export function kindSet(
  kinds: AssetKindEntry[],
  editors: Record<string, string[]> = {},
  maxContentBytes = 1024
): AssetKindSet {
  return new AssetKindSet({
    kinds,
    editors: Object.entries(editors).map(([name, opened]): KindEditor => {
      return {
        package: `@jolly-pixel/editor.${name}`,
        kinds: opened
      };
    }),
    maxContentBytes
  });
}

export function folderId(
  path: string
): string {
  return folderNodeId(AssetPath.parse(path));
}
