// Import Third-party Dependencies
import {
  PROJECT_PAGES_PREFIX,
  type ProjectSummary
} from "@jolly-pixel/server";

// Import Internal Dependencies
import { ProjectsClient } from "./ProjectsClient.ts";

// CONSTANTS
const kProjectPage = new RegExp(`${PROJECT_PAGES_PREFIX}([^/]+)/$`);

export class HostedProject {
  static at(
    base: string | URL,
    fetch?: typeof globalThis.fetch
  ): HostedProject | null {
    const page = new URL(".", base);
    const match = kProjectPage.exec(page.pathname);

    return match === null ?
      null :
      new HostedProject(
        match[1],
        ProjectsClient.at(new URL("../../", page), { fetch })
      );
  }

  readonly slug: string;
  readonly server: ProjectsClient;

  constructor(
    slug: string,
    server: ProjectsClient
  ) {
    this.slug = slug;
    this.server = server;
  }

  async others(): Promise<ProjectSummary[]> {
    const { projects } = await this.server.list();

    return projects.filter(
      (project) => project.slug !== this.slug && project.membership !== null
    );
  }
}
