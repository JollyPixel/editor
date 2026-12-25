// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Third-party Dependencies
import type { PanePlacement } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { TextureHost } from "../../src/shell/TextureHost.ts";

function placed(
  active: boolean,
  patch: Partial<PanePlacement> = {}
): PanePlacement {
  return {
    dock: "left",
    column: "primary",
    index: 0,
    count: 2,
    group: ["blocks", "paint"],
    active,
    ...patch
  };
}

describe("TextureHost", () => {
  it("follows the shown tab of a shared group, and belongs to Paint otherwise", () => {
    const cases: [string, ...Parameters<typeof TextureHost.resolve>, "blocks" | "paint", boolean][] = [
      ["Blocks shown", placed(true), placed(false), "paint", "blocks", true],
      ["Paint shown", placed(false), placed(true), "blocks", "paint", true],
      ["another tab, from Blocks", placed(false), placed(false), "blocks", "blocks", true],
      ["another tab, from Paint", placed(false), placed(false), "paint", "paint", true],
      ["other dock", placed(true), placed(true, { dock: "right" }), "blocks", "paint", false],
      ["other group", placed(true), placed(true, { index: 1 }), "blocks", "paint", false],
      [
        "other column",
        placed(true),
        placed(true, { column: "secondary" }),
        "blocks",
        "paint",
        false
      ],
      ["Blocks floating", null, placed(true), "blocks", "paint", false],
      ["Paint floating", placed(true), null, "blocks", "paint", false]
    ];

    for (const [title, blocks, paint, current, panel, grouped] of cases) {
      const host = TextureHost.resolve(blocks, paint, current);

      assert.deepEqual([host.panel, host.grouped], [panel, grouped], title);
    }
  });

  it("lets Paint edit UV regions only once it left the group of Blocks", () => {
    assert.equal(new TextureHost("paint", true).uvAccess, "view");
    assert.equal(new TextureHost("blocks", true).uvAccess, "edit");
    assert.equal(new TextureHost("paint", false).uvAccess, "edit");
  });
});
