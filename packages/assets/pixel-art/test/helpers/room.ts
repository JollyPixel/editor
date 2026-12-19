// Import Third-party Dependencies
import { FakeRoom } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import type {
  PixelWireCommand,
  PixelWireSnapshot,
  PixelServerMessage
} from "#src/network/protocol/types.ts";

// CONSTANTS
const kEmptySnapshot: PixelWireSnapshot = {
  size: { x: 1, y: 1 },
  pixels: new Uint8Array(),
  uvRegions: []
};

export interface MockRoomOptions {
  clientId?: string;
  onSend?: (command: PixelWireCommand) => void;
}

export class MockRoom extends FakeRoom<PixelWireCommand, PixelServerMessage> {
  declare clientId: string;

  #onSend: ((command: PixelWireCommand) => void) | undefined;

  constructor(
    options: MockRoomOptions = {}
  ) {
    super({
      id: "test-room",
      clientId: options.clientId ?? "local-A"
    });
    this.#onSend = options.onSend;
  }

  override send(
    command: PixelWireCommand
  ): void {
    super.send(command);
    this.#onSend?.(command);
  }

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
    snapshot: PixelWireSnapshot = kEmptySnapshot
  ): void {
    this.receive({
      type: "snapshot",
      data: snapshot
    });
  }
}
