// Import Third-party Dependencies
import type {
  ReactiveController,
  ReactiveControllerHost
} from "lit";

export interface RecordingHost extends ReactiveControllerHost {
  controllers: ReactiveController[];
  updates: number;
}

export function recordingHost(): RecordingHost {
  return {
    controllers: [],
    updates: 0,
    addController(controller) {
      this.controllers.push(controller);
    },
    removeController() {
      return undefined;
    },
    requestUpdate() {
      this.updates++;
    },
    updateComplete: Promise.resolve(true)
  };
}

export function elementHost(): ReactiveControllerHost & HTMLElement {
  return Object.assign(document.createElement("div"), {
    addController: () => undefined,
    removeController: () => undefined,
    requestUpdate: () => undefined,
    updateComplete: Promise.resolve(true)
  });
}
