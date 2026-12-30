// Import Node.js Dependencies
import type { TestContext } from "node:test";

// Import Third-party Dependencies
import {
  AssetCatalog,
  AssetCoordinator,
  AssetLoaderRegistry
} from "@jolly-pixel/asset";
import {
  ManualFrameSource,
  type GameLoop
} from "@jolly-pixel/loop";

// Import Internal Dependencies
import {
  RuntimeCore,
  type RuntimeCoreOptions
} from "../../src/RuntimeCore.ts";
import type {
  RuntimeBackend,
  RuntimeWorld
} from "../../src/contract/RuntimeBackend.ts";

// CONSTANTS
export const FRAME_MS = 1000 / 60;
export const MISSED_FRAMES = Array.from(
  { length: 105 },
  (_, index) => (index % 3 === 2 ? 2 : 1) * FRAME_MS
);

class FakeWorld implements RuntimeWorld {
  loop!: GameLoop;
  animating = false;
  exit = false;
  assetCoordinator = new AssetCoordinator({
    catalog: new AssetCatalog([]),
    loaders: new AssetLoaderRegistry()
  });
  readonly keys = new Map<string, (event: KeyboardEvent) => void>();
  readonly input = {
    wasActive: false,
    keyboard: {
      on: (code: string, handler: (event: KeyboardEvent) => void) => this.keys.set(code, handler),
      off: (code: string) => void this.keys.delete(code)
    },
    gamepad: {
      connectedGamepads: 0,
      wasActive: false,
      samples: 0,
      sample(): void {
        this.samples++;
      }
    }
  };

  #invalidated: (() => void)[] = [];
  #updated: (() => void)[] = [];

  tick(): boolean {
    for (const handler of this.#updated.splice(0)) {
      handler();
    }

    return this.exit;
  }

  invalidate(): void {
    for (const handler of this.#invalidated) {
      handler();
    }
  }

  on(_type: "invalidate", handler: () => void): void {
    this.#invalidated.push(handler);
  }

  once(_type: "afterUpdate", handler: () => void): void {
    this.#updated.push(handler);
  }
}

class FakeBackend implements RuntimeBackend<FakeWorld, string> {
  readonly world = new FakeWorld();
  readonly frameSource = new ManualFrameSource();
  readonly metrics = {
    metrics: [{ id: "calls", label: "CALLS", sample: () => 12 }]
  };
  readonly calls: string[] = [];
  readonly pixelRatios: number[] = [];
  pendingCompiles = 0;
  gpuTime: number | null = null;
  loadScene: RuntimeBackend<FakeWorld, string>["loadScene"] = () => Promise.resolve();
  compiled = () => Promise.resolve();
  adaptPixelRatio = (ratio: number) => void this.pixelRatios.push(ratio);
  start = () => void this.calls.push("start");
  stop = () => void this.calls.push("stop");
  dispose = () => void this.calls.push("dispose");
}

export function mount<TElement extends HTMLElement>(
  t: TestContext,
  element: TElement
): TElement {
  document.body.append(element);
  t.after(() => element.remove());

  return element;
}

export function createRuntime(
  t: TestContext,
  options: RuntimeCoreOptions = {}
) {
  const canvas = mount(t, document.createElement("canvas"));
  canvas.tabIndex = -1;
  const backend = new FakeBackend();
  const runtime = new RuntimeCore(canvas, backend, options);
  t.after(() => runtime.dispose());

  return {
    canvas,
    backend,
    runtime,
    world: backend.world,
    source: backend.frameSource
  };
}
