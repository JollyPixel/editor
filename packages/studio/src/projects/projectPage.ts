// Import Third-party Dependencies
import {
  PROJECT_PAGES_PREFIX,
  type ProjectSummary
} from "@jolly-pixel/server";

export function projectPath(
  slug: string
): string {
  return `${PROJECT_PAGES_PREFIX}${encodeURIComponent(slug)}/`;
}

export function projectPage(
  projectsPage: string | URL,
  slug: string
): URL {
  return new URL(`..${projectPath(slug)}`, projectsPage);
}

export function projectOpens(
  project: ProjectSummary
): boolean {
  return project.membership?.status === "active" &&
    project.unavailable === null;
}
