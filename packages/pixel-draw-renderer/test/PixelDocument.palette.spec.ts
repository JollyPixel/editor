// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ColorPalette } from "#src/palette/ColorPalette.ts";
import type {
  PixelCommand,
  PixelDocumentCommand
} from "#src/sync/PixelCommand.ts";
import type { SavedUVNetData } from "#src/uv/region/SavedUVNet.ts";
import { createDocument, createPeers } from "./helpers/document/document.ts";

// CONSTANTS
const kColor = { r: 12, g: 34, b: 56, a: 128 };
const kCaps: SavedUVNetData = {
  id: "caps",
  name: "Caps",
  rows: [[["top", "bottom"], ["front", "back", "left", "right"]]]
};
const kSnapshot = {
  size: { x: 1, y: 1 },
  pixels: new Uint8ClampedArray(4)
};

describe("PixelDocument palette", () => {
  test("slot changes and replacements, undo and redo reach a peer without echo", () => {
    const { local, peer, sent, echoed } = createPeers();
    const before = local.palette.toJSON();

    local.changePaletteColor(3, kColor);
    assert.deepEqual(peer.palette.colorAt(3), kColor);
    local.undo();
    assert.deepEqual(peer.palette.toJSON(), before);
    local.redo();
    assert.deepEqual(peer.palette.colorAt(3), kColor);
    local.undo();

    sent.length = 0;
    local.replacePalette(local.palette.withInserted(10, [kColor, kColor]));
    assert.equal(peer.palette.size, 12);
    assert.deepEqual(peer.palette.colorAt(11), kColor);
    local.undo();
    assert.deepEqual(peer.palette.toJSON(), before);
    local.replacePalette(ColorPalette.from(before));

    assert.deepEqual(sent.map(({ action }) => action), ["palette-replaced", "palette-replaced"]);
    assert.deepEqual(echoed, []);
    assert.equal(peer.canUndo, false);
  });

  test("a step past the end of the palette or with no color is refused", () => {
    const doc = createDocument();
    doc.replacePalette(ColorPalette.from([kColor]));
    const commands: PixelDocumentCommand[] = [
      { action: "palette-color-changed", metadata: { index: 1, color: kColor } },
      { action: "palette-replaced", metadata: { colors: [] } }
    ];
    for (const command of commands) {
      assert.equal(doc.applyStep(command), null, command.action);
    }
    assert.notEqual(
      doc.applyStep({ action: "palette-color-changed", metadata: { index: 0, color: kColor } }),
      null
    );
  });

  test("unchanged colors and invalid edits create no history or commands", () => {
    const commands: PixelCommand[] = [];
    const doc = createDocument(commands);
    doc.changePaletteColor(0, doc.palette.colorAt(0));
    for (const index of [-1, 10, 0.5, NaN]) {
      assert.throws(() => doc.changePaletteColor(index, kColor), RangeError, `index ${index}`);
    }
    for (const r of [-1, 256, 0.5, NaN]) {
      assert.throws(() => doc.changePaletteColor(0, { ...kColor, r }), TypeError, `red ${r}`);
    }

    assert.deepEqual(commands, []);
    assert.equal(doc.canUndo, false);
  });

  test("a snapshot loads its palette and restores the defaults without one", () => {
    const doc = createDocument();
    const changes: (number | null)[] = [];
    doc.on("palette-changed", (index) => changes.push(index));
    doc.changePaletteColor(0, kColor);
    const palette = ColorPalette.create().withColor(9, kColor).toJSON();

    doc.loadSnapshot({ ...kSnapshot, palette });
    assert.deepEqual(doc.palette.toJSON(), palette);
    doc.loadSnapshot(kSnapshot);
    assert.deepEqual(doc.palette.toJSON(), ColorPalette.create().toJSON());
    assert.deepEqual(changes, [0, null, null]);
  });

  test("inputs and returned colors cannot mutate the document", () => {
    const doc = createDocument();
    const color = { ...kColor };
    doc.changePaletteColor(2, color);
    color.r = 100;
    doc.palette.colorAt(2).g = 100;
    doc.palette.toJSON()[2].b = 100;

    assert.deepEqual(doc.palette.colorAt(2), kColor);
  });
});

describe("PixelDocument UV nets", () => {
  test("saved, renamed, defaulted and deleted nets converge on a peer through undo and redo", () => {
    const { local, peer, echoed } = createPeers();
    function peerNets(): string {
      return `${[...peer.uvNets].map((saved) => saved.name)}|${peer.uvNets.defaultId}`;
    }

    local.saveUvNet(kCaps);
    local.saveUvNet({ ...kCaps, name: "Top and sides" });
    local.changeDefaultUvNet("caps");
    assert.equal(peerNets(), "Top and sides|caps");
    local.deleteUvNet("caps");
    assert.equal(peerNets(), "|caps");

    for (const expected of ["Top and sides|caps", "Top and sides|null", "Caps|null", "|null"]) {
      local.undo();
      assert.equal(peerNets(), expected);
    }
    local.redo();
    assert.deepEqual(peer.uvNets.get("caps")?.net.rows, kCaps.rows);
    assert.deepEqual(echoed, []);
    assert.equal(peer.canUndo, false);
  });

  test("unchanged saves, unknown deletions and invalid nets create no history or commands", () => {
    const commands: PixelCommand[] = [];
    const doc = createDocument(commands);
    doc.saveUvNet(kCaps);
    doc.changeDefaultUvNet("caps");
    commands.length = 0;

    doc.saveUvNet(structuredClone(kCaps));
    doc.changeDefaultUvNet("caps");
    doc.deleteUvNet("missing");
    for (const rows of [[], [[null]], [[["top"], ["top"]]]] as SavedUVNetData["rows"][]) {
      assert.throws(() => doc.saveUvNet({ ...kCaps, rows }), RangeError, JSON.stringify(rows));
    }

    assert.deepEqual(commands, []);
    assert.equal(doc.state.undoCount, 2);
  });

  test("a snapshot loads its nets and clears them without any", () => {
    const doc = createDocument();
    const changes: string[] = [];
    doc.on("uv-nets-changed", () => changes.push(doc.uvNets.defaultId ?? "none"));
    doc.saveUvNet(kCaps);

    doc.loadSnapshot({
      ...kSnapshot,
      uvNets: { defaultId: "cross", nets: [{ ...kCaps, id: "sides" }] }
    });
    assert.deepEqual([...doc.uvNets].map((saved) => saved.id), ["sides"]);
    doc.loadSnapshot(kSnapshot);
    assert.equal(doc.uvNets.isEmpty, true);
    assert.deepEqual(changes, ["none", "cross", "none"]);
  });
});
