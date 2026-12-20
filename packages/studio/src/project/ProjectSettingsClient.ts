// Import Third-party Dependencies
import {
  PROJECT_ROUTES,
  projectReplySchema,
  projectSectionsReplySchema,
  projectSettingsReplySchema,
  type PackageAddition,
  type ProjectSectionsReply,
  type ProjectSettingsReply,
  type SettingsUpdate,
  ProjectRights
} from "@jolly-pixel/server";

// Import Internal Dependencies
import {
  ApiEndpoint,
  type ApiEndpointOptions
} from "../api/ApiEndpoint.ts";

export class ProjectSettingsClient {
  #endpoint: ApiEndpoint;

  constructor(
    options: ApiEndpointOptions
  ) {
    this.#endpoint = new ApiEndpoint(options);
  }

  async rights(): Promise<ProjectRights> {
    return new ProjectRights(
      await this.#endpoint.json(PROJECT_ROUTES.rights, projectReplySchema)
    );
  }

  read(): Promise<ProjectSettingsReply> {
    return this.#endpoint.json(
      PROJECT_ROUTES.settings,
      projectSettingsReplySchema
    );
  }

  sections(): Promise<ProjectSectionsReply> {
    return this.#endpoint.json(
      PROJECT_ROUTES.sections,
      projectSectionsReplySchema
    );
  }

  replace(
    update: SettingsUpdate
  ): Promise<ProjectSettingsReply> {
    return this.#endpoint.json(
      PROJECT_ROUTES.replaceSettings,
      projectSettingsReplySchema,
      {
        body: update
      }
    );
  }

  async addPackage(
    addition: PackageAddition
  ): Promise<void> {
    await this.#endpoint.send(PROJECT_ROUTES.addPackage, {
      body: addition
    });
  }
}
