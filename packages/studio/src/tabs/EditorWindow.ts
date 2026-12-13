// Import Third-party Dependencies
import { windowToggle } from "@jolly-pixel/editor.host";
import "@jolly-pixel/ui/elements/button";

// Import Internal Dependencies
import type { FrameTarget } from "./EditorFrame.ts";

// CONSTANTS
const kClosedPollMs = 500;
const kPlaceholderStyle = [
  "flex-direction: column",
  "gap: 12px",
  "align-items: center",
  "justify-content: center",
  "height: 100%"
].join(";");

export interface EditorWindowOptions {
  popup: Window;
  url: string;
  container: HTMLElement;
  onClosed: () => void;
}

export class EditorWindow implements FrameTarget {
  readonly window: Window;
  readonly contentVisible = true;

  #url: string;
  #placeholder: HTMLElement;
  #notice: HTMLElement;
  #poll: ReturnType<typeof setInterval>;

  constructor(
    options: EditorWindowOptions
  ) {
    const { popup, onClosed } = options;
    this.window = popup;
    this.#url = options.url;
    this.#notice = document.createElement("p");
    const back = document.createElement("jolly-button");
    back.textContent = windowToggle(true).label;
    back.addEventListener("click", () => this.close());
    this.#placeholder = document.createElement("div");
    this.#placeholder.style.cssText = kPlaceholderStyle;
    this.#placeholder.append(this.#notice, back);
    this.show(false);
    options.container.append(this.#placeholder);

    this.#poll = setInterval(() => {
      if (popup.closed) {
        clearInterval(this.#poll);
        onClosed();
      }
    }, kClosedPollMs);
  }

  show(
    visible: boolean
  ): void {
    this.#placeholder.style.display = visible ? "flex" : "none";
    if (visible) {
      this.focus();
    }
  }

  focus(): void {
    this.window.focus();
  }

  retitle(
    title: string
  ): void {
    this.#notice.textContent = `${title} is open in its own window.`;
  }

  reload(): void {
    this.window.location.replace(this.#url);
  }

  close(): void {
    this.window.close();
  }

  remove(): void {
    clearInterval(this.#poll);
    this.#placeholder.remove();
    this.window.close();
  }
}
