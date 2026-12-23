// Import Internal Dependencies
import {
  Viewport,
  type ViewportOptions
} from "#src/rendering/Viewport.ts";

export function createViewport(
  texture: [number, number],
  canvas: [number, number],
  options: Omit<ViewportOptions, "textureSize"> = {}
) {
  const viewport = new Viewport({
    textureSize: { x: texture[0], y: texture[1] },
    ...options
  });
  viewport.updateCanvasSize(...canvas);
  viewport.centerTexture();
  let changes = 0;
  let animations = 0;
  viewport.on("changed", () => changes++);
  viewport.on("animating", () => animations++);

  return {
    viewport,
    camera: () => [viewport.camera.x, viewport.camera.y],
    changes: () => changes,
    animations: () => animations
  };
}
