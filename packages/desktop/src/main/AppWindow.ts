// Import Third-party Dependencies
import type { BrowserWindow } from "electron";

// Import Internal Dependencies
import {
  openAppWindow,
  type AppWindowOptions
} from "./windows.ts";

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

    const window = openAppWindow(this.#options);
    this.#window = window;
    this.#setup(window);
    window.on("closed", () => {
      this.#window = null;
    });
  }
}
