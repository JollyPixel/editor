// Import Node.js Dependencies
import path from "node:path";
import process from "node:process";

// Import Third-party Dependencies
import type { App } from "electron";

// Import Internal Dependencies
import { BUILD_FOLDER } from "./isolation.ts";

// CONSTANTS
const kAssets = path.join(BUILD_FOLDER, "..", "assets");

export function showAppIcon(
  app: App
): void {
  if (process.platform === "darwin") {
    if (!app.isPackaged) {
      app.dock?.setIcon(path.join(kAssets, "icon.png"));
    }

    return;
  }

  const icon = path.join(
    kAssets,
    process.platform === "win32" ? "icon.ico" : "icon.png"
  );
  app.on("browser-window-created", (_event, window) => {
    window.setIcon(icon);
  });
}
