// Import Third-party Dependencies
import type { AssetReferenceData } from "@jolly-pixel/asset";
import { sha256Hex } from "@jolly-pixel/utils";

// Import Internal Dependencies
import type {
  AssetPartEntry,
  AssetPartsWrite,
  AssetWriteData
} from "./AssetEvents.ts";

export interface OwnedWriteData {
  readonly path: string;
  readonly kind: string;
  readonly data: Uint8Array;
  readonly dependencies?: readonly AssetReferenceData[];
  readonly parts?: AssetPartsWrite;
  readonly hash?: string;
}

export async function writeOwnedData(
  owned: OwnedWriteData
): Promise<AssetWriteData> {
  const {
    path,
    kind,
    data,
    dependencies = [],
    parts,
    hash
  } = owned;
  const references = dependencies.map((reference) => {
    return {
      id: reference.id,
      kind: reference.kind
    };
  });

  return {
    path,
    kind,
    hash: hash ?? await sha256Hex(data),
    size: data.byteLength,
    content: {
      type: "inline",
      data
    },
    ...(parts === undefined ? {} : { parts: await partEntries(parts) }),
    dependencies: references
  };
}

async function partEntries(
  parts: AssetPartsWrite
): Promise<Record<string, AssetPartEntry>> {
  const entries: Array<[string, AssetPartEntry]> = [];
  for (const [partId, ref] of parts.kept ?? []) {
    entries.push([partId, {
      hash: ref.hash,
      size: ref.size,
      at: ref.at
    }]);
  }
  for (const [partId, data] of parts.written) {
    entries.push([partId, {
      hash: await sha256Hex(data),
      size: data.byteLength,
      content: {
        type: "inline",
        data
      }
    }]);
  }

  return Object.fromEntries(entries);
}
