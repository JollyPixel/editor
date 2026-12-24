// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { KeyedCommandArbiter } from "@jolly-pixel/network";
import { NormalMapConfig } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { PIXEL_COMMAND_RULES } from "#src/network/arbiter/PixelCommandRules.ts";
import type { PixelWireCommand } from "#src/network/protocol/types.ts";
import {
  command,
  freeRegion,
  gray,
  packed,
  pixelState,
  RED
} from "../../fixtures/commands.ts";

// CONSTANTS
const kRect = { x: 0, y: 0, width: 1, height: 1 };
const kCaps = { id: "caps", name: "Caps", rows: [[["top", "bottom"]]] };
const kZoneOff = { regionId: "r1", settings: "off" } as const;
const kStroke = command("stroke", { color: gray(9), positions: [{ x: 0, y: 0 }] });
const kTwoPixels = [{ x: 0, y: 0 }, { x: 1, y: 1 }];
const kDerivedSlots = {
  id: "block-1",
  color: "#fff",
  state: "free",
  faces: { top: kRect, "top.1": kRect }
} as const;

function moved(
  id: string,
  face: string | null = null
): PixelWireCommand {
  return command("uv-region-moved", { id, face, rect: kRect });
}

function paletteColor(
  index: number
): PixelWireCommand {
  return command("palette-color-changed", { index, color: RED });
}

function setup() {
  const state = pixelState({ x: 4, y: 4 });
  state.uv.restore(kDerivedSlots);
  const arbiter = new KeyedCommandArbiter(PIXEL_COMMAND_RULES);

  return {
    arbiter,
    state,
    admitted: (sent: PixelWireCommand) => arbiter.admit(state, sent)?.command ?? null
  };
}

