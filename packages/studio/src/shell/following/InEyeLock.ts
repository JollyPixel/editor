// Import Third-party Dependencies
import type { ReactiveController } from "lit";

// CONSTANTS
const kRefusedEvents = [
  "pointerdown",
  "pointerup",
  "mousedown",
  "mouseup",
  "click",
  "dblclick",
  "auxclick",
  "contextmenu",
  "dragstart",
  "drop",
  "keydown",
  "beforeinput"
] as const;
const kScrollKeys: ReadonlySet<string> = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "PageUp",
  "PageDown",
  "Home",
  "End",
  " "
]);
const kControls = "input, textarea, select, button, a[href], [contenteditable], " +
  "[role=button], [role=option], [role=treeitem], [role=tab], [role=menuitem], [role=slider]";

export interface InEyeLockOptions {
  locked: () => boolean;
  spared: () => Iterable<EventTarget | null>;
  onEscape: () => void;
  onRefusedInput: () => void;
}

export class InEyeLock implements ReactiveController {
  #options: InEyeLockOptions;

  constructor(
    options: InEyeLockOptions
  ) {
    this.#options = options;
  }

  hostConnected(): void {
    for (const type of kRefusedEvents) {
      window.addEventListener(type, this.#refuse, true);
    }
  }

  hostDisconnected(): void {
    for (const type of kRefusedEvents) {
      window.removeEventListener(type, this.#refuse, true);
    }
  }

  readonly #refuse = (
    event: Event
  ): void => {
    if (!this.#options.locked()) {
      return;
    }

    if (event instanceof KeyboardEvent && event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      this.#options.onEscape();

      return;
    }

    const path = event.composedPath();
    const [target] = path;
    if (
      event instanceof KeyboardEvent &&
      kScrollKeys.has(event.key) &&
      !(target instanceof Element && target.matches(kControls))
    ) {
      return;
    }

    const spared = [...this.#options.spared()].some(
      (element) => element !== null && path.includes(element)
    );
    if (spared) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    if (event.type === "pointerdown") {
      this.#options.onRefusedInput();
    }
  };
}
