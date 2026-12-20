// Import Third-party Dependencies
import type { ScriptDocument } from "@jolly-pixel/asset.script/client";

export class SettledEdits {
  #unsubscribe: () => void;
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    document: Pick<ScriptDocument, "subscribe">,
    delayMs: number,
    settled: () => void
  ) {
    this.#unsubscribe = document.subscribe("change", () => {
      clearTimeout(this.#timer);
      this.#timer = setTimeout(settled, delayMs);
    });
  }

  dispose(): void {
    clearTimeout(this.#timer);
    this.#unsubscribe();
  }
}
