// Import Third-party Dependencies
import type { ProjectSummary } from "@jolly-pixel/server";

export function projectOpens(
  project: ProjectSummary
): boolean {
  return project.membership?.status === "active" &&
    project.unavailable === null;
}
