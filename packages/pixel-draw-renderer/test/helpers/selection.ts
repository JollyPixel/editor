// Import Internal Dependencies
import type { PixelArtCanvasOptions } from "#src/PixelArtCanvas.ts";
import { createCanvas } from "./canvas.ts";

export function createSelectCanvas(
  options: PixelArtCanvasOptions = {}
) {
  const created = createCanvas({
    defaultMode: "select",
    clipboard: null,
    ...options
  });
  const { manager, overlay } = created;
  const events: unknown[] = [];
  manager.selectionEvents.on("selection-progress", (event) => events.push(event));
  manager.selectionEvents.on("selection-committed", () => events.push("committed"));
  manager.selectionEvents.on("selection-idle", () => events.push("idle"));
  manager.selectionEvents.on(
    "selection-state-changed",
    ({ hasSelection, isFloating }) => events.push({ hasSelection, isFloating })
  );

  return {
    ...created,
    events,
    outline(): number[] | null {
      const path = overlay.querySelector("[data-overlay=selection][visibility=visible]");
      if (path === null) {
        return null;
      }
      const values = (path.getAttribute("d")?.match(/-?[\d.]+/g) ?? []).map(Number);
      const { camera, zoom } = manager;
      const [x, y, right, , , bottom] = values;

      return [
        (x - camera.x) / zoom.value,
        (y - camera.y) / zoom.value,
        (right - x) / zoom.value,
        (bottom - y) / zoom.value
      ];
    },
    handles(): Element[] {
      return [...overlay.querySelectorAll("[data-overlay=selection-resize-handle][visibility=visible]")];
    }
  };
}
