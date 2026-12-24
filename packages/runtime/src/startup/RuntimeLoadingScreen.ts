// Import Third-party Dependencies
import type {
  AssetPath,
  AssetRecord
} from "@jolly-pixel/asset";
import "@jolly-pixel/ui/elements/loading";
import type { Loading } from "@jolly-pixel/ui/elements/loading";
import { delay } from "@jolly-pixel/utils";

// CONSTANTS
const kCompilingLabel = "Compiling shaders...";
const kCompileTimeoutMs = 3000;
const kSkippedLoadingScreen: LoadingScreen = {
  start: () => Promise.resolve(),
  progress: () => undefined,
  complete: () => Promise.resolve(),
  error: () => undefined
};

export interface LoadingProgress {
  readonly completed: number;
  readonly total: number;
}

export interface LoadingScreen {
  start(): Promise<void>;
  progress(
    progress: LoadingProgress,
    asset: AssetRecord | null
  ): void;
  complete(
    firstFrame: () => Promise<void>
  ): Promise<void>;
  error(
    error: Error
  ): void;
}

export class RuntimeLoadingScreen implements LoadingScreen {
  #canvas: HTMLCanvasElement;
  #loading: Loading;
  #shownFor: Promise<void>;

  private constructor(
    canvas: HTMLCanvasElement,
    loading: Loading,
    minimumDelay: number
  ) {
    this.#canvas = canvas;
    this.#loading = loading;
    this.#shownFor = delay(minimumDelay);
  }

  static mount(
    canvas: HTMLCanvasElement,
    container: HTMLElement,
    minimumDelay: number
  ): RuntimeLoadingScreen {
    canvas.style.opacity = "0";
    canvas.style.transition = "opacity 0.5s ease-in";

    let loading = container.querySelector<Loading>(
      ":scope > jolly-loading"
    );
    if (loading === null) {
      loading = document.createElement("jolly-loading");
      container.append(loading);
    }

    return new RuntimeLoadingScreen(
      canvas,
      loading,
      minimumDelay
    );
  }

  static skip(
    canvas: HTMLCanvasElement
  ): LoadingScreen {
    canvas.style.opacity = "1";

    return kSkippedLoadingScreen;
  }

  async start(): Promise<void> {
    await this.#loading.start();
  }

  progress(
    progress: LoadingProgress,
    asset: AssetRecord | null
  ): void {
    if (asset !== null) {
      this.#loading.showAsset(fileName(asset.path));
    }
    this.#loading.updateProgress(
      progress.completed,
      progress.total
    );
  }

  async complete(
    firstFrame: () => Promise<void>
  ): Promise<void> {
    if (this.#canvas.ownerDocument.visibilityState !== "hidden") {
      this.#loading.showAsset(kCompilingLabel);
      await Promise.race([
        firstFrame(),
        delay(kCompileTimeoutMs)
      ]);
    }
    await this.#shownFor;
    await this.#loading.complete();
    this.#canvas.style.opacity = "1";
  }

  error(
    error: Error
  ): void {
    this.#loading.error(error);
  }
}

function fileName(
  path: AssetPath
): string {
  const name = `${path.name}${path.extension}`;
  try {
    return decodeURIComponent(name);
  }
  catch {
    return name;
  }
}
