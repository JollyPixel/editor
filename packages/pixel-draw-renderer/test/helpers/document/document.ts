// Import Internal Dependencies
import type { PixelDocument } from "#src/PixelDocument.ts";
import { HistoryDocument } from "./HistoryDocument.ts";
import type { PixelCommand } from "#src/sync/PixelCommand.ts";
import type { UVRegionData } from "#src/uv/region/UVRegion.ts";

export function createDocument(
  events: PixelCommand[] = [],
  size = 4
): HistoryDocument {
  const doc = new HistoryDocument({
    size: { x: size, y: size }
  });
  doc.on("command", (command) => events.push(command));

  return doc;
}

export function createPeers() {
  const sent: PixelCommand[] = [];
  const echoed: PixelCommand[] = [];
  const local = createDocument(sent);
  const peer = createDocument(echoed);
  local.on("command", (command) => peer.applyRemoteCommand(command));

  return { local, peer, sent, echoed };
}

export function stackedRegion(
  id: string,
  size = 2
): UVRegionData {
  return {
    id,
    state: "stacked",
    rect: { x: 0, y: 0, width: size, height: size },
    color: "#f00"
  };
}

export function pixelAt(
  doc: PixelDocument,
  x: number,
  y: number
): number[] {
  return [...doc.buffer.samplePixel(x, y)];
}
