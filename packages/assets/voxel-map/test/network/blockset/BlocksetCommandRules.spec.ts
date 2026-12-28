// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { KeyedCommandArbiter } from "@jolly-pixel/network";
import { PixelBuffer, PixelDocumentState } from "@jolly-pixel/pixel-draw.renderer";
import type { BlocksetDocumentCommand } from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { BLOCKSET_COMMAND_RULES } from "#src/network/blockset/BlocksetCommandRules.ts";
import { blocksetCommandKey } from "#src/network/blockset/BlocksetCommandKeys.ts";
import type { BlocksetNetworkCommand } from "#src/network/blockset/types.ts";
import { makeResolvedBlockDef } from "../../helpers/blocks.ts";
import { HEADER } from "../../helpers/commands.ts";

// CONSTANTS
const kBlack = { r: 0, g: 0, b: 0, a: 255 };
const kWinner = { ...HEADER, clientId: "client-B", timestamp: 2_000 };

function blockDefined(
  id: number,
  header = HEADER
) {
  return {
    ...header,
    action: "block-defined" as const,
    block: makeResolvedBlockDef(id, "cube")
  };
}

function stroke(
  positions: { x: number; y: number; }[],
  header = HEADER
): BlocksetNetworkCommand {
  return {
    ...header,
    action: "stroke",
    metadata: { color: kBlack, positions }
  };
}

function harness() {
  const arbiter = new KeyedCommandArbiter(BLOCKSET_COMMAND_RULES);
  const state = {
    pixels: new PixelDocumentState({ buffer: new PixelBuffer({ size: { x: 4, y: 4 } }) })
  };

  return {
    admitted: (command: BlocksetNetworkCommand) => arbiter.admit(state, command)?.command ?? null,
    commit: (command: BlocksetNetworkCommand) => arbiter.admit(state, command)?.commit()
  };
}

describe("BLOCKSET_COMMAND_RULES", () => {
  test("keys document commands by block, group or tile size", () => {
    const cases: [command: BlocksetDocumentCommand, key: string][] = [
      [blockDefined(4), "block:4"],
      [{ action: "block-moved", blockId: 4, toIndex: 1 }, "block:4"],
      [{ action: "block-removed", blockId: 4 }, "block:4"],
      [{ action: "material-group-defined", group: { id: "gold" } }, "material-group:gold"],
      [{ action: "material-group-removed", groupId: "gold" }, "material-group:gold"],
      [{ action: "material-group-renamed", groupId: "gold", to: "brass" }, "material-group:gold"],
      [{ action: "blend-group-defined", group: { id: "soil" } }, "blend-group:soil"],
      [{ action: "blend-group-removed", groupId: "soil" }, "blend-group:soil"],
      [{ action: "tile-size-updated", tileSize: 16 }, "tile-size"]
    ];
    for (const [command, key] of cases) {
      assert.equal(blocksetCommandKey({ ...HEADER, ...command }), key, command.action);
    }
  });

  test("refuses a block the blockset document could not define", () => {
    const { admitted } = harness();
    const valid = blockDefined(4);

    assert.equal(admitted({ ...valid, block: { ...valid.block, alphaCutoff: 2 } }), null);
    assert.equal(admitted(blockDefined(0x10000)), null);
    assert.equal(admitted(valid), valid);
  });

  test("a stroke is narrowed to the pixels that win, apart from block edits", () => {
    const { admitted, commit } = harness();
    commit(stroke([{ x: 1, y: 0 }], kWinner));
    commit(blockDefined(4, kWinner));

    assert.partialDeepStrictEqual(
      admitted(stroke([{ x: 0, y: 0 }, { x: 1, y: 0 }])),
      { action: "stroke", metadata: { color: kBlack, xy: [0, 0] } }
    );
    assert.equal(admitted(stroke([{ x: 1, y: 0 }])), null);
  });
});
