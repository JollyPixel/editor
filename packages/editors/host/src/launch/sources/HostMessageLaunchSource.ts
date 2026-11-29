// Import Internal Dependencies
import type { HostLogger } from "../../debug/readDebugLogger.ts";
import { PageAppearance } from "../../preferences/appearance/PageAppearance.ts";
import { EditorLaunch } from "../EditorLaunch.ts";
import { ShellChannel } from "../../shell/ShellChannel.ts";
import { shellWindow } from "../../shell/shellWindow.ts";
import {
  parseLaunchMessage,
  type FrameMessage
} from "../../shell/protocol.ts";
import type { LaunchSource } from "./LaunchSource.ts";

// CONSTANTS
export const ANY_SHELL_ORIGIN = "*";
const kDefaultTimeout = 1000;

export interface HostMessageLaunchSourceOptions {
  timeout?: number;
  /**
   * Origins allowed to launch the page. `ANY_SHELL_ORIGIN` allows every
   * origin.
   * @default [location.origin]
   */
  origins?: Iterable<string>;
  logger?: HostLogger;
}

export class HostMessageLaunchSource implements LaunchSource {
  readonly timeout: number;
  readonly origins: ReadonlySet<string>;

  #logger: HostLogger | undefined;

  constructor(
    options: HostMessageLaunchSourceOptions = {}
  ) {
    this.timeout = options.timeout ?? kDefaultTimeout;
    this.origins = new Set(
      options.origins ?? [location.origin]
    );
    this.#logger = options.logger;
  }

  allows(
    origin: string
  ): boolean {
    return this.origins.has(ANY_SHELL_ORIGIN) || this.origins.has(origin);
  }

  async read(): Promise<EditorLaunch | undefined> {
    const shell = shellWindow();
    if (shell === null) {
      return Promise.resolve(undefined);
    }

    const showPage = hidePage();
    const {
      promise,
      resolve
    } = Promise.withResolvers<EditorLaunch | undefined>();
    const listening = new AbortController();
    const timer = setTimeout(
      () => {
        this.#logger?.warn("launch timed out", {
          timeout: this.timeout
        });
        resolve(undefined);
      },
      this.timeout
    );

    window.addEventListener("message", (event) => {
      if (event.source !== shell.port) {
        return;
      }
      const message = parseLaunchMessage(event.data);
      if (message === undefined) {
        return;
      }
      if (!this.allows(event.origin)) {
        this.#logger?.warn("launch rejected", {
          origin: event.origin
        });

        return;
      }

      const launch = EditorLaunch.fromTarget(
        message.target,
        new ShellChannel({
          port: shell.port,
          origin: event.origin,
          framed: shell.framed,
          launch: message
        })
      )?.viewing(message.tag ?? null);
      if (launch !== undefined) {
        if (message.appearance !== undefined) {
          new PageAppearance().apply(message.appearance);
        }
        this.#logger?.debug("launch accepted", {
          origin: event.origin,
          target: launch.target.value
        });
        resolve(launch);
      }
    }, { signal: listening.signal });
    for (const origin of this.origins) {
      shell.port.postMessage(
        { type: "jolly-ready" } satisfies FrameMessage,
        origin
      );
    }
    this.#logger?.debug("ready posted", {
      origins: [...this.origins]
    });

    return promise.finally(() => {
      clearTimeout(timer);
      listening.abort();
      showPage();
    });
  }
}

function hidePage(): () => void {
  const { style } = document.documentElement;
  const visibility = style.visibility;
  style.visibility = "hidden";

  return () => {
    style.visibility = visibility;
  };
}
