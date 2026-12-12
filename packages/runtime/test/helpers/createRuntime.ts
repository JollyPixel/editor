// Import Third-party Dependencies
import {
  AssetCatalog,
  AssetCoordinator,
  AssetLoaderRegistry
} from "@jolly-pixel/asset";
import { ManualFrameSource } from "@jolly-pixel/loop";

// Import Internal Dependencies
import { RuntimeCore } from "../../src/RuntimeCore.ts";
import type { FrameRate } from "../../src/loop/FrameRate.ts";
import type {
  RuntimeBackend,
  RuntimeWorld
} from "../../src/contract/RuntimeBackend.ts";
import type { RuntimeLogger } from "../../src/contract/RuntimeLogger.ts";

// CONSTANTS
export const FRAME_MS = 1000 / 60;

export interface CreateRuntimeOptions {
  loadScene?: () => Promise<void>;
  logger?: RuntimeLogger;
  frameRate?: FrameRate;
  compiles?: FakeCompiles;
  gpuTime?: () => number | null;
  bootCapture?: boolean;
}

export class FakeCompiles {
  pending = 0;

  #settled = Promise.withResolvers<void>();

  begin(): void {
    this.pending = 1;
  }

  finish(): void {
    this.pending = 0;
    this.#settled.resolve();
  }

  settled(): Promise<void> {
    return this.#settled.promise;
  }
}

export function createRuntime(
  options: CreateRuntimeOptions = {}
) {
  const canvas = document.createElement("canvas");
  document.body.appendChild(canvas);
  const source = new ManualFrameSource();
  const compiles = options.compiles ?? new FakeCompiles();
  const backend: RuntimeBackend<RuntimeWorld, string> = {
    world: createWorld(),
    frameSource: source,
    metrics: { metrics: [] },
    adaptPixelRatio: () => undefined,
    loadScene: options.loadScene ?? (() => Promise.resolve()),
    get pendingCompiles() {
      return compiles.pending;
    },
    get gpuTime() {
      return options.gpuTime?.() ?? null;
    },
    compiled: () => compiles.settled(),
    start: () => undefined,
    stop: () => undefined,
    dispose: () => undefined
  };
  const runtime = new RuntimeCore(canvas, backend, {
    logger: options.logger,
    frameRate: options.frameRate,
    bootCapture: options.bootCapture
  });

  return {
    runtime,
    source,
    dispose(): void {
      runtime.dispose();
      canvas.remove();
    }
  };
}

function createWorld(): RuntimeWorld {
  const invalidated = new Set<() => void>();
  const updated = new Set<() => void>();

  return {
    animating: false,
    input: {
      wasActive: false,
      keyboard: {
        on: () => undefined,
        off: () => undefined
      },
      gamepad: {
        connectedGamepads: 0,
        wasActive: false,
        sample: () => undefined
      }
    },
    assetCoordinator: new AssetCoordinator({
      catalog: new AssetCatalog([]),
      loaders: new AssetLoaderRegistry()
    }),
    tick() {
      const handlers = [...updated];
      updated.clear();
      for (const handler of handlers) {
        handler();
      }

      return false;
    },
    invalidate() {
      for (const handler of invalidated) {
        handler();
      }
    },
    on(_type, handler) {
      invalidated.add(handler);
    },
    once(_type, handler) {
      updated.add(handler);
    }
  };
}
