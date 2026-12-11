// Import Node.js Dependencies
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";

// Import Third-party Dependencies
import type {
  BrowserWindowConstructorOptions,
  TitleBarOverlay
} from "electron";

// Import Internal Dependencies
import type { WindowRectangle } from "../../src/main/windows/EditorWindowBounds.ts";
import type {
  EditorPlacement,
  OpenAnswer,
  OpenRequest,
  StudioContents,
  StudioDesktop,
  StudioFrame
} from "../../src/main/windows/StudioWindow.ts";

// CONSTANTS
export const SCREEN = {
  x: 0,
  y: 0,
  width: 1920,
  height: 1040
};

export class FakeEvent {
  url: string;
  prevented = false;

  constructor(
    url = ""
  ) {
    this.url = url;
  }

  preventDefault(): void {
    this.prevented = true;
  }
}

export class FakeContents extends EventEmitter implements StudioContents<FakeFrame> {
  url = "";
  destroyed = false;
  #openHandler: ((request: OpenRequest) => OpenAnswer) | null = null;

  setWindowOpenHandler(
    handler: (request: OpenRequest) => OpenAnswer
  ): void {
    this.#openHandler = handler;
  }

  getURL(): string {
    return this.url;
  }

  isDestroyed(): boolean {
    return this.destroyed;
  }

  navigates(
    url: string,
    event: "will-navigate" | "will-redirect" = "will-navigate"
  ): boolean {
    const navigation = new FakeEvent(url);
    this.emit(event, navigation);

    return !navigation.prevented;
  }

  paints(
    color: string | null
  ): void {
    this.emit("did-change-theme-color", {}, color);
  }

  leaves(): boolean {
    const unload = new FakeEvent();
    this.emit("will-prevent-unload", unload);

    return unload.prevented;
  }

  openWindow(
    url: string,
    frameName = "",
    features = ""
  ): FakeFrame | null {
    assert.ok(this.#openHandler);
    const answer = this.#openHandler({
      url,
      frameName,
      features
    });
    if (answer.action === "deny") {
      return null;
    }

    const child = new FakeFrame(answer.overrideBrowserWindowOptions);
    this.emit("did-create-window", child, { frameName });

    return child;
  }

  destroy(): void {
    this.destroyed = true;
    this.emit("destroyed");
  }
}

export class FakeFrame extends EventEmitter implements StudioFrame<FakeFrame> {
  webContents = new FakeContents();
  options: BrowserWindowConstructorOptions;
  bounds: WindowRectangle = {
    x: 300,
    y: 200,
    width: 900,
    height: 700
  };
  closed = false;
  destroyed = false;
  #load: Promise<void>;

  constructor(
    options: BrowserWindowConstructorOptions,
    load = Promise.resolve()
  ) {
    super();
    this.options = options;
    this.#load = load;
  }

  loadURL(
    url: string
  ): Promise<void> {
    this.webContents.url = url;

    return this.#load;
  }

  isDestroyed(): boolean {
    return this.destroyed || this.closed;
  }

  isMinimized(): boolean {
    return false;
  }

  restore(): void {}

  focus(): void {}

  close(): void {
    this.emit("close");
    this.closed = true;
    this.emit("closed");
  }

  destroy(): void {
    this.destroyed = true;
  }

  getNormalBounds(): WindowRectangle {
    return this.bounds;
  }
}

export class FakeDesktop implements StudioDesktop<FakeFrame> {
  windows: FakeFrame[] = [];
  titleBars = new Map<FakeFrame, TitleBarOverlay[]>();
  external: string[] = [];
  leave = false;
  load = Promise.resolve();

  create(
    options: BrowserWindowConstructorOptions
  ): FakeFrame {
    const window = new FakeFrame(options, this.load);
    this.windows.push(window);

    return window;
  }

  openExternal(
    url: string
  ): void {
    this.external.push(url);
  }

  workAreas(): WindowRectangle[] {
    return [SCREEN];
  }

  confirmLeave(): boolean {
    return this.leave;
  }

  paintTitleBar(
    window: FakeFrame,
    overlay: TitleBarOverlay
  ): void {
    const painted = this.titleBars.get(window) ?? [];
    painted.push(overlay);
    this.titleBars.set(window, painted);
  }
}

export class FakePlacement implements EditorPlacement {
  remembered: WindowRectangle[] = [];
  names: string[] = [];
  workAreas: (readonly WindowRectangle[])[] = [];

  placement(
    workAreas: readonly WindowRectangle[],
    name: string
  ): Partial<WindowRectangle> {
    this.workAreas.push(workAreas);
    this.names.push(name);

    return {
      x: 100,
      y: 50,
      width: 800,
      height: 600
    };
  }

  async remember(
    bounds: WindowRectangle,
    name: string
  ): Promise<void> {
    this.remembered.push(bounds);
    this.names.push(name);
  }
}
