export class OverlayShortcut {
  #show: (visible: boolean) => void;
  #code: string | null = null;

  constructor(
    show: (visible: boolean) => void
  ) {
    this.#show = show;
  }

  hold = (
    event: KeyboardEvent
  ): void => {
    if (this.#code !== null) {
      return;
    }

    this.#code = event.code;
    window.addEventListener("keyup", this.#release, true);
    window.addEventListener("blur", this.restore);
    window.addEventListener("pointerdown", this.restore, true);
    this.#show(false);
  };

  restore = (): void => {
    if (this.#code === null) {
      return;
    }

    this.#code = null;
    window.removeEventListener("keyup", this.#release, true);
    window.removeEventListener("blur", this.restore);
    window.removeEventListener("pointerdown", this.restore, true);
    this.#show(true);
  };

  #release = (
    event: KeyboardEvent
  ): void => {
    if (event.code === this.#code) {
      this.restore();
    }
  };
}
