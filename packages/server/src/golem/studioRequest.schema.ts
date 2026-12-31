// Import Third-party Dependencies
import {
  MessageProtocol,
  type MessageProtocols
} from "@jolly-pixel/network";
import * as z from "zod";

// Import Internal Dependencies
import { golemAssetIdSchema } from "./assetIdSchema.ts";
import {
  STUDIO_REQUEST_ASK,
  STUDIO_REQUEST_ASKED,
  STUDIO_REQUEST_ERROR_MAX_LENGTH,
  STUDIO_REQUEST_REPLIED,
  STUDIO_REQUEST_REPLY,
  STUDIO_REQUEST_TARGETS,
  STUDIO_REQUEST_TARGETS_MAX_LENGTH,
  studioRequestBodySchema,
  studioRequestIdSchema
} from "./studioRequest.ts";

// CONSTANTS
const kErrorSchema = z.string().max(STUDIO_REQUEST_ERROR_MAX_LENGTH).nullable();

export const studioRequestCommandProtocol = new MessageProtocol(
  z.union([
    z.object({
      type: z.literal(STUDIO_REQUEST_TARGETS),
      assetIds: z.array(golemAssetIdSchema).max(STUDIO_REQUEST_TARGETS_MAX_LENGTH),
      play: z.boolean()
    }),
    z.object({
      type: z.literal(STUDIO_REQUEST_ASK),
      requestId: studioRequestIdSchema,
      body: studioRequestBodySchema
    }),
    z.object({
      type: z.literal(STUDIO_REQUEST_REPLY),
      requestId: studioRequestIdSchema,
      error: kErrorSchema,
      result: z.unknown()
    })
  ]),
  {
    discriminator: "type"
  }
);

export const studioRequestMessageProtocol = new MessageProtocol(
  z.union([
    z.object({
      type: z.literal(STUDIO_REQUEST_ASKED),
      requestId: studioRequestIdSchema,
      body: studioRequestBodySchema
    }),
    z.object({
      type: z.literal(STUDIO_REQUEST_REPLIED),
      requestId: studioRequestIdSchema,
      error: kErrorSchema,
      result: z.unknown()
    })
  ]),
  {
    discriminator: "type"
  }
);

export const studioRequestProtocols: MessageProtocols = {
  inbound: studioRequestCommandProtocol,
  outbound: studioRequestMessageProtocol
};
