// Import Node.js Dependencies
import path from "node:path";

// Import Third-party Dependencies
import {
  BrowserWindow,
  shell,
  type WebContents,
  type WebPreferences
} from "electron";

// Import Internal Dependencies
import { navigation } from "./navigation.ts";
import type { StudioWindow } from "./StudioWindows.ts";

// CONSTANTS
const kBuild = path.join(import.meta.dirname, "..");
const kAppPreload = path.join(kBuild, "preload", "app", "app.cjs");
const kStudioPreload = path.join(kBuild, "preload", "studio", "studio.cjs");
const kRenderer = path.join(kBuild, "renderer");
const kAbortedLoad = "ERR_ABORTED";
const kIsolated: WebPreferences = {
  contextIsolation: true,
  sandbox: true,
  nodeIntegration: false
};

export interface AppWindowOptions {
  page: "connections" | "server";
  title: string;
  width: number;
  height: number;
}

export function openAppWindow(
  options: AppWindowOptions
): BrowserWindow {
  const window = new BrowserWindow({
    width: options.width,
    height: options.height,
    title: options.title,
    webPreferences: {
      ...kIsolated,
      preload: kAppPreload
    }
  });
  window.webContents.on("will-navigate", (event) => event.preventDefault());
  window.webContents.setWindowOpenHandler(() => {
    return {
      action: "deny"
    };
  });
  void window.loadFile(path.join(kRenderer, options.page, "index.html"));

  return window;
}

export function openStudioWindow(
  url: URL,
  partition: string
): StudioWindow {
  const webPreferences: WebPreferences = {
    ...kIsolated,
    partition,
    preload: kStudioPreload
  };
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    title: "JollyPixel",
    webPreferences
  });
  const contents = window.webContents;
  guardNavigation(contents, url.origin, webPreferences);

  return {
    get url() {
      const current = window.isDestroyed() ? "" : contents.getURL();

      return URL.canParse(current) ? new URL(current) : url;
    },
    loaded: load(window, url),
    focus() {
      if (window.isMinimized()) {
        window.restore();
      }
      window.focus();
    },
    onClosed(listener) {
      window.on("closed", listener);
    }
  };
}

function guardNavigation(
  contents: WebContents,
  origin: string,
  webPreferences: WebPreferences
): void {
  function stays(
    target: string
  ): boolean {
    const verdict = navigation(origin, target);
    if (verdict === "external") {
      void shell.openExternal(target);
    }

    return verdict === "inside";
  }
  function guard(
    event: Electron.Event<{ url: string; }>
  ): void {
    if (!stays(event.url)) {
      event.preventDefault();
    }
  }

  contents.on("will-navigate", guard);
  contents.on("will-redirect", guard);
  contents.setWindowOpenHandler(({ url: target }) => {
    if (!stays(target)) {
      return {
        action: "deny"
      };
    }

    return {
      action: "allow",
      overrideBrowserWindowOptions: {
        webPreferences
      }
    };
  });
  contents.on("did-create-window", (child) => {
    guardNavigation(child.webContents, origin, webPreferences);
  });
}

async function load(
  window: BrowserWindow,
  url: URL
): Promise<void> {
  try {
    await window.loadURL(url.href);
  }
  catch (error) {
    const code = error instanceof Error && "code" in error ?
      String(error.code) :
      String(error);
    if (code === kAbortedLoad) {
      return;
    }

    window.destroy();

    throw new Error(`Cannot open ${url.href} (${code}).`, { cause: error });
  }
}
