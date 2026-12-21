// Import Third-party Dependencies
import * as z from "zod";

// CONSTANTS
const kMaxOpenAssets = 64;
const kMaxPlaceLength = 64;
const kMaxPersonIdLength = 128;
const kMaxDismissed = 32;
const kPersonIdSchema = z.string().min(1).max(kMaxPersonIdLength);

export const OPEN_ASSETS_KEY = "openAssets";

export const openAssetsSchema = z.strictObject({
  open: z.array(z.string().min(1)).max(kMaxOpenAssets),
  focused: z.string().min(1).nullable(),
  place: z.optional(z.string().min(1).max(kMaxPlaceLength)),
  section: z.optional(z.string().min(1).max(kMaxPlaceLength)),
  activeAt: z.optional(z.number()),
  watching: z.optional(kPersonIdSchema),
  dismissed: z.optional(z.array(kPersonIdSchema).max(kMaxDismissed))
});

export type OpenAssets = z.infer<typeof openAssetsSchema>;

export interface OpenAssetsDetails {
  place?: string;
  section?: string | null;
  activeAt?: number;
  watching?: string | null;
  dismissed?: Iterable<string>;
}

export function openAssets(
  assetIds: Iterable<string>,
  focused: string | null,
  details: OpenAssetsDetails = {}
): OpenAssets {
  const { place, activeAt, watching = null } = details;
  const shownPlace = place === undefined || focused !== null ? null : place;
  const section = shownPlace === null ? null : details.section ?? null;
  const dismissed = [...details.dismissed ?? []].slice(0, kMaxDismissed);

  return {
    open: [...assetIds].slice(0, kMaxOpenAssets),
    focused,
    ...(shownPlace === null ? {} : { place: shownPlace }),
    ...(section === null ? {} : { section }),
    ...(activeAt === undefined ? {} : { activeAt }),
    ...(watching === null ? {} : { watching }),
    ...(dismissed.length === 0 ? {} : { dismissed })
  };
}
