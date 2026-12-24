// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  AccountsRoster,
  type ShareLink
} from "@jolly-pixel/accounts";
import type { CatalogClient } from "@jolly-pixel/asset-server/client";
import { FakeRoom } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import { AssetPath } from "../../../../src/catalog/AssetPath.ts";
import { StudioShareLinks } from "../../../../src/shares/StudioShareLinks.ts";
import { AssetShareDialog } from "../../../../src/shell/assets/dialogs/AssetShareDialog.ts";
import { record } from "../../../helpers/assets.ts";
import { FakeTreeCatalog } from "../../../helpers/assetTree.ts";
import {
  answerConfirm,
  mount,
  readText,
  settle
} from "../../../helpers/elements.ts";

// CONSTANTS
const kMap = record("map-1", "voxelmap", "maps/overworld.voxelmap.json");

function shareLinks(
  canShare = true
) {
  const calls: unknown[] = [];
  const links = new StudioShareLinks(
    {
      list: async() => {
        return { links: [] };
      },
      create: async(assetId, lifetime) => {
        calls.push(["create", assetId, lifetime]);
        const link: ShareLink = {
          id: "link-1",
          token: "secret",
          assetId,
          createdBy: "ada",
          createdAt: 0,
          expiresAt: null
        };

        return { link };
      },
      revoke: async(linkId) => {
        calls.push(["revoke", linkId]);
      }
    },
    new AccountsRoster(new FakeRoom({ id: "accounts", role: "admin" }) as never),
    canShare
  );

  return { calls, links };
}

async function openDialog(
  links: StudioShareLinks
) {
  const dialog = await mount(new AssetShareDialog());
  await dialog.element.open(
    { ...kMap, path: AssetPath.parse(kMap.path) } as never,
    links,
    new FakeTreeCatalog([kMap]) as unknown as CatalogClient
  );
  await settle(dialog.element);

  return {
    ...dialog,
    list: dialog.find("share-link-list").shadowRoot
  };
}

describe("AssetShareDialog", () => {
  test("creates a link for the lifetime picked, then revokes it once confirmed", async() => {
    const { calls, links } = shareLinks();
    using dialog = await openDialog(links);
    assert.ok(dialog.list);
    assert.match(readText(dialog.list), /No active link/);

    await dialog.change("jolly-button-group", "30d");
    await dialog.click("[data-action=create]");
    assert.equal(dialog.text("[role=status]"), "Link created.");
    assert.equal(dialog.list.querySelectorAll("[data-link]").length, 1);

    const revoke = dialog.list.querySelector<HTMLElement>("[data-action=revoke]");
    revoke?.click();
    assert.equal(await answerConfirm("cancel"), "Revoke link?");
    revoke?.click();
    await answerConfirm("confirm");
    await settle(dialog.element);

    assert.deepEqual(calls, [
      ["create", "map-1", "30d"],
      ["revoke", "link-1"]
    ]);
    assert.match(readText(dialog.list), /No active link/);
  });

  test("offers no link to a role that cannot share", async() => {
    using dialog = await openDialog(shareLinks(false).links);

    assert.equal(dialog.all("[data-action=create]").length, 0);
    assert.equal(dialog.text("jolly-message"), "Your role cannot create share links.");
  });
});
