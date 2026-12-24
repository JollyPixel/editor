// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  AccountsRoster,
  ACCOUNTS_ROOM
} from "@jolly-pixel/accounts";
import { FakeRoom } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import { StudioShareLinks } from "../../src/shares/StudioShareLinks.ts";
import { record } from "../helpers/assets.ts";
import {
  serveBackend,
  signIn
} from "../helpers/studioBackend.ts";

// CONSTANTS
const kMap = record("map-overworld", "voxelmap", "maps/overworld.voxelmap.json");
const kCatalog = {
  record: (id: string) => (id === kMap.id ? kMap : undefined)
};

describe("StudioShareLinks", () => {
  test("creates, lists and revokes the links of an asset on the server", async() => {
    await using backend = await serveBackend({ defaultRole: "admin" });
    const { shares } = await signIn(backend, "ada");
    const roster = new AccountsRoster(
      new FakeRoom({ id: ACCOUNTS_ROOM, role: "admin" }) as never
    );
    const links = new StudioShareLinks(shares, roster, true);

    const created = await links.create(kMap.id, "1d");
    assert.ok(created, links.error ?? "");
    assert.deepEqual(links.rows(kCatalog, kMap.id).map(({ id }) => id), [created.id]);
    assert.deepEqual(links.rows(kCatalog, "another-asset"), []);

    const reopened = new StudioShareLinks(shares, roster, true);
    await reopened.load();
    assert.deepEqual(reopened.rows(kCatalog).map(({ id }) => id), [created.id]);

    await reopened.revoke(created.id);
    assert.deepEqual(reopened.rows(kCatalog), []);
    await links.load();
    assert.deepEqual(links.rows(kCatalog), []);
  });
});
