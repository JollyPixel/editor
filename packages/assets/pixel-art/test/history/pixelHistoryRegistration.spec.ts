// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  CommandChange,
  CommandHistory,
  type HistoryScopeState
} from "@jolly-pixel/history";
import {
  ColorPalette,
  NormalMapConfig,
  PixelDocument,
  toPixelDocumentCommand,
  type PixelCommand
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import {
  pixelHistoryKeys,
  registerPixelHistory
} from "#src/history/pixelHistoryRegistration.ts";
import {
  BLUE,
  command,
  freeRegion,
  gray,
  RED,
  stackedRegion
} from "../fixtures/commands.ts";

// CONSTANTS
const kCaps = {
  id: "caps",
  name: "Caps",
  rows: [[["top", "bottom"]]]
};
const kMoved = { x: 1, y: 1, width: 2, height: 2 };
const kTurned = { x: 0, y: 0, width: 2, height: 2, rotation: 1 as const };

class HistoryDocument extends PixelDocument {
  readonly history = new CommandHistory<"pixels">();

  constructor() {
    super({ size: { x: 4, y: 4 } });
    registerPixelHistory(this.history, this, { scope: "pixels" });
  }

  get state(): HistoryScopeState {
    return this.history.state("pixels");
  }

  receive(
    edit: PixelCommand
  ): void {
    this.applyRemoteCommand(edit, "peer");
  }

  refusals(): string[] {
    return this.state.refused.map(({ refused }) => refused.reason);
  }
}

function stroke(
  x: number,
  color = BLUE
): PixelCommand {
  return command("stroke", { color, positions: [{ x, y: 0 }] });
}

describe("pixelHistoryKeys", () => {
  function guardedDocument() {
    const document = new HistoryDocument();
    document.receive(command("uv-region-created", { region: freeRegion("r1") }));
    document.receive(command("normal-map-toggled", { config: NormalMapConfig.create().toJSON() }));
    document.receive(command("uv-net-saved", { net: kCaps }));

    return {
      document,
      keys: pixelHistoryKeys(document)
    };
  }

  const palette = command("palette-color-changed", { index: 2, color: RED });
  const cases: [guarded: PixelCommand, edit: PixelCommand, unrelated: PixelCommand][] = [
    [stroke(1), stroke(1), stroke(2)],
    [command("select-edit", { positions: [{ x: 1, y: 0 }], colors: [RED] }), stroke(1), stroke(2)],
    [command("global-fill", { fromColor: RED, toColor: BLUE }), stroke(3), palette],
    [command("resized", { size: { x: 2, y: 2 } }), stroke(3), palette],
    [
      command("texture-replaced", { size: { x: 1, y: 1 }, pixels: new Uint8Array(4) }),
      command("resized", { size: { x: 2, y: 2 } }),
      palette
    ],
    [palette, palette, command("palette-color-changed", { index: 3, color: RED })],
    [
      command("palette-replaced", { colors: [RED] }),
      command("palette-replaced", { colors: [BLUE, RED] }),
      stroke(1)
    ],
    [
      command("uv-region-created", { region: stackedRegion("r2") }),
      command("uv-region-created", { region: stackedRegion("r2") }),
      command("uv-region-deleted", { id: "r1" })
    ],
    [
      command("uv-region-deleted", { id: "r1" }),
      command("uv-region-moved", { id: "r1", face: "left", rect: kMoved }),
      command("uv-region-created", { region: stackedRegion("r2") })
    ],
    [
      command("uv-region-moved", { id: "r1", face: "top", rect: kMoved }),
      command("uv-region-rotated", { id: "r1", face: "top", geometry: kTurned }),
      command("uv-region-moved", { id: "r1", face: "left", rect: kMoved })
    ],
    [
      command("uv-region-mirrored", { id: "r1", face: null, region: freeRegion("r1") }),
      command("uv-region-moved", { id: "r1", face: "left", rect: kMoved }),
      command("uv-region-created", { region: stackedRegion("r2") })
    ],
    [
      command("uv-net-deleted", { id: "caps" }),
      command("uv-net-saved", { net: { ...kCaps, name: "Peer" } }),
      command("uv-net-saved", { net: { ...kCaps, id: "sides" } })
    ],
    [
      command("uv-net-default-changed", { id: null }),
      command("uv-net-default-changed", { id: "caps" }),
      command("uv-net-saved", { net: { ...kCaps, id: "sides" } })
    ],
    [
      command("normal-map-toggled", { config: null }),
      command("normal-map-toggled", { config: null }),
      palette
    ],
    [
      command("normal-map-defaults-patched", { patch: { strength: 2 } }),
      command("normal-map-defaults-patched", { patch: { strength: 6 } }),
      command("normal-map-defaults-patched", { patch: { invert: true } })
    ],
    [
      command("normal-map-zone-deleted", { regionId: "r1" }),
      command("normal-map-zone-set", { zone: { regionId: "r1", settings: "off" }, index: 0 }),
      command("normal-map-zone-set", { zone: { regionId: "r2", settings: "off" }, index: 0 })
    ]
  ];
  for (const [guarded, edit, unrelated] of cases) {
    test(`a ${guarded.action} guard notices a ${edit.action} on what it wrote only`, () => {
      const { document, keys } = guardedDocument();
      const guard = keys.guard([toPixelDocumentCommand(guarded)]);
      const captured = guard.capture();
      function touches(
        written: PixelCommand
      ): boolean {
        return guard.touches(
          keys.written(CommandChange.remote(toPixelDocumentCommand(written), null, "peer"))
        );
      }

      assert.equal(touches(unrelated), false);
      document.receive(unrelated);
      assert.equal(guard.same(captured), true);

      assert.equal(touches(edit), true);
      document.receive(edit);
      assert.equal(guard.same(captured), false);
    });
  }
});

test("a guard on a pixel outside the texture does not read the next row", () => {
  const document = new HistoryDocument();
  const guard = pixelHistoryKeys(document).guard([toPixelDocumentCommand(stroke(5))]);
  const captured = guard.capture();
  document.paintPixels([{ x: 1, y: 1 }], RED);

  assert.equal(guard.same(captured), true);
});

describe("registerPixelHistory", () => {
  test("every history a document is registered in files a batch as one step, until released", () => {
    const document = new PixelDocument({ size: { x: 4, y: 4 } });
    const first = new CommandHistory<"build">();
    const second = new CommandHistory<"paint">();
    const releaseFirst = registerPixelHistory(first, document, { scope: "build" });
    registerPixelHistory(second, document, { scope: "paint" });
    for (const release of [releaseFirst, () => void 0]) {
      document.batch(() => {
        document.paintPixels([{ x: 0, y: 0 }], RED);
        document.paintPixels([{ x: 1, y: 0 }], BLUE);
      });
      release();
    }

    assert.deepEqual([first.state("build").undoCount, second.state("paint").undoCount], [1, 2]);
  });
});

describe("pixel history refusals", () => {
  test("a peer stroke over a pixel of a settled step refuses it, naming the peer", () => {
    const document = new HistoryDocument();
    document.paintPixels([{ x: 0, y: 0 }, { x: 1, y: 0 }], RED);
    document.receive(stroke(1));

    assert.equal(document.history.undo("pixels"), false);
    assert.deepEqual(document.state.refused, [
      { label: "Paint", refused: { reason: "peer", clientId: "peer" } }
    ]);
  });

  test("a peer edit refuses only the steps over what it wrote", () => {
    const cases: [PixelCommand, undoCount: number][] = [
      [command("global-fill", { fromColor: BLUE, toColor: gray(1) }), 1],
      [command("resized", { size: { x: 8, y: 2 } }), 0],
      [command("texture-replaced", { size: { x: 1, y: 1 }, pixels: new Uint8Array(4) }), 0]
    ];
    for (const [edit, undoCount] of cases) {
      const document = new HistoryDocument();
      document.paintPixels([{ x: 0, y: 0 }], RED);
      document.paintPixels([{ x: 3, y: 3 }], BLUE);
      document.receive(edit);

      assert.equal(document.state.undoCount, undoCount, edit.action);
      assert.equal(document.state.refused.length, 2 - undoCount, edit.action);
    }

    const document = new HistoryDocument();
    document.saveUvNet(kCaps);
    document.saveUvNet({ ...kCaps, id: "sides" });
    document.changeDefaultUvNet("sides");
    document.receive(command("uv-net-saved", { net: { ...kCaps, name: "Peer caps" } }));
    document.receive(command("uv-net-saved", { net: { ...kCaps, id: "default" } }));
    assert.equal(document.state.undoCount, 2);
    assert.deepEqual(document.state.refused.map(({ label }) => label), ["Save UV net"]);
  });

  test("a peer deleting a UV region refuses the steps that edited it", () => {
    const document = new HistoryDocument();
    const { id } = document.uv.create({ width: 2, height: 2 });
    document.uv.move(id, kMoved);
    document.receive(command("uv-region-deleted", { id }));

    assert.equal(document.history.undo("pixels"), false);
    assert.deepEqual(document.refusals(), ["peer", "peer"]);
  });

  test("a snapshot load refuses the pixel, UV, normal map and palette steps it changed", () => {
    const document = new HistoryDocument();
    document.uv.create({ width: 2, height: 2 });
    document.paintPixels([{ x: 0, y: 0 }], RED);
    document.enableNormalMap();
    document.changePaletteColor(0, BLUE);
    document.loadSnapshot({
      size: { x: 2, y: 1 },
      pixels: new Uint8ClampedArray(8),
      normalMap: NormalMapConfig.create({ strength: 3 }).toJSON(),
      palette: ColorPalette.create().withColor(9, RED).toJSON()
    });

    assert.equal(document.state.canUndo, false);
    assert.equal(document.state.refused.length, 4);
  });
});
