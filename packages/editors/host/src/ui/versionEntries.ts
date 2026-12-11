// Import Third-party Dependencies
import type { AssetTag } from "@jolly-pixel/asset-server/client";

// Import Internal Dependencies
import type { EditorTags } from "../session/EditorTags.ts";

// CONSTANTS
const kDateFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "short",
  timeStyle: "short"
});
const kCurrent: VersionEntry = Object.freeze({
  name: null,
  label: "Current",
  detail: "Live version",
  restorePoint: false
});

export interface VersionEntry {
  readonly name: string | null;
  readonly label: string;
  readonly detail: string;
  readonly restorePoint: boolean;
}

export type VersionSource = Pick<EditorTags, typeof Symbol.iterator | "restorePoints">;

export function versionEntries(
  tags: VersionSource
): VersionEntry[] {
  const entries = [kCurrent];
  for (const tag of tags) {
    entries.push(tagEntry(tag, tag.name, false));
  }
  for (const tag of tags.restorePoints()) {
    entries.push(tagEntry(tag, "Before restore", true));
  }

  return entries;
}

function tagEntry(
  tag: AssetTag,
  label: string,
  restorePoint: boolean
): VersionEntry {
  return Object.freeze({
    name: tag.name,
    label,
    detail: [kDateFormat.format(new Date(tag.createdAt)), tag.message]
      .filter(Boolean)
      .join(" · "),
    restorePoint
  });
}
