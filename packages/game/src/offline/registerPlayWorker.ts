// Import Internal Dependencies
import {
  PLAY_PAGE_DIR,
  PLAY_WORKER_FILE
} from "../play/playPage.ts";
import { PlayLaunch } from "../window/PlayLaunch.ts";

// CONSTANTS
const kReloadedParam = "worker";

export function supportsOfflinePlay(): boolean {
  return globalThis.navigator?.serviceWorker !== undefined;
}

export function registerPlayWorker(
  studioRoot: string | URL
): Promise<ServiceWorkerRegistration> {
  const scope = new URL(`${PLAY_PAGE_DIR}/`, studioRoot);

  return navigator.serviceWorker.register(
    new URL(PLAY_WORKER_FILE, scope),
    { scope: scope.href }
  );
}

function servedByWorker(): boolean {
  const navigations = performance.getEntriesByType(
    "navigation"
  ) as PerformanceNavigationTiming[];

  return navigations.some(({ workerStart }) => workerStart > 0);
}

export async function awaitPlayWorker(
  page: Location
): Promise<void> {
  if (PlayLaunch.parse(page.href).offline === null) {
    return;
  }
  if (!supportsOfflinePlay()) {
    throw new Error("Playing offline needs https or localhost.");
  }

  const url = new URL(page.href);
  const reloaded = url.searchParams.has(kReloadedParam);
  if (
    navigator.serviceWorker.controller !== null &&
    (reloaded || servedByWorker())
  ) {
    return;
  }
  if (reloaded) {
    throw new Error(
      "The game skipped its service worker: reload the page normally."
    );
  }

  await registerPlayWorker(new URL("../", url));
  await navigator.serviceWorker.ready;
  url.searchParams.set(kReloadedParam, "");
  page.replace(url);
  await Promise.withResolvers<never>().promise;
}
