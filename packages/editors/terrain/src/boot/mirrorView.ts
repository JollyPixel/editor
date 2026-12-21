// Import Third-party Dependencies
import { PeerMirror } from "@jolly-pixel/editor.host";
import type { TerrainDocument } from "@jolly-pixel/asset.terrain/client";
import type { Room } from "@jolly-pixel/network/client";

// Import Internal Dependencies
import type { PoiSelection } from "../features/poi/model/PoiSelection.ts";
import type { MaterialSelection } from "../state/MaterialSelection.ts";
import {
  BRUSH_TOOLS,
  type BrushTool,
  type SculptSettings
} from "../state/SculptSettings.ts";

export interface TerrainViewState {
  tool: BrushTool;
  size: number;
  material: string | null;
  pointOfInterest: string | null;
}

export interface MirrorViewOptions {
  room: Room;
  document: Pick<TerrainDocument, "subscribe">;
  sculpt: SculptSettings;
  selection: MaterialSelection;
  pointsOfInterest: PoiSelection;
}

export function mirrorView(
  options: MirrorViewOptions
): () => void {
  const { room, document, sculpt, selection, pointsOfInterest } = options;

  function show(
    state: TerrainViewState
  ): void {
    if (state.material !== null) {
      selection.select(state.material);
    }
    pointsOfInterest.select(state.pointOfInterest);
  }

  const mirror = new PeerMirror<TerrainViewState>({
    room,
    decode: (value) => {
      if (typeof value !== "object" || value === null) {
        return undefined;
      }

      const material: unknown = Reflect.get(value, "material");
      const size: unknown = Reflect.get(value, "size");
      const pointOfInterest: unknown = Reflect.get(value, "pointOfInterest");
      const tool = BRUSH_TOOLS.find((name) => name === Reflect.get(value, "tool"));

      return tool === undefined || typeof size !== "number" ?
        undefined :
        {
          tool,
          size,
          material: typeof material === "string" ? material : null,
          pointOfInterest: typeof pointOfInterest === "string" ? pointOfInterest : null
        };
    },
    local: {
      read: () => {
        return {
          tool: sculpt.options.tool,
          size: sculpt.options.size,
          material: selection.selected,
          pointOfInterest: pointsOfInterest.selected
        };
      },
      subscribe: (listener) => {
        const unsubscribe = [
          sculpt.subscribe("change", listener),
          selection.subscribe("change", listener),
          pointsOfInterest.subscribe("change", listener)
        ];

        return () => {
          for (const release of unsubscribe) {
            release();
          }
        };
      }
    },
    adopt: (state) => {
      sculpt.preview({
        tool: state.tool,
        size: state.size
      });
      show(state);
    },
    release: (own) => {
      sculpt.update({
        tool: own.tool,
        size: own.size
      });
      show(own);
    },
    arrivals: (listener) => {
      const unsubscribe = [
        document.subscribe("change", listener),
        document.subscribe("reset", listener)
      ];

      return () => {
        for (const release of unsubscribe) {
          release();
        }
      };
    }
  });

  return () => mirror.dispose();
}
