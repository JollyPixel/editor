// Import Third-party Dependencies
import type { FastifyInstance } from "fastify";
import type { Accounts } from "@jolly-pixel/accounts/node";
import { UnknownAssetError } from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import {
  admittedRole,
  confirmChange,
  signedInAccount
} from "../../http/node/authentication.ts";
import type { RequestScoped } from "../../http/node/RequestScoped.ts";
import { domainFailures } from "../../http/node/apiFailure.ts";
import { downloadRoute } from "../../http/node/downloadRoute.ts";
import {
  PROJECT_ROUTES,
  packageAdditionSchema,
  settingsUpdateSchema,
  type PackageAddition,
  type ProjectReply,
  type SettingsUpdate
} from "../api.ts";
import { ProjectRightRefusedError } from "../errors/ProjectRightRefusedError.ts";
import { InvalidSettingsError } from "./errors/InvalidSettingsError.ts";
import { RoleInUseError } from "./errors/RoleInUseError.ts";
import { StaleSettingsError } from "./errors/StaleSettingsError.ts";
import type { ProjectArchive } from "./ProjectArchive.ts";
import type { ProjectSettings } from "./ProjectSettings.ts";

// CONSTANTS
const kMaxSettingsBytes = 256 * 1_024;
const kNoContent = 204;

export const projectFailures = domainFailures([
  [ProjectRightRefusedError, 403, "refused"],
  [UnknownAssetError, 404, "not-found"],
  [InvalidSettingsError, 400, "invalid-settings"],
  [RoleInUseError, 409, "role-in-use"],
  [StaleSettingsError, 409, "stale-settings"]
]);

export interface ProjectRoutesOptions {
  accounts: Accounts;
  archive: RequestScoped<ProjectArchive>;
  settings: RequestScoped<ProjectSettings>;
}

export interface ProjectGuestRoutesOptions {
  settings: RequestScoped<ProjectSettings>;
}

interface AddPackageRoute {
  Body: PackageAddition;
}

interface ReplaceSettingsRoute {
  Body: SettingsUpdate;
}

export async function projectGuestRoutes(
  app: FastifyInstance,
  options: ProjectGuestRoutesOptions
): Promise<void> {
  const { rights, sections } = PROJECT_ROUTES;

  app.route({
    method: rights.method,
    url: rights.path,
    handler: (request): ProjectReply => options.settings(request)
      .rights(admittedRole(request))
      .toJSON()
  });
  app.route({
    method: sections.method,
    url: sections.path,
    handler: (request) => options.settings(request).sections()
  });
}

export async function projectRoutes(
  app: FastifyInstance,
  options: ProjectRoutesOptions
): Promise<void> {
  const {
    archive: archiveRoute,
    settings: settingsRoute,
    replaceSettings,
    addPackage
  } = PROJECT_ROUTES;

  downloadRoute(app, {
    route: archiveRoute,
    download: (request) => options.archive(request).export(
      signedInAccount(request)
    )
  });
  app.route({
    method: settingsRoute.method,
    url: settingsRoute.path,
    handler: (request) => options.settings(request).read(
      signedInAccount(request)
    )
  });
  app.route<ReplaceSettingsRoute>({
    method: replaceSettings.method,
    url: replaceSettings.path,
    bodyLimit: kMaxSettingsBytes,
    schema: {
      body: settingsUpdateSchema
    },
    handler: (request) => {
      const account = signedInAccount(request);

      return options.settings(request).replace(
        account,
        request.body,
        confirmChange(options.accounts, account, request)
      );
    }
  });
  app.route<AddPackageRoute>({
    method: addPackage.method,
    url: addPackage.path,
    schema: {
      body: packageAdditionSchema
    },
    handler: async(request, reply) => {
      await options.settings(request).addPackage(
        signedInAccount(request),
        request.body
      );

      return reply.code(kNoContent).send();
    }
  });
}
