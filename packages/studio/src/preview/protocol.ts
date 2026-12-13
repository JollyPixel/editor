// Import Third-party Dependencies
import * as z from "zod/mini";
import type { AssetPreview } from "@jolly-pixel/asset-server/client";
import type { StudioFramedView } from "@jolly-pixel/server";

// CONSTANTS
export const PREVIEW_TARGET = "asset-preview";
export const PREVIEW_REQUESTS = "jolly-preview-requests";
export const PREVIEW_IMAGE_TYPE = "image/png";
export const PREVIEW_VIEWS = [
  "iso",
  "front",
  "back",
  "left",
  "right",
  "top"
] as const satisfies readonly StudioFramedView[];

const kRequestsSchema = z.object({
  type: z.literal(PREVIEW_REQUESTS),
  port: z.instanceof(MessagePort)
});
const kRequestSchema = z.object({
  id: z.number(),
  assetId: z.string(),
  size: z.number(),
  views: z.array(z.enum(PREVIEW_VIEWS)).check(z.minLength(1))
});
const kReplySchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("rendered"),
    id: z.number(),
    images: z.array(
      z.custom<Uint8Array<ArrayBuffer>>((data) => data instanceof Uint8Array)
    )
  }),
  z.object({
    type: z.literal("failed"),
    id: z.number(),
    reason: z.string()
  })
]);

export type PreviewView = typeof PREVIEW_VIEWS[number];
export type PreviewRequests = z.output<typeof kRequestsSchema>;
export type PreviewRequest = z.output<typeof kRequestSchema>;
export type PreviewReply = z.output<typeof kReplySchema>;

export interface PreviewImage {
  readonly view: PreviewView;
  readonly image: Uint8Array<ArrayBuffer>;
}

export interface PreviewSource {
  preview(
    assetId: string
  ): Promise<AssetPreview | null>;
}

export function parsePreviewRequests(
  data: unknown
): PreviewRequests | undefined {
  const parsed = kRequestsSchema.safeParse(data);

  return parsed.success ? parsed.data : undefined;
}

export function parsePreviewRequest(
  data: unknown
): PreviewRequest | undefined {
  const parsed = kRequestSchema.safeParse(data);

  return parsed.success ? parsed.data : undefined;
}

export function parsePreviewReply(
  data: unknown
): PreviewReply | undefined {
  const parsed = kReplySchema.safeParse(data);

  return parsed.success ? parsed.data : undefined;
}
