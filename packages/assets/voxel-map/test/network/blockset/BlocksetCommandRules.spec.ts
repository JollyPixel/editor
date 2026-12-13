// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { KeyedCommandArbiter } from "@jolly-pixel/network";
import {
  PixelBuffer,
  PixelDocumentState
} from "@jolly-pixel/pixel-draw.renderer";
import type { PixelNetworkCommand } from "@jolly-pixel/asset.pixel-art/client";

// Import Internal Dependencies
import {
  BLOCKSET_COMMAND_RULES,
  blocksetCommandKey,
  type BlocksetDocumentNetworkCommand
} from "#src/network/server.ts";
import { makeResolvedBlockDef } from "../../helpers/blocks.ts";

// CONSTANTS
const kHeader = {
  clientId: "client-A",
  seq: 1,
  timestamp: 1000
};
const kBlack = {
  r: 0,
  g: 0,
  b: 0,
  a: 255
};

function harness() {
  return {
    arbiter: new KeyedCommandArbiter(BLOCKSET_COMMAND_RULES),
    state: {
      pixels: new PixelDocumentState({
        buffer: new PixelBuffer({ size: { x: 4, y: 4 } })
      })
    }
  };
}

function blockDefined(
  id: number,
  header: Partial<typeof kHeader> = {}
): BlocksetDocumentNetworkCommand {
  return {
    ...kHeader,
    ...header,
    action: "block-defined",
    block: makeResolvedBlockDef(id, "cube")
  };
}

function stroke(
  positions: { x: number; y: number; }[],
  header: Partial<typeof kHeader> = {}
): PixelNetworkCommand {
  return {
    ...kHeader,
    ...header,
    action: "stroke",
    metadata: {
      color: kBlack,
      positions
    }
  };
}

describe("BlocksetCommandRules", () => {
  test("keys document commands by block, material group or tile size", () => {
    assert.strictEqual(blocksetCommandKey(blockDefined(4)), "block:4");
    assert.strictEqual(
      blocksetCommandKey({
        ...kHeader,
        action: "block-moved",
        blockId: 4,
        toIndex: 1
      }),
      "block:4"
    );
    assert.strictEqual(
      blocksetCommandKey({
        ...kHeader,
        action: "material-group-removed",
        groupId: "gold"
      }),
      "material-group:gold"
    );
    assert.strictEqual(
      blocksetCommandKey({
        ...kHeader,
        action: "material-group-renamed",
        groupId: "gold",
        to: "brass"
      }),
      "material-group:gold"
    );
    assert.strictEqual(
      blocksetCommandKey({
        ...kHeader,
        action: "tile-size-updated",
        tileSize: 16
      }),
      "tile-size"
    );
  });

  test("an older edit of the same block loses, another block passes", () => {
    const { arbiter, state } = harness();

    const admission = arbiter.admit(state, blockDefined(4, { timestamp: 2000 }));
    assert.ok(admission);
    admission.commit();

    assert.strictEqual(
      arbiter.admit(state, blockDefined(4, { clientId: "late", timestamp: 1000 })),
      null
    );
    assert.notStrictEqual(
      arbiter.admit(state, blockDefined(5, { clientId: "late", timestamp: 1000 })),
      null
    );
  });

  test("refuses a block the blockset document could not define", () => {
    const { arbiter, state } = harness();

    assert.strictEqual(
      arbiter.admit(state, {
        ...kHeader,
        action: "block-defined",
        block: {
          ...makeResolvedBlockDef(4, "cube"),
          alphaCutoff: 2
        }
      }),
      null
    );
    assert.strictEqual(arbiter.admit(state, blockDefined(0x10000)), null);
  });

  test("a stroke is narrowed to the pixels that win, apart from block edits", () => {
    const { arbiter, state } = harness();

    const admission = arbiter.admit(state, stroke([{ x: 1, y: 0 }], { timestamp: 2000 }));
    assert.ok(admission);
    admission.commit();
    const definition = arbiter.admit(state, blockDefined(4, { timestamp: 2000 }));
    assert.ok(definition);
    definition.commit();

    const contested = arbiter.admit(state, stroke(
      [{ x: 0, y: 0 }, { x: 1, y: 0 }],
      { clientId: "late", timestamp: 1000 }
    ));

    assert.deepEqual(
      contested?.command.action === "stroke" ?
        contested.command.metadata :
        null,
      { color: kBlack, xy: [0, 0] }
    );
    assert.strictEqual(
      arbiter.admit(state, stroke([{ x: 1, y: 0 }], { clientId: "late", timestamp: 1000 })),
      null
    );
  });
});
