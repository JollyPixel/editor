// Import Third-party Dependencies
import type {
  FastifyReply,
  FastifyRequest
} from "fastify";
import { isFresh } from "@openally/servo";

// CONSTANTS
const kNotModified = 304;

export function sendUnlessFresh(
  request: FastifyRequest,
  reply: FastifyReply,
  etag: string,
  body: Uint8Array
): FastifyReply {
  reply.header("etag", etag);
  if (isFresh(request.raw, { etag })) {
    return reply.code(kNotModified).send();
  }

  return reply.send(body);
}
