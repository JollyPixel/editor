// Import Third-party Dependencies
import { FakeRoom } from "@jolly-pixel/network/testing";
import type { VoxelWorldJSON } from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import type {
  VoxelMapNetworkCommand,
  VoxelMapServerMessage
} from "#src/network/voxelMap/types.ts";

export class MockRoom extends FakeRoom<VoxelMapNetworkCommand, VoxelMapServerMessage> {
  simulateCommand(
    command: VoxelMapNetworkCommand
  ): void {
    this.receive({
      type: "command",
      data: command
    });
  }

  simulateSnapshot(
    snapshot: VoxelWorldJSON
  ): void {
    this.receive({
      type: "snapshot",
      data: snapshot
    });
  }
}

export function createMockRoom(
  clientId = "client-A"
): MockRoom {
  return new MockRoom({
    id: "test-room",
    clientId
  });
}
