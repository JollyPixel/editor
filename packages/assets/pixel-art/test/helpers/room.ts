// Import Third-party Dependencies
import { FakeRoom } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import type {
  PixelWireCommand,
  PixelWireSnapshot,
  PixelServerMessage
} from "#src/network/protocol/types.ts";

export class MockRoom extends FakeRoom<PixelWireCommand, PixelServerMessage> {
  declare clientId: string;

  deliverCommand(
    command: PixelWireCommand,
    type: "command" | "correction" = "command"
  ): void {
    this.receive({
      type,
      data: command
    });
  }

  deliverSnapshot(
    snapshot: Partial<PixelWireSnapshot> = {}
  ): void {
    const { size = { x: 1, y: 1 } } = snapshot;
    this.receive({
      type: "snapshot",
      data: {
        size,
        pixels: new Uint8Array(size.x * size.y * 4),
        uvRegions: [],
        ...snapshot
      }
    });
  }

  presents(
    clientId: string,
    patch: Record<string, unknown>
  ): void {
    this.emit("peer-presence", {
      clientId,
      patch
    });
  }
}
