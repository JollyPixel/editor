// Import Third-party Dependencies
import {
  PROJECT_PAGES_PREFIX,
  type ProjectSummary
} from "@jolly-pixel/server";

export function projectPage(
  projectsPage: string | URL,
  slug: string
): URL {
  return new URL(
    `..${PROJECT_PAGES_PREFIX}${encodeURIComponent(slug)}/`,
    projectsPage
  );
}

export function projectOpens(
  project: ProjectSummary
): boolean {
  return !project.pending && project.unavailable === null;
}
