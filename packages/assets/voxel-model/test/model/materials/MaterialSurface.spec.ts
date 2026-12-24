// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { MaterialSurface } from "#src/model/materials/MaterialSurface.ts";
import {
  decodeMaterialTransfer,
  encodeMaterialTransfer
} from "#src/model/materials/materialTransfer.ts";
import type { MaterialSurfaceJSON } from "#src/model/types.ts";
import { material } from "../../helpers/commands.ts";

// CONSTANTS
const kDefault = MaterialSurface.create();

describe("MaterialSurface", () => {
  test("parses a complete surface, or a patch of one field or more, within the bounds of each field", () => {
    const cases: [fields: object, valid: boolean][] = [
      [{ opacity: 0, emissiveIntensity: 7 }, true],
      [{ emissive: "#ff0000" }, true],
      [{ opacity: 1.5 }, false],
      [{ roughness: -0.1 }, false],
      [{ metalness: 2 }, false],
      [{ emissiveIntensity: -1 }, false],
      [{ color: "red" }, false],
      [{ color: "#ABCDEF" }, false],
      [{ emissive: "#fff" }, false],
      [{ opacity: "1" }, false]
    ];
    for (const [fields, valid] of cases) {
      const surface = { ...kDefault, ...fields };
      const message = JSON.stringify(fields);

      assert.deepEqual(MaterialSurface.parse(surface), valid ? surface : undefined, message);
      assert.deepEqual(MaterialSurface.parsePatch(fields), valid ? fields : undefined, message);
    }

    assert.deepEqual(MaterialSurface.parsePatch(kDefault), kDefault);
    for (const value of [{ color: "#ffffff" }, null, "#ffffff"]) {
      assert.equal(MaterialSurface.parse(value), undefined, JSON.stringify(value));
    }
    for (const value of [{ shine: 1 }, { color: "#ffffff", shine: 1 }, {}, null]) {
      assert.equal(MaterialSurface.parsePatch(value), undefined, JSON.stringify(value));
    }
  });

  test("glows only with a non-black emissive color at a positive intensity", () => {
    const cases: [overrides: Partial<MaterialSurfaceJSON>, glows: boolean][] = [
      [{ emissive: "#ffcc66" }, true],
      [{ emissive: "#ffcc66", emissiveIntensity: 0 }, false],
      [{}, false]
    ];
    for (const [overrides, glows] of cases) {
      assert.equal(MaterialSurface.glows(MaterialSurface.create(overrides)), glows);
    }
  });

  test("compares its own copy of the fields with a patch or another surface", () => {
    const json = MaterialSurface.create({ opacity: 0.5 });
    const surface = new MaterialSurface(json);
    Object.assign(json, { opacity: 1 });

    assert.deepEqual(surface.toJSON(), { ...kDefault, opacity: 0.5 });
    assert.equal(surface.holds({ opacity: 0.5 }), true);
    assert.equal(surface.holds({ opacity: 0.5, roughness: 0.2 }), false);
    assert.deepEqual(surface.changesTo(surface.toJSON()), {});
    assert.deepEqual(
      surface.changesTo({ ...kDefault, emissive: "#ff0000" }),
      { opacity: 1, emissive: "#ff0000" }
    );
  });
});

test("a material transfer carries names and surfaces only, and decodes any other text as null", () => {
  const materials = [material("glass", "folder"), material("metal")];
  const encoded = encodeMaterialTransfer(materials);

  assert.deepEqual(
    decodeMaterialTransfer(encoded),
    [{ name: "glass", surface: kDefault }, { name: "metal", surface: kDefault }]
  );
  for (const text of [
    "Glass",
    JSON.stringify({ ...JSON.parse(encoded), kind: undefined }),
    encodeMaterialTransfer([{ name: "glass", surface: { ...kDefault, opacity: 2 } }])
  ]) {
    assert.equal(decodeMaterialTransfer(text), null, text);
  }
});
