// Import Third-party Dependencies
import { errorMessage } from "@jolly-pixel/utils";

// Import Internal Dependencies
import type { LanternElement } from "./element/LanternElement.ts";
import type { WelcomeElement } from "./element/WelcomeElement.ts";
import type { TourRun } from "./tour/TourRun.ts";
import type {
  Welcome,
  WelcomePath
} from "./welcome/Welcome.ts";

export class LazyLanternElement {
  readonly #parent: HTMLElement;
  readonly #warn: (message: string) => void;
  #run: TourRun | null = null;
  #loading = false;
  #element: LanternElement | null = null;
  #welcome: WelcomeElement | null = null;
  #disposed = false;

  constructor(
    parent: HTMLElement,
    warn: (message: string) => void
  ) {
    this.#parent = parent;
    this.#warn = warn;
  }

  present(
    run: TourRun
  ): void {
    this.#run = run;
    if (this.#element !== null) {
      this.#element.run = run;
    }
    else if (!this.#loading) {
      this.#loading = true;
      void this.#mount().catch((error: unknown) => {
        this.#loading = false;
        this.#warn(
          `The tour overlay failed to load: ${errorMessage(error)}`
        );
      });
    }
  }

  async presentWelcome(
    welcome: Welcome,
    signal: AbortSignal
  ): Promise<WelcomePath | null> {
    await import("./element/index.ts");
    if (this.#disposed || signal.aborted) {
      return null;
    }

    if (this.#welcome === null) {
      this.#welcome = this.#parent.ownerDocument.createElement("jolly-lantern-welcome");
      this.#parent.append(this.#welcome);
    }

    return this.#welcome.ask(welcome, signal);
  }

  dispose(): void {
    this.#disposed = true;
    this.#element?.remove();
    this.#element = null;
    this.#welcome?.remove();
    this.#welcome = null;
  }

  async #mount(): Promise<void> {
    await import("./element/index.ts");
    if (this.#disposed || this.#run === null) {
      return;
    }

    const element = this.#parent.ownerDocument.createElement("jolly-lantern");
    this.#parent.append(element);
    element.run = this.#run;
    this.#element = element;
  }
}
