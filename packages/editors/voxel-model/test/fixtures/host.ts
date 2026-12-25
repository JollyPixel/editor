// Import Third-party Dependencies
import type { ReactiveControllerHost } from "lit";

export function createHost(): ReactiveControllerHost {
  return {
    addController: (controller) => controller.hostConnected?.(),
    removeController: () => undefined,
    requestUpdate: () => undefined,
    updateComplete: Promise.resolve(true)
  };
}
