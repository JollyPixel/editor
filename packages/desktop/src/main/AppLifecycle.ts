// Import Third-party Dependencies
import {
  app,
  BrowserWindow
} from "electron";

export class AppLifecycle {
  #quitting = false;
  #stopped = false;

  constructor(
    stopServer: () => Promise<void>
  ) {
    app.on("browser-window-created", (_event, window) => {
      window.on("closed", quitWhenNothingShows);
    });
    app.on("before-quit", (event) => {
      this.#quitting = true;
      if (this.#stopped) {
        return;
      }

      event.preventDefault();
      void stopServer().finally(() => {
        this.#stopped = true;
        app.quit();
      });
    });
  }

  hideOnClose(
    window: BrowserWindow
  ): void {
    window.on("close", (event) => {
      if (!this.#quitting) {
        event.preventDefault();
        window.hide();
        quitWhenNothingShows();
      }
    });
  }
}

function quitWhenNothingShows(): void {
  const showing = BrowserWindow.getAllWindows().some(
    (window) => !window.isDestroyed() && window.isVisible()
  );
  if (!showing) {
    app.quit();
  }
}
