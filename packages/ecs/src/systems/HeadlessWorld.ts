// Import Third-party Dependencies
import {
  AssetCatalog,
  AssetCoordinator,
  AssetLoaderRegistry
} from "@jolly-pixel/asset";
import { Input } from "@jolly-pixel/controls";

// Import Internal Dependencies
import {
  World,
  type WorldDefaultContext,
  type WorldOptions
} from "./World.ts";
import type { Renderer } from "./rendering/Renderer.ts";
import { HeadlessRenderer } from "./rendering/HeadlessRenderer.ts";
import { HeadlessSceneGraph } from "./scene/HeadlessSceneGraph.ts";

// CONSTANTS
const kEventTarget = {
  addEventListener: () => undefined,
  removeEventListener: () => undefined
};
const kCanvas = {
  ...kEventTarget,
  clientWidth: 0,
  clientHeight: 0,
  style: {
    cursor: ""
  },
  focus: () => undefined,
  requestFullscreen: () => undefined,
  requestPointerLock: () => Promise.resolve()
};

export interface HeadlessWorldOptions<
  TContext = WorldDefaultContext
> extends Partial<WorldOptions<TContext>> {
  /**
   * @default a `HeadlessRenderer`
   */
  renderer?: Renderer<any>;
}

export class HeadlessWorld<
  TContext = WorldDefaultContext
> extends World<any, TContext> {
  constructor(
    options: HeadlessWorldOptions<TContext> = {}
  ) {
    const {
      renderer = new HeadlessRenderer(kCanvas as unknown as HTMLCanvasElement),
      graph = new HeadlessSceneGraph(),
      input = new Input(kCanvas, {
        windowAdapter: {
          ...kEventTarget,
          navigator: {
            pollGamepads: () => [],
            vibrate: () => false
          }
        },
        documentAdapter: {
          ...kEventTarget,
          exitFullscreen: () => undefined,
          exitPointerLock: () => undefined
        }
      }),
      assetCoordinator = new AssetCoordinator({
        catalog: new AssetCatalog([]),
        loaders: new AssetLoaderRegistry()
      }),
      ...rest
    } = options;

    super(renderer, {
      ...rest,
      graph,
      input,
      assetCoordinator
    });
  }
}
