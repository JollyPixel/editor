// Import Third-party Dependencies
import type {
  ReactiveController,
  ReactiveControllerHost
} from "lit";

export class FrameUpdateController implements ReactiveController {
  #host: ReactiveControllerHost;
  #connected = false;
  #scheduled = false;
  #frame: number | null = null;

  constructor(
    host: ReactiveControllerHost
  ) {
    this.#host = host;
    host.addController(this);
  }

  schedule(): void {
    this.#scheduled = true;
    this.#request();
  }

  hostConnected(): void {
    this.#connected = true;
    this.#request();
  }

  hostDisconnected(): void {
    this.#connected = false;
    if (this.#frame !== null) {
      cancelAnimationFrame(this.#frame);
      this.#frame = null;
    }
  }

  #request(): void {
    if (!this.#connected || !this.#scheduled) {
      return;
    }

    this.#frame ??= requestAnimationFrame(() => {
      this.#frame = null;
      this.#scheduled = false;
      this.#host.requestUpdate();
    });
  }
}
