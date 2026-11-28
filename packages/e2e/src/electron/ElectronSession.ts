// Import Node.js Dependencies
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { setTimeout as delay } from "node:timers/promises";

// Import Third-party Dependencies
import {
  _electron,
  type ElectronApplication,
  type Page
} from "@playwright/test";

// CONSTANTS
const kWindowTimeoutMs = 15_000;
const kWindowPollMs = 100;

export interface ElectronSessionOptions {
  /**
   * Electron binary or packaged app executable.
   * @default the `electron` package Playwright resolves
   */
  executablePath?: string;
  args?: readonly string[];
  /**
   * Writes files into the empty user data folder before the app starts.
   */
  seed?: (userData: string) => Promise<void>;
}

export class ElectronSession implements AsyncDisposable {
  static async launch(
    options: ElectronSessionOptions = {}
  ): Promise<ElectronSession> {
    const userData = await fs.mkdtemp(path.join(os.tmpdir(), "e2e-electron-"));
    await options.seed?.(userData);
    const env = Object.fromEntries(
      Object.entries(process.env).filter(
        (entry): entry is [string, string] => entry[0] !== "ELECTRON_RUN_AS_NODE" &&
          entry[1] !== undefined
      )
    );
    const app = await _electron.launch({
      executablePath: options.executablePath,
      args: [
        ...options.args ?? [],
        `--user-data-dir=${userData}`
      ],
      env
    });

    return new ElectronSession(app, userData);
  }

  readonly app: ElectronApplication;
  readonly userData: string;

  private constructor(
    app: ElectronApplication,
    userData: string
  ) {
    this.app = app;
    this.userData = userData;
  }

  async window(
    accepts: (page: Page) => boolean | Promise<boolean>,
    timeoutMs = kWindowTimeoutMs
  ): Promise<Page> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      for (const page of this.app.windows()) {
        if (await accepts(page)) {
          return page;
        }
      }
      await delay(kWindowPollMs);
    }

    throw new Error(`No accepted window opened in ${timeoutMs} ms.`);
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.app.close();
    await fs.rm(this.userData, {
      recursive: true,
      force: true
    });
  }
}
