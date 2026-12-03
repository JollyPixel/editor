// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { AssetRoom } from "@jolly-pixel/asset";
import type { PeerIdentity } from "@jolly-pixel/network";

// Import Internal Dependencies
import { UnknownAssetError } from "#src/project/errors/UnknownAssetError.ts";
import {
  DEFAULT_ACCESS,
  ProjectAccess
} from "#src/project/node/ProjectAccess.ts";
import { ShareLifetime } from "#src/shares/ShareLifetime.ts";
import type { ProjectShares } from "#src/shares/node/ProjectShares.ts";
import {
  guestUpgrade,
  shareAccounts,
  type ShareAccounts
} from "../../helpers/shares.ts";

interface SharesHarness extends ShareAccounts {
  linkId: string;
  member: PeerIdentity;
  guest(): PeerIdentity;
}

async function sharesHarness(): Promise<SharesHarness> {
  const setup = await shareAccounts({
    "map-1": ["map-1", "blockset-1"]
  });
  const link = setup.realm.shareLinks.create({
    assetId: "map-1",
    createdBy: setup.owner.id,
    expiresAt: null
  });

  return {
    ...setup,
    linkId: link.id,
    member: {
      subject: setup.owner.id,
      role: "member"
    },
    guest() {
      const identity = setup.realm.authenticate(guestUpgrade(link.token));
      assert.ok(identity !== null);

      return identity;
    }
  };
}

function admitted(
  shares: ProjectShares,
  identity: PeerIdentity
): string[] {
  const rooms = [
    "asset-catalog-view",
    new AssetRoom("voxelmap", "map-1").toString(),
    new AssetRoom("blockset", "blockset-1").toString(),
    new AssetRoom("voxelmap", "map-2").toString(),
    "asset-catalog",
    "accounts"
  ];

  return rooms.filter((room) => shares.admits(identity, room));
}

describe("ProjectShares.create", () => {
  test("refuses an asset the creator's role cannot open", async() => {
    using setup = await shareAccounts(
      {
        "map-1": ["map-1"],
        "map-2": ["map-2"]
      },
      ProjectAccess.from({
        ...DEFAULT_ACCESS,
        defaultRole: "member",
        roles: {
          member: {
            "voxelmap:map-2.*": "void",
            "*": "write"
          }
        },
        join: "request"
      }, "project.json")
    );
    const member = {
      ...setup.owner,
      role: "member"
    };
    const lifetime = new ShareLifetime("1d");

    assert.equal(
      setup.shares.create(member, "map-1", lifetime).assetId,
      "map-1"
    );
    assert.throws(
      () => setup.shares.create(member, "map-2", lifetime),
      UnknownAssetError
    );
  });
});

describe("ProjectShares.admits", () => {
  test("admits a guest to the catalog view and the rooms of its closure only", async() => {
    using harness = await sharesHarness();

    assert.deepEqual(admitted(harness.shares, harness.guest()), [
      "asset-catalog-view",
      "voxelmap:map-1",
      "blockset:blockset-1"
    ]);
    assert.equal(harness.shares.scope(harness.guest()), "map-1");
  });

  test("leaves signed-in accounts to the rights table", async() => {
    using harness = await sharesHarness();

    assert.equal(admitted(harness.shares, harness.member).length, 6);
    assert.equal(harness.shares.scope(harness.member), null);
  });

  test("admits nothing once the link is revoked", async() => {
    using harness = await sharesHarness();
    const guest = harness.guest();

    harness.realm.shareLinks.revoke(harness.owner.id, harness.linkId);

    assert.deepEqual(admitted(harness.shares, guest), []);
  });
});
