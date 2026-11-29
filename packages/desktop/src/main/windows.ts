// Import Node.js Dependencies
import path from "node:path";

// Import Third-party Dependencies
import { EDITOR_WINDOW_NAME_PREFIX } from "@jolly-pixel/editor.host/window-name";
import {
  BrowserWindow,
  dialog,
  screen,
  shell,
  type WebContents,
  type WebPreferences
} from "electron";

// Import Internal Dependencies
import type { EditorWindowBounds } from "./EditorWindowBounds.ts";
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
  partition: string,
  editorBounds: EditorWindowBounds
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
  serveStudio(contents, {
    origin: url.origin,
    webPreferences,
    editorBounds
  });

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

interface StudioContents {
  origin: string;
  webPreferences: WebPreferences;
  editorBounds: EditorWindowBounds;
}

function serveStudio(
  contents: WebContents,
  studio: StudioContents
): void {
  const { origin, webPreferences, editorBounds } = studio;
  guardNavigation(contents, origin);
  confirmUnload(contents);
  contents.setWindowOpenHandler(({ url: target, frameName }) => {
    if (!stays(origin, target)) {
      return {
        action: "deny"
      };
    }

    const placement = isEditorWindow(frameName) ?
      editorBounds.placement(
        screen.getAllDisplays().map((display) => display.workArea)
      ) :
      {};

    return {
      action: "allow",
      overrideBrowserWindowOptions: {
        ...placement,
        webPreferences
      }
    };
  });
  contents.on("did-create-window", (child, { frameName }) => {
    serveStudio(child.webContents, studio);
    if (isEditorWindow(frameName)) {
      followOpener(child, contents, editorBounds);
    }
  });
}

function guardNavigation(
  contents: WebContents,
  origin: string
): void {
  function guard(
    event: Electron.Event<{ url: string; }>
  ): void {
    if (!stays(origin, event.url)) {
      event.preventDefault();
    }
  }

  contents.on("will-navigate", guard);
  contents.on("will-redirect", guard);
}

function stays(
  origin: string,
  target: string
): boolean {
  const verdict = navigation(origin, target);
  if (verdict === "external") {
    void shell.openExternal(target);
  }

  return verdict === "inside";
}

function isEditorWindow(
  frameName: string
): boolean {
  return frameName.startsWith(EDITOR_WINDOW_NAME_PREFIX);
}

function confirmUnload(
  contents: WebContents
): void {
  contents.on("will-prevent-unload", (event) => {
    if (confirmsLeave(contents)) {
      event.preventDefault();
    }
  });
}

function followOpener(
  child: BrowserWindow,
  opener: WebContents,
  editorBounds: EditorWindowBounds
): void {
  function closeChild(): void {
    if (!child.isDestroyed()) {
      child.close();
    }
  }

  opener.once("destroyed", closeChild);
  child.on("close", () => {
    void editorBounds.remember(child.getNormalBounds());
  });
  child.once("closed", () => {
    if (!opener.isDestroyed()) {
      opener.off("destroyed", closeChild);
    }
  });
}

function confirmsLeave(
  contents: WebContents
): boolean {
  const owner = BrowserWindow.fromWebContents(contents);
  const options: Electron.MessageBoxSyncOptions = {
    type: "question",
    title: "Unsaved changes",
    message: "Leave this page?",
    detail: "Changes that have not reached the server will be lost.",
    buttons: ["Leave", "Stay"],
    defaultId: 1,
    cancelId: 1
  };
  const choice = owner === null ?
    dialog.showMessageBoxSync(options) :
    dialog.showMessageBoxSync(owner, options);

  return choice === 0;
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
