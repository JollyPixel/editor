// Import Internal Dependencies
import { SVG_NS } from "#src/rendering/constants.ts";
import { Viewport } from "#src/rendering/Viewport.ts";
import type {
  BrushHighlight,
  Vec2
} from "#src/types.ts";

export function makeSvg(): SVGElement {
  return document.createElementNS(SVG_NS, "svg");
}

export function makeViewport(
  zoom = 4,
  canvas: Vec2 = { x: 800, y: 600 },
  camera: Vec2 = { x: 0, y: 0 }
): Viewport {
  const viewport = new Viewport({
    textureSize: { x: 64, y: 64 },
    zoom
  });
  viewport.updateCanvasSize(canvas.x, canvas.y);
  viewport.applyPan(camera.x, camera.y);

  return viewport;
}

export function readAttributes(
  element: Element | null,
  ...names: string[]
): (string | null | undefined)[] {
  return names.map((name) => element?.getAttribute(name));
}

export function makeBrush(): BrushHighlight {
  return {
    colorInline: "#FFF",
    colorOutline: "#000"
  };
}
