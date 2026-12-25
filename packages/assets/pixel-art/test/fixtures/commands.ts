// Import Third-party Dependencies
import type { NetworkCommandHeader } from "@jolly-pixel/network";
import {
  PixelBuffer,
  PixelDocumentState,
  UVRegion,
  type PixelDocument,
  type RGBA8,
  type SelectionRect,
  type UVRegionData,
  type Vec2
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import type {
  PixelNetworkCommand,
  PixelWireCommand
} from "#src/network/protocol/types.ts";
import { packPixelEvent } from "#src/network/protocol/PixelWireCodec.ts";

export type PixelCommandAction = PixelNetworkCommand["action"];
export type PixelCommandOf<TAction extends PixelCommandAction> = Extract<
  PixelNetworkCommand,
  { action: TAction; }
>;

// CONSTANTS
export const RED: RGBA8 = {
  r: 255,
  g: 0,
  b: 0,
  a: 255
};
export const BLUE: RGBA8 = {
  r: 0,
  g: 0,
  b: 255,
  a: 255
};
const kDefaultHeader: NetworkCommandHeader = {
  clientId: "client-A",
  seq: 1,
  timestamp: 1000
};
const kRegionRect: SelectionRect = {
  x: 0,
  y: 0,
  width: 2,
  height: 2
};

export function command<TAction extends PixelCommandAction>(
  action: TAction,
  metadata: PixelCommandOf<TAction>["metadata"],
  header: Partial<NetworkCommandHeader> = {}
): PixelCommandOf<TAction> {
  return {
    ...kDefaultHeader,
    ...header,
    action,
    metadata
  } as PixelCommandOf<TAction>;
}

export function packed(
  pixelCommand: PixelNetworkCommand
): PixelWireCommand {
  return {
    ...pixelCommand,
    ...packPixelEvent(pixelCommand)
  };
}

export function wholeCanvasCommands(): PixelNetworkCommand[] {
  return [
    command("resized", { size: { x: 1, y: 1 } }),
    command("texture-replaced", { size: { x: 1, y: 1 }, pixels: new Uint8Array() }),
    command("global-fill", { fromColor: gray(0), toColor: gray(1) })
  ];
}

export function gray(
  level: number
): RGBA8 {
  return {
    r: level,
    g: level,
    b: level,
    a: 255
  };
}

export function stackedRegion(
  id: string,
  rect: SelectionRect = kRegionRect
): UVRegionData {
  return {
    state: "stacked",
    id,
    rect,
    color: "#f00"
  };
}

export function freeRegion(
  id: string
): UVRegionData {
  return new UVRegion(stackedRegion(id)).free().toJSON();
}

export function pixelState(
  size: Vec2 = { x: 8, y: 8 }
): PixelDocumentState {
  return new PixelDocumentState({
    buffer: new PixelBuffer({
      size,
      maxSize: 8
    })
  });
}

export function documentContent(
  document: PixelDocument | PixelDocumentState
): object {
  return {
    size: document.buffer.size(),
    pixels: document.buffer.pixels().slice(),
    uvRegions: Array.from(document.uv, (region) => region.toJSON()),
    normalMap: document.normalMap?.toJSON(),
    palette: document.palette.toJSON(),
    uvNets: document.uvNets.toJSON()
  };
}
