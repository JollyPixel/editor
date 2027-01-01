// Import Third-party Dependencies
import { AssetType } from "@jolly-pixel/asset";

export type ScriptModule = Readonly<Record<string, unknown>>;

// CONSTANTS
export const SCRIPT_MODULE_ASSET = new AssetType<ScriptModule>("script");
