// Import Third-party Dependencies
import type { ArchivedProjectSummary } from "@jolly-pixel/server";

// CONSTANTS
const kDate = new Intl.DateTimeFormat("en", {
  dateStyle: "medium"
});

export function archivedDetail(
  archive: ArchivedProjectSummary
): string {
  const { archivedAt, expiresAt } = archive;

  return expiresAt === null ?
    `Archived ${kDate.format(new Date(archivedAt))}` :
    `Deleted, kept until ${kDate.format(new Date(expiresAt))}`;
}
