// Import Node.js Dependencies
import path from "node:path";

// Import Third-party Dependencies
import type { WebPreferences } from "electron";

// CONSTANTS
export const BUILD_FOLDER = path.join(import.meta.dirname, "..");

export const RENDERER_FOLDER = path.join(BUILD_FOLDER, "renderer");

export function appPagePreferences(): WebPreferences {
  return isolated(path.join(BUILD_FOLDER, "preload", "app", "app.cjs"));
}

export function studioPagePreferences(
  partition: string
): WebPreferences {
  return {
    ...isolated(path.join(BUILD_FOLDER, "preload", "studio", "studio.cjs")),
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
