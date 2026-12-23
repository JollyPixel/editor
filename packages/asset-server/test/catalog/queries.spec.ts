// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { AssetKindHandler } from "#src/index.ts";
import { CatalogRejectedError } from "#src/client/index.ts";
import { text } from "../helpers/bytes.ts";
import {
  linkContent,
  liveLinkHandler,
  type LinkCommand,
  type LinkState
} from "../helpers/kinds.ts";
import { assetProject } from "../helpers/project.ts";

// CONSTANTS
const kViewerRights = {
  defaultRole: "viewer",
  rights: {
    viewer: {
      "asset-catalog.$join": "write",
      "*": "read"
    }
  }
} as const;

function previewedLinks() {
  const links = {
    draws: 0,
    handler: {
      ...liveLinkHandler(),
      async preview(state) {
        links.draws++;

        return {
          type: "text/plain",
          bytes: linkContent(...state.targets)
        };
      }
    } satisfies AssetKindHandler<LinkState, LinkCommand>
  };

  return links;
}

describe("catalog read and preview commands", () => {
  test("a read-only member reads and previews live content, or the stored one when closed", async() => {
    await using project = await assetProject({ handlers: [previewedLinks().handler] });
    const closed = await project.link("closed.link", "grass");
    const open = await project.link("open.link");
    await project.editLive(open, "stone");
    const viewer = await project.connect(kViewerRights);

    for (const [assetId, content] of [[open, "stone"], [closed, "grass"]]) {
      assert.deepEqual(await viewer.preview(assetId), {
        type: "text/plain",
        bytes: linkContent(content)
      });
      assert.strictEqual(text(await viewer.read(assetId)), content);
    }
  });

  test("draws once per revision for every client", async() => {
    const links = previewedLinks();
    await using project = await assetProject({ handlers: [links.handler] });
    const map = await project.link("map.link", "grass");
    const members = [await project.connect(), await project.connect()];
    function previewTexts(): Promise<string[]> {
      return Promise.all(
        members.map(async(member) => text((await member.preview(map))?.bytes ?? new Uint8Array()))
      );
    }

    assert.deepEqual(await previewTexts(), ["grass", "grass"]);
    assert.deepEqual(await previewTexts(), ["grass", "grass"]);
    assert.strictEqual(links.draws, 1);

    await project.editLive(map, "stone");
    await project.backend.flush(map);
    assert.deepEqual(await previewTexts(), ["stone", "stone"]);
    assert.strictEqual(links.draws, 2);
  });

  test("previews null for a kind without a preview hook and rejects unknown assets", async() => {
    await using project = await assetProject();
    const map = await project.link("map.link", "grass");
    const catalog = await project.connect();

    assert.strictEqual(await catalog.preview(map), null);
    await assert.rejects(catalog.preview("missing"), CatalogRejectedError);
    await assert.rejects(catalog.read("missing"), CatalogRejectedError);
  });
});
