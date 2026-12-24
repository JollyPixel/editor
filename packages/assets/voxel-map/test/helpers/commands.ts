// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { MessageParser, type MessageProtocol } from "@jolly-pixel/network";
import {
  isVoxelTemplateCommand,
  VOXEL_WORLD_VERSION,
  VoxelWorld,
  type VoxelTemplateCommand,
  type VoxelWorldCommand,
  type VoxelWorldJSON
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import type {
  VoxelMapNetworkCommand,
  VoxelWorldReplaceCommand
} from "#src/network/voxelMap/types.ts";
import { flatPatch } from "./voxelPatch.ts";

// CONSTANTS
export const ORIGIN = { x: 0, y: 0, z: 0 };
export const HEADER = {
  clientId: "client-A",
  seq: 1,
  timestamp: 1000
};
export const EMPTY_WORLD: VoxelWorldJSON = {
  version: VOXEL_WORLD_VERSION,
  chunkSize: 16,
  blocksets: [],
  layers: []
};

export type Header = typeof HEADER & { basis?: number; };

export function mapCommand(
  command: VoxelWorldCommand | VoxelWorldReplaceCommand,
  header: Partial<Header> = {}
): VoxelMapNetworkCommand {
  return {
    ...HEADER,
    ...header,
    ...command
  };
}

export function patchCommand(
  cells: readonly number[],
  header: Partial<Header> = {},
  layerId = "Ground",
  partners: readonly number[] = []
): VoxelMapNetworkCommand {
  return mapCommand({
    action: "voxels-patched",
    layerId,
    metadata: flatPatch(cells, partners)
  }, header);
}

export function templateCommands(): VoxelTemplateCommand[] {
  const world = new VoxelWorld(16);
  world.addLayer("Ground");
  world.patchVoxels("Ground", flatPatch([0, 0, 0, 1, 0, 1, 0, 0, 2, 1]));
  const commands: VoxelTemplateCommand[] = [];
  world.on("command", (command) => {
    if (isVoxelTemplateCommand(command)) {
      commands.push(command);
    }
  });

  world.templates.createFromLayer("Ground", { name: "Pair", id: "pair" });
  world.templates.update("pair", { name: "Twin", pivot: ORIGIN });
  world.templates.remove("pair");

  return commands;
}

export function assertVerdicts(
  protocol: MessageProtocol,
  accepted: readonly object[],
  rejected: readonly object[]
): void {
  const parser = new MessageParser(protocol);
  for (const [payloads, verdict] of [[accepted, true], [rejected, false]] as const) {
    for (const payload of payloads) {
      assert.equal(parser.parse({ ...HEADER, ...payload }).ok, verdict, JSON.stringify(payload));
    }
  }
}
