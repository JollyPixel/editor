// Import Third-party Dependencies
import type { InferMessage } from "@jolly-pixel/network";
import * as z from "zod";

// Import Internal Dependencies
import type {
  studioRequestCommandProtocol,
  studioRequestMessageProtocol
} from "./studioRequest.schema.ts";

// CONSTANTS
export const STUDIO_REQUEST_ROOM = "studio-requests";
export const STUDIO_REQUEST_TARGETS = "studio-requests:targets";
export const STUDIO_REQUEST_ASK = "studio-requests:ask";
export const STUDIO_REQUEST_ASKED = "studio-requests:asked";
export const STUDIO_REQUEST_REPLY = "studio-requests:reply";
export const STUDIO_REQUEST_REPLIED = "studio-requests:replied";
export const STUDIO_REQUEST_ID_MAX_LENGTH = 100;
export const STUDIO_REQUEST_TARGETS_MAX_LENGTH = 200;
export const STUDIO_REQUEST_ERROR_MAX_LENGTH = 1_000;
export const STUDIO_CAPTURE_MAX_FRAMES = 600;
const kCaptureFrameBudgetMs = 250;
const kCaptureSlackMs = 10_000;
const kReplySlackMs = 5_000;

export const studioRequestIdSchema = z.string()
  .min(1)
  .max(STUDIO_REQUEST_ID_MAX_LENGTH);

export const studioTargetSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("asset"),
    assetId: z.string().min(1)
  }),
  z.strictObject({
    kind: z.literal("play")
  })
]);

export const studioRequestBodySchema = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("capture"),
    target: studioTargetSchema,
    frames: z.int().min(1).max(STUDIO_CAPTURE_MAX_FRAMES)
  })
]);

export type StudioTarget = z.infer<typeof studioTargetSchema>;
export type StudioRequestBody = z.infer<typeof studioRequestBodySchema>;
export type StudioRequestCommand = InferMessage<typeof studioRequestCommandProtocol>;
export type StudioRequestMessage = InferMessage<typeof studioRequestMessageProtocol>;

export interface StudioTargets {
  assetIds: readonly string[];
  play: boolean;
}

export function studioCaptureTimeoutMs(
  frames: number
): number {
  return (frames * kCaptureFrameBudgetMs) + kCaptureSlackMs;
}

export function studioRequestTimeoutMs(
  body: StudioRequestBody
): number {
  return studioCaptureTimeoutMs(body.frames) + kReplySlackMs;
}
