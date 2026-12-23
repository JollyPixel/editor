// Import Internal Dependencies
import type { PixelArtCanvasOptions } from "#src/PixelArtCanvas.ts";
import { createCanvas } from "../canvas.ts";
import {
  makeRect,
  readBounds,
  stackedData
} from "./map.ts";

export function createUvCanvas(
  options: PixelArtCanvasOptions = {}
) {
  const created = createCanvas({ defaultMode: "uv", ...options });
  const { uv } = created.manager;
  uv.restore(stackedData("r1", makeRect(0, 0)));
  uv.select("r1");
  created.commands.length = 0;

  return {
    ...created,
    uv,
    bounds: (id = "r1") => readBounds(uv, id),
    handles: () => created.overlay.querySelectorAll("[part='uv-resize-handle']").length
  };
}
