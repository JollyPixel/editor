// Import Internal Dependencies
import type { PreviewStage } from "./PreviewStage.ts";

// CONSTANTS
const kPollIntervalMs = 250;

export class Turntable {
  readonly canvas: HTMLCanvasElement;

  protected readonly container: HTMLElement;
  protected readonly stage: PreviewStage;
  protected readonly context: CanvasRenderingContext2D | null;
  readonly #resizeObserver: ResizeObserver;
  readonly #visibilityObserver: IntersectionObserver;
  #raf = -1;
  #lastFrame: number | null = null;
  #pollInterval: ReturnType<typeof setInterval> | undefined;
  #visible = false;

  constructor(
    container: HTMLElement,
    stage: PreviewStage
  ) {
    this.container = container;
    this.stage = stage;

    this.canvas = document.createElement("canvas");
    this.canvas.style.display = "block";
    this.context = this.canvas.getContext("2d");
    container.appendChild(this.canvas);

    this.#resizeObserver = new ResizeObserver(() => {
      this.resized();
      this.wake();
    });
    this.#resizeObserver.observe(container);
    this.#visibilityObserver = new IntersectionObserver(this.#onVisibility);
    this.#visibilityObserver.observe(container);
  }

  wake(): void {
    if (this.#visible && this.#raf === -1) {
      this.#raf = requestAnimationFrame(this.#loop);
    }
  }

  dispose(): void {
    this.#hide();
    this.#resizeObserver.disconnect();
    this.#visibilityObserver.disconnect();
    this.canvas.remove();
  }

  protected resized(): void {
    return void 0;
  }

  protected poll(): boolean {
    return false;
  }

  protected refresh(
    _elapsedMs: number
  ): void {
    return void 0;
  }

  protected draw(): boolean {
    return false;
  }

  #hide(): void {
    this.#visible = false;
    cancelAnimationFrame(this.#raf);
    this.#raf = -1;
    this.#lastFrame = null;
    clearInterval(this.#pollInterval);
    this.#pollInterval = undefined;
  }

  readonly #onVisibility = (
    entries: IntersectionObserverEntry[]
  ): void => {
    const visible = entries.at(-1)?.isIntersecting === true;
    if (visible === this.#visible) {
      return;
    }

    if (!visible) {
      this.#hide();

      return;
    }

    this.#visible = true;
    this.#pollInterval = setInterval(this.#onPoll, kPollIntervalMs);
    this.wake();
  };

  readonly #onPoll = (): void => {
    if (this.poll()) {
      this.wake();
    }
  };

  readonly #loop = (time: number): void => {
    this.#raf = -1;
    this.refresh(this.#lastFrame === null ? 0 : time - this.#lastFrame);
    if (this.draw()) {
      this.#lastFrame = time;
      this.wake();
    }
    else {
      this.#lastFrame = null;
    }
  };
}
