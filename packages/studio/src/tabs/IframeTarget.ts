// Import Internal Dependencies
import type { FrameTarget } from "./EditorFrame.ts";

export class IframeTarget implements FrameTarget {
  #element: HTMLIFrameElement;

  constructor(
    element: HTMLIFrameElement
  ) {
    this.#element = element;
  }

  get window(): Window | null {
    return this.#element.contentWindow;
  }

  get contentVisible(): boolean {
    return !this.#element.hidden;
  }

  show(
    visible: boolean
  ): void {
    this.#element.hidden = !visible;
  }

  retitle(
    title: string
  ): void {
    this.#element.title = title;
  }

  remove(): void {
    this.#element.remove();
  }
}
