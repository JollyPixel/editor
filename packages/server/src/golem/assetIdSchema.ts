// Import Third-party Dependencies
import * as z from "zod";

// CONSTANTS
export const GOLEM_ASSET_ID_MAX_LENGTH = 256;

export const golemAssetIdSchema = z.string()
  .min(1)
  .max(GOLEM_ASSET_ID_MAX_LENGTH);
