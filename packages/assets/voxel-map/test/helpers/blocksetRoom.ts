// Import Third-party Dependencies
import { FakeRoom } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import type {
  BlocksetNetworkCommand,
  BlocksetServerMessage,
  BlocksetSnapshot
} from "#src/network/blockset/types.ts";

export class MockBlocksetRoom extends FakeRoom<BlocksetNetworkCommand, BlocksetServerMessage> {
  simulateCommand(
    command: BlocksetNetworkCommand
  ): void {
    this.receive({
      type: "command",
      data: command
    });
  }

  simulateSnapshot(
    snapshot: BlocksetSnapshot
  ): void {
    this.receive({
      type: "snapshot",
      data: snapshot
    });
  }
}

export function createMockBlocksetRoom(
  clientId = "client-A"
): MockBlocksetRoom {
  return new MockBlocksetRoom({
    id: "blockset-room",
    clientId
  });
}
