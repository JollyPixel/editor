// Import Node.js Dependencies
import path from "node:path";

// Import Third-party Dependencies
import type { WebPreferences } from "electron";

// CONSTANTS
const kBuild = path.join(import.meta.dirname, "..");

export const RENDERER_FOLDER = path.join(kBuild, "renderer");

export function appPagePreferences(): WebPreferences {
  return isolated(path.join(kBuild, "preload", "app", "app.cjs"));
}

export function studioPagePreferences(
  partition: string
): WebPreferences {
  return {
    ...isolated(path.join(kBuild, "preload", "studio", "studio.cjs")),
    partition
  };
}

function isolated(
  preload: string
): WebPreferences {
  return {
    contextIsolation: true,
    sandbox: true,
    nodeIntegration: false,
    preload
  };
}
