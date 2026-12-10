// Import Third-party Dependencies
import type { CommandConsole } from "@jolly-pixel/console";
import {
  Lantern,
  LazyLanternElement,
  type Tour
} from "@jolly-pixel/lantern";
import {
  LocalStorageAdapter,
  type NotificationInit,
  type Notifier,
  type StorageAdapter
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import { tourConsole } from "../../console/namespaces/tour.ts";
import type { HostLogger } from "../../debug/readDebugLogger.ts";

export interface PageLantern {
  readonly lantern: Lantern;

  dispose(): void;
}

export interface MountLanternOptions {
  commands: CommandConsole;
  logger: HostLogger;
  /**
   * Receives a notice for each tour offered while offers are muted.
   */
  notifications: Pick<Notifier, "notify">;
  /**
   * @default the first jolly-scope, or document.body
   */
  parent?: HTMLElement;
  /**
   * @default new LocalStorageAdapter()
   */
  storage?: StorageAdapter;
}

export function mountLantern(
  options: MountLanternOptions
): PageLantern {
  const {
    commands,
    logger,
    notifications,
    parent = document.querySelector<HTMLElement>("jolly-scope") ?? document.body,
    storage = new LocalStorageAdapter()
  } = options;

  const lazyElement = new LazyLanternElement(
    parent,
    (message) => logger.warn(message)
  );

  const lantern = new Lantern({
    storage,
    page: parent.ownerDocument,
    autoStart: !navigator.webdriver,
    warn: (message) => logger.warn(message),
    present: (run) => lazyElement.present(run),
    presentWelcome: (welcome, signal) => lazyElement.presentWelcome(welcome, signal),
    suggest: (tour) => notifications.notify(tourNotice(tour))
  });
  const namespace = tourConsole(commands, { lantern });

  return {
    lantern,
    dispose() {
      lantern.dispose();
      namespace.unregister();
      lazyElement.dispose();
    }
  };
}

function tourNotice(
  tour: Tour
): NotificationInit {
  return {
    tone: "info",
    title: `Tour available: ${tour.title}`,
    message: "Start it from the Tours button of the toolbar."
  };
}
