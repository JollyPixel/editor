// Import Third-party Dependencies
import {
  AssetPath,
  type AssetRecordData
} from "@jolly-pixel/asset";
import type { SearchQuery } from "@jolly-pixel/ui";

export interface AssetChoice {
  readonly id: string;
  readonly directory: string;
  readonly name: string;
  readonly label: string;
}

export function assetChoices(
  records: Iterable<AssetRecordData>
): AssetChoice[] {
  return Array.from(records, (record) => {
    const { directory, name } = new AssetPath(record.path);

    return Object.freeze({
      id: record.id,
      directory,
      name,
      label: `${directory}${name}`
    });
  });
}

export function matchingChoices(
  choices: Iterable<AssetChoice>,
  query: SearchQuery
): AssetChoice[] {
  return Array.from(choices).filter((choice) => query.matches(choice.label));
}
