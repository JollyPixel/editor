// Import Third-party Dependencies
import type { FastifyInstance } from "fastify";
import type { Accounts } from "@jolly-pixel/accounts/node";
import { DEFAULT_ARCHIVE_MAX_BYTES } from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import {
  confirmChange,
  sessionAccount
} from "../../http/node/authentication.ts";
import {
  BINARY_BODY_SCHEMA,
  binaryUpload
} from "../../http/node/binaryUpload.ts";
import { downloadRoute } from "../../http/node/downloadRoute.ts";
import {
  PROJECTS_ROUTES,
  archiveRefSchema,
  projectRefSchema,
  type ArchiveRef,
  type ProjectRef,
  type ProjectsReply
} from "../api.ts";
import type { ProjectIndex } from "./ProjectIndex.ts";
import { requireServerOwner } from "./requireServerOwner.ts";

// CONSTANTS
const kNoContent = 204;

export interface ProjectsRoutesOptions {
  accounts: Accounts;
  index: ProjectIndex;
}

interface CreateProjectRoute {
  Body: ProjectRef;
}

interface RenameProjectRoute {
  Params: ProjectRef;
  Body: ProjectRef;
}

interface ProjectRoute {
  Params: ProjectRef;
}

interface RestoreArchivedRoute {
  Params: ArchiveRef;
  Body: ProjectRef;
}

interface ArchivedRoute {
  Params: ArchiveRef;
}

interface ImportProjectRoute {
  Params: ProjectRef;
  Body: Uint8Array;
}

export async function projectsRoutes(
  app: FastifyInstance,
  options: ProjectsRoutesOptions
): Promise<void> {
  const { accounts, index } = options;
  const {
    list,
    create,
    rename,
    remove,
    import: importRoute,
    archive,
    restoreArchived,
    downloadArchived,
    removeArchived
  } = PROJECTS_ROUTES;

  app.route({
    method: list.method,
    url: list.path,
    handler: async(request): Promise<ProjectsReply> => {
      const account = accounts.signedIn(request.headers);

      return {
        account,
        claimed: accounts.claimed,
        projects: await index.list(account),
        archives: await index.archives(account),
        removal: index.removal
      };
    }
  });
  app.route<CreateProjectRoute>({
    method: create.method,
    url: create.path,
    schema: {
      body: projectRefSchema
    },
    handler: async(request, reply) => {
      await index.create(
        sessionAccount(accounts, request),
        request.body.slug
      );

      return reply.code(201).send();
    }
  });
  app.route<RenameProjectRoute>({
    method: rename.method,
    url: rename.path,
    schema: {
      params: projectRefSchema,
      body: projectRefSchema
    },
    handler: async(request, reply) => {
      await index.rename(
        sessionAccount(accounts, request),
        request.params.slug,
        request.body.slug
      );

      return reply.code(kNoContent).send();
    }
  });
  app.route<ProjectRoute>({
    method: remove.method,
    url: remove.path,
    schema: {
      params: projectRefSchema
    },
    handler: async(request, reply) => {
      const account = sessionAccount(accounts, request);
      await index.remove(
        account,
        request.params.slug,
        confirmChange(accounts, account, request)
      );

      return reply.code(kNoContent).send();
    }
  });
  app.route<ProjectRoute>({
    method: archive.method,
    url: archive.path,
    schema: {
      params: projectRefSchema
    },
    handler: async(request, reply) => {
      await index.archive(
        sessionAccount(accounts, request),
        request.params.slug
      );

      return reply.code(kNoContent).send();
    }
  });
  app.route<RestoreArchivedRoute>({
    method: restoreArchived.method,
    url: restoreArchived.path,
    schema: {
      params: archiveRefSchema,
      body: projectRefSchema
    },
    handler: async(request, reply) => {
      await index.restoreArchived(
        sessionAccount(accounts, request),
        request.params.id,
        request.body.slug
      );

      return reply.code(kNoContent).send();
    }
  });
  downloadRoute<unknown, ArchiveRef>(app, {
    route: downloadArchived,
    schema: {
      params: archiveRefSchema
    },
    download: (request) => index.downloadArchived(
      sessionAccount(accounts, request),
      request.params.id
    )
  });
  app.route<ArchivedRoute>({
    method: removeArchived.method,
    url: removeArchived.path,
    schema: {
      params: archiveRefSchema
    },
    handler: async(request, reply) => {
      const account = sessionAccount(accounts, request);
      await index.removeArchived(
        account,
        request.params.id,
        confirmChange(accounts, account, request)
      );

      return reply.code(kNoContent).send();
    }
  });
  await binaryUpload(app, (upload) => {
    upload.route<ImportProjectRoute>({
      method: importRoute.method,
      url: importRoute.path,
      bodyLimit: DEFAULT_ARCHIVE_MAX_BYTES,
      schema: {
        params: projectRefSchema,
        body: BINARY_BODY_SCHEMA
      },
      preParsing: async(request, _reply, payload) => {
        requireServerOwner(sessionAccount(accounts, request), "imports");

        return payload;
      },
      handler: async(request, reply) => {
        await index.import(
          sessionAccount(accounts, request),
          request.params.slug,
          request.body
        );

        return reply.code(201).send();
      }
    });
  });
}
