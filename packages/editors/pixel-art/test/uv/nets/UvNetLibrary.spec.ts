// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  DEFAULT_UV_SLOTS,
  PixelDocument
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { UvNetLibrary } from "../../../src/uv/nets/UvNetLibrary.ts";

// CONSTANTS
const kCapsAndSides = {
  id: "host:caps-sides",
  name: "Top/bottom + sides",
  rows: [[["top", "bottom"], ["front", "back", "left", "right"]]]
};
const kLockedIds = ["packed", "cross", kCapsAndSides.id];

function openTexture(): PixelDocument {
  return new PixelDocument({ size: { x: 1, y: 1 } });
}

function openLibrary() {
  const document = openTexture();
  const library = new UvNetLibrary({
    presets: [kCapsAndSides],
    defaultId: kCapsAndSides.id
  });
  library.document = document;
  let changes = 0;
  library.on("change", () => changes++);

  return {
    document,
    library,
    changes: () => changes,
    ids: () => [...library].map((preset) => preset.id),
    create(name: string, rows?: string[][]) {
      const preset = library.create(name, rows);
      assert.ok(preset);

      return preset;
    }
  };
}

describe("UvNetLibrary", () => {
  test("saves nets and the default net in the open texture and follows a texture switch", () => {
    const { document, library, ids, changes, create } = openLibrary();
    const strip = create("Strip", [[...DEFAULT_UV_SLOTS]]);
    const copy = library.duplicate("cross");
    assert.ok(copy);
    assert.equal(copy.name, "Cross copy");
    assert.equal(library.update(copy.id, { name: "My cross" }), true);
    library.changeDefault(strip.id);

    library.document = openTexture();
    assert.deepEqual(ids(), kLockedIds);
    assert.equal(library.defaultId, kCapsAndSides.id);
    const switched = changes();
    document.changeDefaultUvNet("cross");
    assert.equal(changes(), switched, "a texture left behind");
    document.changeDefaultUvNet(strip.id);

    library.document = document;
    const reopened = changes();
    library.document = document;
    assert.equal(changes(), reopened);
    assert.deepEqual(ids(), [...kLockedIds, strip.id, copy.id]);
    assert.equal(library.default.name, "Strip");
    assert.deepEqual(library.get(copy.id)?.rows, library.get("cross")?.rows);
    assert.equal(document.uvNets.get(copy.id)?.name, "My cross");
  });

  test("locks the built-in and host nets, and suggests a known default", () => {
    const { library } = openLibrary();

    assert.equal(library.defaultId, kCapsAndSides.id);
    assert.equal(library.get(kCapsAndSides.id)?.locked, true);
    assert.equal(library.update(kCapsAndSides.id, { name: "Renamed" }), false);
    assert.equal(library.delete("cross"), false);
    assert.equal(new UvNetLibrary({ defaultId: "unknown" }).defaultId, "packed");
  });

  test("falls back to the suggested default while the default net is deleted", () => {
    const { document, library, create } = openLibrary();
    const mine = create("Mine");
    library.changeDefault(mine.id);

    assert.equal(library.delete(mine.id), true);
    assert.equal(library.defaultId, kCapsAndSides.id);
    assert.equal(library.get(mine.id), undefined);

    document.saveUvNet({ id: mine.id, name: "Mine", rows: [[["top"]]] });
    assert.equal(library.defaultId, mine.id);
  });

  test("lists nets a peer saves in the open texture, except those reusing a locked id", () => {
    const { document, library, changes, ids } = openLibrary();

    document.saveUvNet({ id: "peer", name: "Peer", rows: [[["top"]]] });
    document.saveUvNet({ id: "cross", name: "Shadow", rows: [[["top"]]] });

    assert.deepEqual(ids(), [...kLockedIds, "peer"]);
    assert.equal(library.get("cross")?.name, "Cross");
    assert.equal(changes(), 2);
    assert.equal(library.delete("cross"), false);
  });

  test("a net fits the slots it covers, and a grid without slots is refused", () => {
    const { library, changes, create } = openLibrary();
    const mine = create("Mine", [["top"]]);
    const saved = changes();
    assert.deepEqual([mine.fits(["top"]), mine.fits(["top", "front"])], [true, false]);

    assert.equal(library.update(mine.id, { rows: [[null]] }), false);
    assert.deepEqual(library.get(mine.id)?.rows, [[["top"]]]);
    assert.equal(changes(), saved);
  });

  test("offers only locked nets and changes nothing while no texture is open", () => {
    const library = new UvNetLibrary();

    assert.equal(library.changeDefault("cross"), false);
    assert.equal(library.create("Mine"), null);
    assert.equal(library.duplicate("cross"), null);
    assert.equal(library.defaultId, "packed");
  });
});
