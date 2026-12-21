// Import Third-party Dependencies
import {
  PresenceChannel,
  type Room
} from "@jolly-pixel/network/client";

// Import Internal Dependencies
import {
  OPEN_ASSETS_KEY,
  openAssetsSchema,
  type OpenAssets
} from "./openAssets.ts";

export function openAssetsChannel(
  room: Room
): PresenceChannel<OpenAssets> {
  return new PresenceChannel(room, {
    key: OPEN_ASSETS_KEY,
    decode: openAssetsSchema,
    equals: (left, right) => left.focused === right.focused &&
      left.place === right.place &&
      left.section === right.section &&
      left.activeAt === right.activeAt &&
      left.watching === right.watching &&
      left.dismissed?.join() === right.dismissed?.join() &&
      left.open.length === right.open.length &&
      left.open.every((assetId, index) => assetId === right.open[index])
  });
}
