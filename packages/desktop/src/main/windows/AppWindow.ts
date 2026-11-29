// Import Node.js Dependencies
import path from "node:path";

// Import Third-party Dependencies
import { BrowserWindow } from "electron";

// Import Internal Dependencies
import {
  appPagePreferences,
  RENDERER_FOLDER
} from "./isolation.ts";
import { titleBarOptions } from "./titleBar.ts";

export interface AppWindowOptions {
  page: "connections" | "server";
  title: string;
  width: number;
  height: number;
}

export type AppWindowSetup = (window: BrowserWindow) => void;

export class AppWindow {
  #options: AppWindowOptions;
  #setup: AppWindowSetup;
  #window: BrowserWindow | null = null;

  constructor(
    options: AppWindowOptions,
    setup: AppWindowSetup
  ) {
    this.#options = options;
    this.#setup = setup;
  }

  show(): void {
    if (this.#window !== null) {
      this.#window.show();
      this.#window.focus();

      return;
    }

    const window = this.#open();
    this.#window = window;
    this.#setup(window);
    window.on("closed", () => {
      this.#window = null;
    });
  }

  #open(): BrowserWindow {
    const { page, title, width, height } = this.#options;
    const window = new BrowserWindow({
      width,
      height,
      title,
      ...titleBarOptions(),
      webPreferences: appPagePreferences()
    });
    window.webContents.on("will-navigate", (event) => event.preventDefault());
    window.webContents.setWindowOpenHandler(() => {
      return {
        action: "deny"
      };
    });
    void window.loadFile(path.join(RENDERER_FOLDER, page, "index.html"));

    return window;
  }
}
