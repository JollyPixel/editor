// Import Third-party Dependencies
import type {
  JSHandle,
  Locator
} from "@playwright/test";
import type { PixelArtCanvas } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import type { PixelDrawPanel } from "../../../src/index.ts";

export function canvasManager(
  panel: Locator
): Promise<JSHandle<PixelArtCanvas>> {
  return panel.evaluateHandle((element: PixelDrawPanel) => {
    if (element.canvasManager === null) {
      throw new Error("The pixel-art panel has no canvas.");
    }

    return element.canvasManager;
  });
}
