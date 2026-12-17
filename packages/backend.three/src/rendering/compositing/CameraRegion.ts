// Import Third-party Dependencies
import type * as THREE from "three/webgpu";
import { Systems } from "@jolly-pixel/ecs";

export type RegionRenderer = Pick<
  THREE.WebGPURenderer,
  "setViewport" | "setScissor" | "setScissorTest"
>;

export class CameraRegion {
  readonly #fullscreen: boolean;
  readonly #placed: Readonly<Systems.PixelRect>;
  readonly #visible: Readonly<Systems.PixelRect>;

  constructor(
    viewport: Systems.Viewport | null,
    canvas: Systems.CanvasDimensions
  ) {
    const { x, y, width, height } = (viewport ?? Systems.Viewport.full)
      .pixels(canvas);
    const bottom = canvas.height - y;
    const top = bottom - height;
    const visibleTop = Math.max(top, 0);

    this.#fullscreen = viewport === null;
    this.#placed = {
      x,
      y: top,
      width,
      height
    };
    this.#visible = {
      x,
      y: visibleTop,
      width: Math.min(width, canvas.width - x),
      height: bottom - visibleTop
    };
  }

  contains(
    other: CameraRegion
  ): boolean {
    const outer = this.#visible;
    const inner = other.#visible;

    return outer.x <= inner.x &&
      outer.y <= inner.y &&
      outer.x + outer.width >= inner.x + inner.width &&
      outer.y + outer.height >= inner.y + inner.height;
  }

  applyTo(
    renderer: RegionRenderer
  ): void {
    const placed = this.#placed;
    renderer.setViewport(placed.x, placed.y, placed.width, placed.height);

    if (!this.#fullscreen) {
      const visible = this.#visible;
      renderer.setScissor(visible.x, visible.y, visible.width, visible.height);
    }
    renderer.setScissorTest(!this.#fullscreen);
  }
}
