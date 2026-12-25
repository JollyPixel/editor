// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Grants } from "@jolly-pixel/network/client";
import type { Mode } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import {
  TextureAccess,
  type UvAccess
} from "../../src/access/TextureAccess.ts";
import {
  PIXEL_ART_CAPABILITY_TABLE,
  type PixelArtCapability
} from "../../src/access/PixelArtAccess.ts";
import { FakeCanvas } from "../fixtures/canvas.ts";

// CONSTANTS
const kFull = PIXEL_ART_CAPABILITY_TABLE.full;
const kGates = [
  "uvMode",
  "uvStructure",
  "regionVisibility",
  "fillClip",
  "pixels",
  "palette",
  "normalMap",
  "viewOnly"
] as const;

function grants(
  ...capabilities: PixelArtCapability[]
): Grants<PixelArtCapability> {
  return new Grants(capabilities);
}

describe("TextureAccess", () => {
  test("isUvAccess accepts the three levels and nothing else", () => {
    assert.deepEqual(
      ["edit", "view", "none", "", "EDIT", "uv", "toString"].filter(TextureAccess.isUvAccess),
      ["edit", "view", "none"]
    );
  });

  const cases: [string, UvAccess, Grants<PixelArtCapability>, string[]][] = [
    ["full rights open every gate", "edit", kFull, kGates.slice(0, -1)],
    [
      "view-only UVs keep visibility and the fill clip without UV mode",
      "view",
      kFull,
      ["regionVisibility", "fillClip", "pixels", "palette", "normalMap"]
    ],
    ["disabled UVs hide every UV control", "none", kFull, ["pixels", "palette", "normalMap"]],
    [
      "without the uv grant, editable UVs can only be viewed",
      "edit",
      grants("pixels", "uvStructure"),
      ["regionVisibility", "fillClip", "pixels"]
    ],
    ["a missing uv grant never re-enables disabled UVs", "none", grants("pixels"), ["pixels"]],
    [
      "without the uvStructure grant, regions move but are not created or deleted",
      "edit",
      grants("uv"),
      ["uvMode", "regionVisibility", "fillClip"]
    ],
    [
      "each capability follows its own grant",
      "edit",
      grants("palette"),
      ["regionVisibility", "fillClip", "palette"]
    ],
    [
      "no grant at all is view only",
      "edit",
      PIXEL_ART_CAPABILITY_TABLE.none,
      ["regionVisibility", "fillClip", "viewOnly"]
    ]
  ];

  for (const [title, uvAccess, granted, open] of cases) {
    test(title, () => {
      const access = new TextureAccess(uvAccess, granted);

      assert.deepEqual(kGates.filter((gate) => access[gate]), open);
    });
  }

  test("constrain falls back to paint, and allows refuses, only UV mode without UV editing", () => {
    const modes: Mode[] = ["uv", "fill", "move", "select"];
    const canvas = { unavailableModes: new Set<Mode>(["fill"]) };
    const edit = new TextureAccess("edit", kFull);
    const view = new TextureAccess("view", kFull);

    assert.deepEqual(modes.map((mode) => edit.constrain(mode)), modes);
    assert.deepEqual(modes.map((mode) => view.constrain(mode)), ["paint", "fill", "move", "select"]);
    assert.deepEqual(modes.filter((mode) => edit.allows(mode, canvas)), ["uv", "move", "select"]);
    assert.deepEqual(modes.filter((mode) => view.allows(mode, canvas)), ["move", "select"]);
  });

  test("applyTo leaves UV mode, locks pixels and drops the fill clip only when they are refused", () => {
    const canvas = new FakeCanvas();
    canvas.mode = "uv";
    canvas.tools.fill.uvClip = true;

    new TextureAccess("edit", kFull).applyTo(canvas.asCanvas());
    assert.deepEqual([canvas.mode, canvas.pixelsLocked, canvas.tools.fill.uvClip], ["uv", false, true]);

    new TextureAccess("none", grants("uv")).applyTo(canvas.asCanvas());
    assert.deepEqual([canvas.mode, canvas.pixelsLocked, canvas.tools.fill.uvClip], ["paint", true, false]);
  });
});
