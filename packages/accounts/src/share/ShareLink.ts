// Import Third-party Dependencies
import * as z from "zod";

// CONSTANTS
export const SHARE_LINK_VIA = "link";
const kSubjectPrefix = "share:";

export const shareLinkSchema = z.object({
  id: z.string(),
  token: z.string(),
  assetId: z.string(),
  createdBy: z.string(),
  createdAt: z.number(),
  expiresAt: z.number().nullable()
});

export type ShareLink = z.infer<typeof shareLinkSchema>;

export function shareLinkSubject(
  linkId: string
): string {
  return kSubjectPrefix + linkId;
}

export function shareLinkId(
  subject: string
): string | null {
  return subject.startsWith(kSubjectPrefix) ?
    subject.slice(kSubjectPrefix.length) :
    null;
}
