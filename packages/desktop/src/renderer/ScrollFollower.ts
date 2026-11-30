// Import Third-party Dependencies
import type {
  ReactiveController,
  ReactiveControllerHost
} from "lit";

// CONSTANTS
const kSlackPx = 8;

type Scroller = Pick<
  HTMLElement,
  "scrollHeight" | "scrollTop" | "clientHeight"
>;

export class ScrollFollower implements ReactiveController {
  #host: ReactiveControllerHost;
  #scroller: () => Scroller | null;
  #following = true;

  constructor(
    host: ReactiveControllerHost,
    scroller: () => Scroller | null
  ) {
    this.#host = host;
    this.#scroller = scroller;
    host.addController(this);
  }

  get following(): boolean {
    return this.#following;
  }

  hostUpdated(): void {
    const scroller = this.#scroller();
    if (this.#following && scroller !== null) {
      scroller.scrollTop = scroller.scrollHeight;
    }
  }

  track(): void {
    const scroller = this.#scroller();
    if (scroller === null) {
      return;
    }

    const following = scroller.scrollHeight - scroller.scrollTop -
      scroller.clientHeight < kSlackPx;
    if (following !== this.#following) {
      this.#following = following;
      this.#host.requestUpdate();
    }
  }

  jump(): void {
    this.#following = true;
    this.#host.requestUpdate();
  }
}
