// Import Third-party Dependencies
import type {
  ReactiveController,
  ReactiveControllerHost
} from "lit";

export type TestHost = HTMLElement & ReactiveControllerHost & {
  readonly renderRoot: HTMLElement;
  updateCount: number;
  connect(): void;
  disconnect(): void;
};

export function createHost(): TestHost {
  const controllers: ReactiveController[] = [];

  return Object.assign(document.createElement("div"), {
    renderRoot: document.createElement("div"),
    updateComplete: Promise.resolve(true),
    updateCount: 0,
    addController(controller: ReactiveController): void {
      controllers.push(controller);
    },
    removeController: () => undefined,
    requestUpdate(): void {
      this.updateCount++;
    },
    connect(): void {
      for (const controller of controllers) {
        controller.hostConnected?.();
      }
    },
    disconnect(): void {
      for (const controller of controllers) {
        controller.hostDisconnected?.();
      }
    }
  });
}
