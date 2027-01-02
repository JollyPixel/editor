// Import Third-party Dependencies
import type * as EventStore from "@jolly-pixel/event-store";
import {
  Err,
  type Result
} from "@openally/result";

// Import Internal Dependencies
import type { ArchiveBackend } from "./archive/ArchiveBackend.ts";
import { StoredAssets } from "./StoredAssets.ts";
import type { ConvertedCompanion } from "../model/kinds/AssetKindHandler.ts";

export interface DuplicateAssetOptions {
  assetId: string;
  /**
   * Path of the copy. A taken path gets a numbered suffix, shared with the
   * copied companions.
   */
  path: string;
  /**
   * Ids of the dependencies to copy beside the asset, under the copy's name:
   * each needs an extension of its own. The copy references every other
   * dependency as the original does.
   * @default []
   */
  companions?: Iterable<string>;
  actor: EventStore.Actor;
}

export async function duplicateAsset(
  backend: ArchiveBackend,
  options: DuplicateAssetOptions
): Promise<Result<EventStore.Event, Error>> {
  const { assetId, path, actor } = options;
  const stored = new StoredAssets(backend);
  await backend.flush(assetId);
  const original = await stored.read(assetId);
  if (!original.ok) {
    return original;
  }

  const { record, content } = original.val;
  const dependencies = new Set(
    backend.catalog.dependencies
      .listDependencies(assetId)
      .map((reference) => reference.id)
  );
  const named = new Map([[record.path.extension, record.path]]);
  const companions: ConvertedCompanion[] = [];
  for (const companionId of new Set(options.companions)) {
    if (!dependencies.has(companionId)) {
      const error = new TypeError(
        `Asset "${assetId}" does not reference "${companionId}".`
      );

      return Err(error);
    }

    await backend.flush(companionId);
    const companion = await stored.read(companionId);
    if (!companion.ok) {
      return companion;
    }

    const { kind, path: companionPath } = companion.val.record;
    const { extension } = companionPath;
    const namesake = named.get(extension);
    if (namesake !== undefined) {
      const error = new TypeError(
        `Cannot copy both "${namesake}" and "${companionPath}": ` +
        `the copies would share one name ending in "${extension}".`
      );

      return Err(error);
    }
    named.set(extension, companionPath);
    companions.push({
      id: companionId,
      kind: kind.value,
      extension,
      content: companion.val.content,
      parts: await stored.readParts(companion.val)
    });
  }

  return backend.writer.create({
    path,
    kind: record.kind.value,
    converted: {
      content,
      parts: await stored.readParts(original.val),
      companions
    },
    onPathConflict: "suffix",
    actor
  });
}
