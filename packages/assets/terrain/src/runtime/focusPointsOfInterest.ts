// Import Third-party Dependencies
import type { TerrainView } from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import { isPoiCommand } from "../model/command/poiCommands.ts";
import type { TerrainDocument } from "../model/TerrainDocument.ts";

export function focusPointsOfInterest(
  document: Pick<TerrainDocument, "pointsOfInterest" | "subscribe">,
  view: Pick<TerrainView, "focusOn">
): () => void {
  function focus(): void {
    view.focusOn(document.pointsOfInterest.pointsOfInterest());
  }
  focus();
  const stopChange = document.subscribe("change", ({ command }) => {
    if (isPoiCommand(command)) {
      focus();
    }
  });
  const stopReset = document.subscribe("reset", focus);

  return () => {
    stopChange();
    stopReset();
  };
}
