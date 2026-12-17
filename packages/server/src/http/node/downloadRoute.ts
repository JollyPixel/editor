// Import Third-party Dependencies
import type {
  FastifyInstance,
  FastifyRequest,
  FastifySchema
} from "fastify";
import { ARCHIVE_MIME_TYPE } from "@jolly-pixel/asset-server/client";

// Import Internal Dependencies
import { AttachmentDisposition } from "../AttachmentDisposition.ts";
import type { ApiRoute } from "../api.ts";
import type { Download } from "./Download.ts";

interface RequestRoute<TQuery, TParams> {
  Querystring: TQuery;
  Params: TParams;
}

interface DownloadRoute<TQuery, TParams> {
  route: ApiRoute;
  /**
   * @default ARCHIVE_MIME_TYPE
   */
  type?: string;
  schema?: FastifySchema;
  download(
    request: FastifyRequest<RequestRoute<TQuery, TParams>>
  ): Promise<Download>;
}

export function downloadRoute<TQuery = unknown, TParams = unknown>(
  app: FastifyInstance,
  options: DownloadRoute<TQuery, TParams>
): void {
  const { route, schema, type = ARCHIVE_MIME_TYPE } = options;

  app.route<RequestRoute<TQuery, TParams>>({
    method: route.method,
    url: route.path,
    schema,
    handler: async(request, reply) => {
      const { fileName, body } = await options.download(request);

      return reply
        .type(type)
        .header(
          "content-disposition",
          new AttachmentDisposition(fileName).toString()
        )
        .send(body);
    }
  });
}
