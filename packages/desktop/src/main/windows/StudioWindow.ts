// Import Third-party Dependencies
import { EDITOR_WINDOW_NAME_PREFIX } from "@jolly-pixel/editor.host/window-name";
import type {
  BrowserWindowConstructorOptions,
  TitleBarOverlay,
  WebPreferences
} from "electron";

// Import Internal Dependencies
import type {
  EditorWindowBounds,
  WindowRectangle
} from "./EditorWindowBounds.ts";
import { studioPagePreferences } from "./isolation.ts";
import type {
  StudioWindow,
  StudioWindowFactory
} from "./StudioWindows.ts";
import {
  titleBarOptions,
  titleBarOverlay
} from "./titleBar.ts";

// CONSTANTS
const kAbortedLoad = "ERR_ABORTED";
const kExternalProtocols = new Set(["http:", "https:", "mailto:"]);
const kPositionFeature = /(?:^|,)\s*(?:left|top)\s*=/;

export interface NavigationEvent {
  readonly url: string;
  preventDefault(): void;
}

export interface PreventableEvent {
  preventDefault(): void;
}

export interface OpenRequest {
  readonly url: string;
  readonly frameName: string;
  readonly features: string;
}

export interface CreatedWindow {
  readonly frameName: string;
}

export type OpenAnswer =
  | { action: "deny"; }
  | {
    action: "allow";
    overrideBrowserWindowOptions: BrowserWindowConstructorOptions;
  };

export interface StudioContents<TFrame> {
  on(
    event: "will-navigate",
    listener: (event: NavigationEvent) => void
  ): unknown;
  on(
    event: "will-redirect",
    listener: (event: NavigationEvent) => void
  ): unknown;
  on(
    event: "will-prevent-unload",
    listener: (event: PreventableEvent) => void
  ): unknown;
  on(
    event: "did-create-window",
    listener: (window: TFrame, details: CreatedWindow) => void
  ): unknown;
  on(
    event: "did-change-theme-color",
    listener: (event: unknown, color: string | null) => void
  ): unknown;
  once(event: "destroyed", listener: () => void): unknown;
  off(event: "destroyed", listener: () => void): unknown;
  setWindowOpenHandler(handler: (request: OpenRequest) => OpenAnswer): void;
  getURL(): string;
  isDestroyed(): boolean;
}

export interface StudioFrame<TFrame> {
  readonly webContents: StudioContents<TFrame>;
  loadURL(url: string): Promise<void>;
  isDestroyed(): boolean;
  isMinimized(): boolean;
  restore(): void;
  focus(): void;
  close(): void;
  destroy(): void;
  getNormalBounds(): WindowRectangle;
  on(event: "close", listener: () => void): unknown;
  on(event: "closed", listener: () => void): unknown;
  once(event: "closed", listener: () => void): unknown;
}

export type EditorPlacement = Pick<EditorWindowBounds, "placement" | "remember">;

export interface StudioDesktop<TFrame extends StudioFrame<TFrame>> {
  create(options: BrowserWindowConstructorOptions): TFrame;
  openExternal(url: string): void;
  workAreas(): WindowRectangle[];
  confirmLeave(window: TFrame): boolean;
  paintTitleBar(window: TFrame, overlay: TitleBarOverlay): void;
}

interface Studio<TFrame extends StudioFrame<TFrame>> {
  desktop: StudioDesktop<TFrame>;
  origin: string;
  webPreferences: WebPreferences;
  editorBounds: EditorPlacement;
}

export function studioWindowFactory<TFrame extends StudioFrame<TFrame>>(
  desktop: StudioDesktop<TFrame>,
  editorBounds: EditorPlacement
): StudioWindowFactory {
  return (url, partition) => {
    const webPreferences = studioPagePreferences(partition);
    const window = desktop.create({
      width: 1280,
      height: 800,
      title: "JollyPixel",
      ...titleBarOptions(),
      webPreferences
    });
    paintThemeColor(window, desktop);
    serveStudio(window, {
      desktop,
      origin: url.origin,
      webPreferences,
      editorBounds
    });

    return studioWindow(window, url, partition);
  };
}

function studioWindow<TFrame extends StudioFrame<TFrame>>(
  window: TFrame,
  url: URL,
  partition: string
): StudioWindow {
  return {
    partition,
    get url() {
      const current = window.isDestroyed() ? "" : window.webContents.getURL();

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

function serveStudio<TFrame extends StudioFrame<TFrame>>(
  window: TFrame,
  studio: Studio<TFrame>
): void {
  const contents = window.webContents;
  function guard(
    event: NavigationEvent
  ): void {
    if (!stays(studio, event.url)) {
      event.preventDefault();
    }
  }

  contents.on("will-navigate", guard);
  contents.on("will-redirect", guard);
  contents.on("will-prevent-unload", (event) => {
    if (studio.desktop.confirmLeave(window)) {
      event.preventDefault();
    }
  });
  contents.setWindowOpenHandler(({ url, frameName, features }) => {
    if (!stays(studio, url)) {
      return {
        action: "deny"
      };
    }

    const editorOptions = isEditorWindow(frameName) ?
      {
        ...editorPlacement(studio, frameName, features),
        ...titleBarOptions()
      } :
      {};

    return {
      action: "allow",
      overrideBrowserWindowOptions: {
        ...editorOptions,
        webPreferences: studio.webPreferences
      }
    };
  });
  contents.on("did-create-window", (child, { frameName }) => {
    serveStudio(child, studio);
    if (isEditorWindow(frameName)) {
      paintThemeColor(child, studio.desktop);
      followOpener(child, window, studio.editorBounds, frameName);
    }
  });
}

function paintThemeColor<TFrame extends StudioFrame<TFrame>>(
  window: TFrame,
  desktop: StudioDesktop<TFrame>
): void {
  window.webContents.on("did-change-theme-color", (_event, color) => {
    desktop.paintTitleBar(window, titleBarOverlay(color));
  });
}

function stays<TFrame extends StudioFrame<TFrame>>(
  studio: Studio<TFrame>,
  target: string
): boolean {
  if (!URL.canParse(target)) {
    return false;
  }

  const url = new URL(target);
  if (url.origin === studio.origin) {
    return true;
  }
  if (kExternalProtocols.has(url.protocol)) {
    studio.desktop.openExternal(target);
  }

  return false;
}

function isEditorWindow(
  frameName: string
): boolean {
  return frameName.startsWith(EDITOR_WINDOW_NAME_PREFIX);
}

function editorPlacement<TFrame extends StudioFrame<TFrame>>(
  studio: Studio<TFrame>,
  frameName: string,
  features: string
): Partial<WindowRectangle> {
  const { x, y, ...size } = studio.editorBounds.placement(
    studio.desktop.workAreas(),
    frameName
  );

  return kPositionFeature.test(features) || x === undefined || y === undefined ?
    size :
    {
      x,
      y,
      ...size
    };
}

function followOpener<TFrame extends StudioFrame<TFrame>>(
  child: TFrame,
  opener: TFrame,
  editorBounds: EditorPlacement,
  frameName: string
): void {
  function closeChild(): void {
    if (!child.isDestroyed()) {
      child.close();
    }
  }

  const openerContents = opener.webContents;
  openerContents.once("destroyed", closeChild);
  child.on("close", () => {
    void editorBounds.remember(child.getNormalBounds(), frameName);
  });
  child.once("closed", () => {
    if (!openerContents.isDestroyed()) {
      openerContents.off("destroyed", closeChild);
    }
  });
}

async function load<TFrame extends StudioFrame<TFrame>>(
  window: TFrame,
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
