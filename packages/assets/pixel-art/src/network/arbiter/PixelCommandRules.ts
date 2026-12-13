// Import Third-party Dependencies
import type * as network from "@jolly-pixel/network";
import {
  isUVGeometry,
  isUVRegionData,
  NormalMapConfig,
  SavedUVNet,
  type PixelDocumentState
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import type { PixelWireCommand } from "../protocol/types.ts";
import {
  narrowPixelCommand,
  normalMapKeys,
  paletteKey,
  pixelKey,
  uvNetKey,
  uvRegionKeys,
  uvWriteKeys
} from "../protocol/PixelCommandKeys.ts";
import {
  selectEditPixels,
  strokePositions
} from "../protocol/PixelWireCodec.ts";

export const PIXEL_COMMAND_RULES: network.KeyedCommandArbiterOptions<
  PixelWireCommand,
  PixelDocumentState
> = {
  accepts(state, command) {
    switch (command.action) {
      case "stroke":
        return strokePositions(command.metadata).length > 0;
      case "select-edit": {
        const { positions, colors } = selectEditPixels(command.metadata);

        return positions.length > 0 && positions.length === colors.length;
      }
      case "uv-region-created":
      case "uv-region-state-changed":
        return isUVRegionData(command.metadata.region);
      case "uv-region-rotated":
      case "uv-region-mirrored": {
        const orientation = command.metadata;

        return orientation.face === null ?
          isUVRegionData(orientation.region) && orientation.region.id === orientation.id :
          isUVGeometry(orientation.geometry);
      }
      case "resized":
      case "texture-replaced":
        return state.buffer.acceptsSize(command.metadata.size);
      case "normal-map-toggled": {
        const { config } = command.metadata;

        return config === null || NormalMapConfig.parse(config) !== null;
      }
      case "uv-net-saved":
        return SavedUVNet.parse(command.metadata.net) !== null;
      case "palette-color-changed":
        return command.metadata.index < state.palette.size;
      default:
        return true;
    }
  },
  writes(command, state) {
    switch (command.action) {
      case "stroke":
        return {
          scope: "pixels",
          keys: strokePositions(command.metadata).map(pixelKey)
        };
      case "select-edit":
        return {
          scope: "pixels",
          keys: selectEditPixels(command.metadata).positions.map(pixelKey)
        };
      case "global-fill":
        return {
          scope: "pixels",
          keys: state?.buffer.findPositions(command.metadata.fromColor).map(pixelKey) ?? []
        };
      case "resized":
      case "texture-replaced":
        return {
          scope: "pixels",
          reset: true
        };
      case "uv-region-created":
        return {
          scope: "uv",
          keys: []
        };
      case "uv-region-deleted": {
        const { id } = command.metadata;

        return {
          scope: "uv",
          keys: uvRegionKeys(id, state?.uv.get(id)?.slots)
        };
      }
      case "uv-region-moved":
      case "uv-region-rotated":
      case "uv-region-mirrored":
      case "uv-region-state-changed":
        return {
          scope: "uv",
          keys: uvWriteKeys(command)
        };
      case "palette-color-changed":
        return {
          scope: "palette",
          keys: [paletteKey(command.metadata.index)]
        };
      case "palette-replaced":
        return {
          scope: "palette",
          reset: true
        };
      case "uv-net-saved":
      case "uv-net-deleted":
      case "uv-net-default-changed":
        return {
          scope: "uv-nets",
          keys: [uvNetKey(command)]
        };
      case "normal-map-toggled":
        return {
          scope: "normal-map",
          reset: true
        };
      case "normal-map-defaults-patched":
      case "normal-map-zone-set":
      case "normal-map-zone-deleted":
        return {
          scope: "normal-map",
          keys: normalMapKeys(command)
        };
    }
  },
  narrow: narrowPixelCommand
};
