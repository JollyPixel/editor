// Import Third-party Dependencies
import type { ReactiveControllerHost } from "lit";

// Import Internal Dependencies
import {
  ensureModalityTracking,
  wasPointerInput
} from "../../interaction/focus/pointerModality.ts";

export class PointerFocusController {
  #host: ReactiveControllerHost;
  #active = false;

  constructor(
    host: ReactiveControllerHost
  ) {
    this.#host = host;
    ensureModalityTracking();
  }

  get active(): boolean {
    return this.#active;
  }

  onFocus = (): void => {
    this.#set(wasPointerInput());
  };

  onBlur = (): void => {
    this.#set(false);
  };

  onKeyDown = (): void => {
    this.#set(false);
  };

  #set(
    value: boolean
  ): void {
    if (this.#active === value) {
      return;
    }

    this.#active = value;
    this.#host.requestUpdate();
  }
}
