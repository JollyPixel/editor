// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  AccountRoles,
  Accounts
} from "@jolly-pixel/accounts/node";
import { AssetKind } from "@jolly-pixel/asset";

// Import Internal Dependencies
import {
  DEFAULT_ACCESS,
  ProjectAccess
} from "#src/project/node/ProjectAccess.ts";
import { ProjectShares } from "#src/shares/node/ProjectShares.ts";
import { ShareLifetime } from "#src/shares/ShareLifetime.ts";

// CONSTANTS
const kClosures = new Map([
  ["map-1", new Set(["map-1", "blockset-1"])],
  ["map-2", new Set(["map-2"])]
]);
const kRooms = [
  "asset-catalog-view",
  "voxelmap:map-1",
  "blockset:blockset-1",
  "voxelmap:map-2",
  "asset-catalog",
  "accounts"
];

describe("ProjectShares", () => {
  test("creates links to the assets the creator's role opens, admitting guests to their closure", async() => {
    using accounts = await Accounts.open({});
    const realm = accounts.realm("project", {
      roles: new AccountRoles({
        roles: ["member"],
        defaultRole: "member"
      })
    });
    const registration = await realm.register({
      username: "Alice",
      password: "p".repeat(43)
    }, {
      address: "203.0.113.7",
      secure: false,
      headers: {}
    });
    assert.ok(registration.status === "active");
    const member = {
      ...registration.account,
      role: "member"
    };
    const records = new Set(kClosures.keys());
    const shares = new ProjectShares({
      realm,
      project: {
        access: ProjectAccess.from({
          ...DEFAULT_ACCESS,
          defaultRole: "member",
          roles: {
            member: {
              "voxelmap:map-2.*": "void",
              "*": "write"
            }
          }
        }, "project.json")
      },
      catalog: {
        record: (assetId) => (records.has(assetId) ?
          { kind: new AssetKind("voxelmap") } :
          undefined),
        reachableFrom: (assetId) => kClosures.get(assetId) ?? new Set()
      }
    });
    const lifetime = new ShareLifetime("1d");

    for (const assetId of ["map-2", "missing"]) {
      assert.throws(() => shares.create(member, assetId, lifetime), {
        name: "UnknownAssetError"
      }, assetId);
    }
    const link = shares.create(member, "map-1", lifetime);
    const guest = realm.authenticate({
      clientId: "guest",
      url: "/ws-sync",
      headers: {},
      defaultRole: "member",
      credential: link.token
    }) ?? assert.fail();
    const identity = {
      subject: member.id,
      role: "member"
    };

    assert.equal(shares.scope(guest), "map-1");
    assert.deepEqual(kRooms.filter((room) => shares.admits(guest, room)), kRooms.slice(0, 3));
    assert.equal(shares.scope(identity), null);
    assert.ok(kRooms.every((room) => shares.admits(identity, room)));

    assert.deepEqual(shares.opened(link.token), { assetId: "map-1", kind: "voxelmap" });
    records.delete("map-1");
    assert.equal(shares.opened(link.token), null);

    shares.revoke(member, link.id);
    assert.deepEqual(kRooms.filter((room) => shares.admits(guest, room)), []);
  });
});
