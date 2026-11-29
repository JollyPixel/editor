// Import Third-party Dependencies
import type { ReactiveControllerHost } from "lit";

// Import Internal Dependencies
import type { Unsubscribe } from "../ipc/pages.ts";

export function whileConnected(
  host: ReactiveControllerHost,
  subscribe: () => Unsubscribe
): void {
  let unsubscribe: Unsubscribe | null = null;
  host.addController({
    hostConnected() {
      unsubscribe = subscribe();
    },
    hostDisconnected() {
      unsubscribe?.();
      unsubscribe = null;
    }
  });
}
