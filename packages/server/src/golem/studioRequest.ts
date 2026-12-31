// Import Third-party Dependencies
import type { InferMessage } from "@jolly-pixel/network";
import * as z from "zod";

// Import Internal Dependencies
import { golemAssetIdSchema } from "./assetIdSchema.ts";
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
export const STUDIO_FRAMED_VIEWS = [
  "iso",
  "front",
  "back",
  "left",
  "right",
  "top"
] as const;
export const STUDIO_SNAPSHOT_VIEWS = [
  "editor",
  ...STUDIO_FRAMED_VIEWS
] as const;
export const STUDIO_SNAPSHOT_MIN_SIZE = 128;
export const STUDIO_SNAPSHOT_MAX_SIZE = 1536;
export const STUDIO_SNAPSHOT_TIMEOUT_MS = 30_000;
export const STUDIO_SNAPSHOT_TYPE = "image/png";
const kCaptureFrameBudgetMs = 250;
const kCaptureSlackMs = 10_000;
const kReplySlackMs = 5_000;

export const studioRequestIdSchema = z.string()
  .min(1)
  .max(STUDIO_REQUEST_ID_MAX_LENGTH);

const kAssetTargetSchema = z.strictObject({
  kind: z.literal("asset"),
  assetId: golemAssetIdSchema
});
const kSnapshotViewSchema = z.enum(STUDIO_SNAPSHOT_VIEWS);

export const studioTargetSchema = z.discriminatedUnion("kind", [
  kAssetTargetSchema,
  z.strictObject({
    kind: z.literal("play")
  })
]);

export const studioRequestBodySchema = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("capture"),
    target: studioTargetSchema,
    frames: z.int().min(1).max(STUDIO_CAPTURE_MAX_FRAMES)
  }),
  z.strictObject({
    action: z.literal("snapshot"),
    target: kAssetTargetSchema,
    views: z.array(kSnapshotViewSchema)
      .min(1)
      .max(STUDIO_SNAPSHOT_VIEWS.length)
      .optional(),
    size: z.int().min(STUDIO_SNAPSHOT_MIN_SIZE).max(STUDIO_SNAPSHOT_MAX_SIZE)
  })
]);

export const studioSnapshotSchema = z.strictObject({
  type: z.literal(STUDIO_SNAPSHOT_TYPE),
  data: z.base64(),
  width: z.int().positive(),
  height: z.int().positive(),
  views: z.array(kSnapshotViewSchema).min(1)
});

export type StudioTarget = z.infer<typeof studioTargetSchema>;
export type StudioSnapshotView = z.infer<typeof kSnapshotViewSchema>;
export type StudioFramedView = typeof STUDIO_FRAMED_VIEWS[number];
export type StudioSnapshot = z.infer<typeof studioSnapshotSchema>;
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
  switch (body.action) {
    case "capture":
      return studioCaptureTimeoutMs(body.frames) + kReplySlackMs;
    case "snapshot":
      return STUDIO_SNAPSHOT_TIMEOUT_MS + kReplySlackMs;
    default:
      return body satisfies never;
  }
}