describe("PIXEL_COMMAND_RULES", () => {
  const lost: [newer: PixelWireCommand, older: PixelWireCommand][] = [
    [kStroke, kStroke],
    [kStroke, command("select-edit", { positions: [{ x: 0, y: 0 }], colors: [gray(1)] })],
    [command("select-edit", { positions: [{ x: 0, y: 0 }], colors: [gray(1)] }), packed(kStroke)],
    [
      command("global-fill", { fromColor: gray(255), toColor: gray(9) }),
      command("stroke", { color: gray(1), positions: [{ x: 3, y: 3 }] })
    ],
    [command("texture-replaced", { size: { x: 4, y: 4 }, pixels: new Uint8Array() }), kStroke],
    [command("resized", { size: { x: 4, y: 4 } }), kStroke],
    [moved("r1"), moved("r1")],
    [moved("r1"), command("uv-region-deleted", { id: "r1" })],
    [command("uv-region-deleted", { id: "r1" }), moved("r1")],
    [moved("block-1", "top.1"), command("uv-region-deleted", { id: "block-1" })],
    [command("uv-region-state-changed", { region: freeRegion("r1") }), moved("r1", "left")],
    [command("uv-region-state-changed", { region: kDerivedSlots }), moved("block-1", "top.1")],
    [
      command("uv-region-rotated", { id: "r1", face: "top", geometry: { ...kRect, rotation: 1 } }),
      moved("r1", "top")
    ],
    [command("uv-region-mirrored", { id: "r1", face: null, region: freeRegion("r1") }), moved("r1", "left")],
    [paletteColor(3), paletteColor(3)],
    [command("palette-replaced", { colors: [RED, gray(1)] }), paletteColor(0)],
    [command("uv-net-saved", { net: kCaps }), command("uv-net-deleted", { id: "caps" })],
    [command("uv-net-default-changed", { id: "caps" }), command("uv-net-default-changed", { id: null })],
    [
      command("normal-map-defaults-patched", { patch: { strength: 6 } }),
      command("normal-map-defaults-patched", { patch: { strength: 3 } })
    ],
    [
      command("normal-map-zone-set", { zone: kZoneOff, index: 0 }),
      command("normal-map-zone-deleted", { regionId: "r1" })
    ],
    [
      command("normal-map-toggled", { config: null }),
      command("normal-map-defaults-patched", { patch: { strength: 3 } })
    ]
  ];
  for (const [newer, older] of lost) {
    test(`a ${newer.action} beats an older ${older.action} from a peer, live or replayed`, () => {
      const { arbiter, state, admitted } = setup();
      const admission = arbiter.admit(state, { ...newer, clientId: "B", timestamp: 900 });
      assert.ok(admission);
      admission.commit(5);

      assert.equal(admitted({ ...older, clientId: "A", timestamp: 500, basis: 4 }), null);
      assert.ok(admitted({ ...older, clientId: "A", timestamp: 1000 }));
      assert.ok(admitted({ ...older, clientId: "B", timestamp: 100 }), "its own author is never stale");

      if (newer.action !== "global-fill" && newer.action !== "uv-region-deleted") {
        const restarted = setup();
        restarted.arbiter.restore({ ...newer, clientId: "B", timestamp: 900 }, 5);
        assert.equal(restarted.admitted({ ...older, clientId: "A", timestamp: 500, basis: 4 }), null);
      }
    });
  }

  test("an older command on something else is admitted unchanged", () => {
    const unrelated: [newer: PixelWireCommand, older: PixelWireCommand][] = [
      [kStroke, command("stroke", { color: gray(1), positions: [{ x: 1, y: 1 }] })],
      [moved("r1"), moved("r2")],
      [moved("r1", "top"), moved("r1", "bottom")],
      [
        command("uv-region-rotated", { id: "r1", face: "top", geometry: { ...kRect, rotation: 1 } }),
        moved("r1", "left")
      ],
      [moved("r1"), command("uv-region-created", { region: freeRegion("r1") })],
      [paletteColor(3), paletteColor(4)],
      [command("uv-net-saved", { net: kCaps }), command("uv-net-saved", { net: { ...kCaps, id: "sides" } })],
      [
        command("normal-map-defaults-patched", { patch: { strength: 6 } }),
        command("normal-map-defaults-patched", { patch: { invert: true } })
      ]
    ];
    for (const [newer, older] of unrelated) {
      const { arbiter, state, admitted } = setup();
      arbiter.admit(state, { ...newer, clientId: "B", timestamp: 900 })?.commit(5);
      const sent = { ...older, clientId: "A", timestamp: 500, basis: 4 };
      assert.equal(admitted(sent), sent, JSON.stringify(older));
    }
  });

  test("a stroke and a select-edit are narrowed to the positions that won, packed", () => {
    const { arbiter, state, admitted } = setup();
    arbiter.admit(state, { ...kStroke, clientId: "B", timestamp: 900 })?.commit();
    const header = { clientId: "A", timestamp: 500 };

    assert.deepEqual(
      admitted(command("stroke", { color: gray(1), positions: kTwoPixels }, header)),
      packed(command("stroke", { color: gray(1), positions: [{ x: 1, y: 1 }] }, header))
    );
    assert.deepEqual(
      admitted(command("select-edit", { positions: kTwoPixels, colors: [gray(1), gray(2)] }, header)),
      packed(command("select-edit", { positions: [{ x: 1, y: 1 }], colors: [gray(2)] }, header))
    );
  });

  test("refuses a command the state cannot apply, and accepts its valid form", () => {
    const { admitted, state } = setup();
    const before = state.buffer.pixels().slice();
    const activeWithoutGeometry = { ...freeRegion("r1"), activeFaces: ["top", "top.1"] };
    const zones = NormalMapConfig.create().toJSON();
    zones.zones = [kZoneOff, kZoneOff];
    const wire = { clientId: "A", seq: 1, timestamp: 1 };
    const refused: PixelWireCommand[] = [
      command("stroke", { color: gray(1), positions: [] }),
      command("select-edit", { positions: [], colors: [] }),
      command("select-edit", { positions: [{ x: 0, y: 0 }], colors: [] }),
      { ...wire, action: "select-edit", metadata: { xy: [0, 0, 1, 0], rgba: [1, 1, 1, 255] } },
      command("resized", { size: { x: 99, y: 4 } }),
      command("texture-replaced", { size: { x: 0, y: 4 }, pixels: new Uint8Array() }),
      command("uv-region-created", { region: activeWithoutGeometry }),
      command("uv-region-state-changed", { region: activeWithoutGeometry }),
      command("uv-region-created", {
        region: {
          ...kDerivedSlots,
          faces: {
            right: {
              shape: "compound",
              rect: kRect,
              parts: [{ x: 0.75, y: 0, width: 0.5, height: 1 }]
            }
          }
        }
      }),
      command("uv-region-rotated", { id: "r1", face: "top", geometry: { ...kRect, width: 0 } }),
      command("uv-region-rotated", { id: "r2", face: null, region: freeRegion("r1") }),
      command("uv-region-mirrored", { id: "r1", face: null, region: activeWithoutGeometry }),
      command("normal-map-toggled", { config: zones }),
      command("uv-net-saved", { net: { ...kCaps, rows: [[["top"], ["top"]]] } }),
      paletteColor(state.palette.size)
    ];
    for (const sent of refused) {
      assert.equal(admitted(sent), null, JSON.stringify(sent));
    }

    for (const sent of [
      kStroke,
      command("resized", { size: { x: 8, y: 8 } }),
      command("uv-region-created", { region: freeRegion("r1") }),
      command("normal-map-toggled", { config: NormalMapConfig.create().toJSON() }),
      paletteColor(state.palette.size - 1)
    ]) {
      assert.equal(admitted(sent), sent, sent.action);
    }
    assert.deepEqual(state.buffer.pixels(), before);
  });
});
