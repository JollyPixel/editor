// Import Third-party Dependencies
import type {
  FastifyInstance,
  FastifyReply,
  FastifyRequest
} from "fastify";
import { contentEtag } from "@openally/servo";
import {
  GAME_FAILURES,
  GAME_ROUTES,
  artifactParamsSchema,
  gameExportQuerySchema,
  gameQuerySchema,
  moduleParamsSchema,
  moduleQuerySchema,
  type ArtifactParams,
  type GameArtifact,
  type GameExportQuery,
  type GameQuery,
  type ModuleParams,
  type ModuleQuery
} from "@jolly-pixel/game";

// Import Internal Dependencies
import {
  admittedRole,
  signedInAccount
} from "../../http/node/authentication.ts";
import type { RequestScoped } from "../../http/node/RequestScoped.ts";
import { sendUnlessFresh } from "../../http/node/sendUnlessFresh.ts";
import { domainFailures } from "../../http/node/apiFailure.ts";
import { downloadRoute } from "../../http/node/downloadRoute.ts";
import type { GameExport } from "./GameExport.ts";
import type { ProjectGame } from "./ProjectGame.ts";

export const gameFailures = domainFailures(GAME_FAILURES);

export interface GameRoutesOptions {
  game: RequestScoped<ProjectGame>;
}

export interface GameExportRoutesOptions {
  gameExport: RequestScoped<GameExport>;
}

interface ManifestRoute {
  Querystring: GameQuery;
}

interface ArtifactRoute {
  Params: ArtifactParams;
}

interface ModuleRoute {
  Params: ModuleParams;
  Querystring: ModuleQuery;
}

export async function gameRoutes(
  app: FastifyInstance,
  options: GameRoutesOptions
): Promise<void> {
  const {
    manifest,
    artifact,
    module,
    physics
  } = GAME_ROUTES;

  app.route<ManifestRoute>({
    method: manifest.method,
    url: manifest.path,
    schema: {
      querystring: gameQuerySchema
    },
    handler: (request) => options.game(request)
      .playable(admittedRole(request))
      .manifest(request.query.start)
  });
  app.route<ArtifactRoute>({
    method: artifact.method,
    url: artifact.path,
    config: {
      rateLimit: false
    },
    schema: {
      params: artifactParamsSchema
    },
    handler: async(request, reply) => sendArtifact(
      request,
      reply,
      await options.game(request)
        .playable(admittedRole(request))
        .artifact(request.params.assetId, request.params.revision)
    )
  });
  app.route<ModuleRoute>({
    method: module.method,
    url: module.path,
    config: {
      rateLimit: false
    },
    schema: {
      params: moduleParamsSchema,
      querystring: moduleQuerySchema
    },
    handler: async(request, reply) => sendArtifact(
      request,
      reply,
      await options.game(request)
        .playable(admittedRole(request))
        .module(request.params["*"], request.query.revision)
    )
  });
  app.route({
    method: physics.method,
    url: physics.path,
    config: {
      rateLimit: false
    },
    handler: async(request, reply) => sendArtifact(
      request,
      reply,
      await options.game(request)
        .playable(admittedRole(request))
        .physicsModule()
    )
  });
}

export async function gameExportRoutes(
  app: FastifyInstance,
  options: GameExportRoutesOptions
): Promise<void> {
  downloadRoute<GameExportQuery>(app, {
    route: GAME_ROUTES.export,
    schema: {
      querystring: gameExportQuerySchema
    },
    download: async(request) => {
      const gameExport = options.gameExport(request);

      return {
        fileName: gameExport.fileName,
        body: await gameExport.export(
          signedInAccount(request),
          request.query.assets
        )
      };
    }
  });
}

function sendArtifact(
  request: FastifyRequest,
  reply: FastifyReply,
  built: GameArtifact
): FastifyReply {
  reply
    .type(built.type)
    .header("cache-control", built.cacheControl)
    .header("x-content-type-options", "nosniff");

  return sendUnlessFresh(
    request,
    reply,
    contentEtag(built.bytes),
    Buffer.from(
      built.bytes.buffer,
      built.bytes.byteOffset,
      built.bytes.byteLength
    )
  );
}
