// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  OTHER_REALM,
  RealmHarness
} from "../helpers/RealmHarness.ts";
import { SecretToken } from "#src/auth/SecretToken.ts";
import type { ShareLink } from "#src/index.ts";
import { ShareLinkNotFoundError } from "#src/share/errors/ShareLinkNotFoundError.ts";
import { ShareLinkRefusedError } from "#src/share/errors/ShareLinkRefusedError.ts";

function share(
  h: RealmHarness,
  createdBy: string,
  expiresAt: number | null = null
): ShareLink {
  return h.realm.shareLinks.create({
    assetId: "map-1",
    createdBy,
    expiresAt
  });
}

describe("ShareLinks", () => {
  test("finds a link of its realm by its token and by its subject", () => {
    using h = new RealmHarness(["Alice"]);
    using other = new RealmHarness([], {
      database: h.database,
      realmId: OTHER_REALM
    });
    const [alice] = h.ids;
    const links = h.realm.shareLinks;

    const link = share(h, alice);

    assert.deepEqual(links.find(link.token), link);
    assert.deepEqual(links.bySubject(`share:${link.id}`), link);
    assert.equal(links.find(SecretToken.mint().value), null);
    assert.equal(links.find("not a token"), null);
    assert.equal(links.bySubject(link.id), null);

    const foreign = other.realm.shareLinks;
    assert.equal(foreign.find(link.token), null);
    assert.equal(foreign.bySubject(`share:${link.id}`), null);
    assert.deepEqual(foreign.visibleTo(alice), []);
    assert.throws(() => foreign.revoke(alice, link.id), ShareLinkNotFoundError);
  });

  test("ends each link at its expiry and revokes its guests, even one the server slept through", (t) => {
    t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
    using h = new RealmHarness(["Alice"]);
    const [alice] = h.ids;
    const links = h.realm.shareLinks;
    const slept = share(h, alice, 3_000);
    const late = share(h, alice, 2_000);
    const early = share(h, alice, 1_000);
    const forever = share(h, alice);

    t.mock.timers.tick(999);
    assert.deepEqual(links.find(early.token), early);
    assert.deepEqual(h.revoked, []);

    t.mock.timers.tick(1);
    assert.equal(links.find(early.token), null);
    assert.equal(links.bySubject(`share:${early.id}`), null);
    assert.deepEqual(links.visibleTo(alice), [slept, late, forever]);
    assert.deepEqual(h.revoked, [`share:${early.id}`]);

    t.mock.timers.tick(1_000);
    assert.deepEqual(h.revoked, [`share:${early.id}`, `share:${late.id}`]);

    h.realm[Symbol.dispose]();
    t.mock.timers.tick(1_000);
    using reopened = new RealmHarness([], { database: h.database });
    t.mock.timers.tick(1);
    assert.deepEqual(reopened.revoked, [`share:${slept.id}`]);
  });

  test("waits for a distant expiry no longer than a timer can", (t) => {
    const { mock } = t.mock.method(globalThis, "setTimeout");
    using h = new RealmHarness(["Alice"]);

    share(h, h.ids[0], Date.now() + 2 ** 40);

    assert.deepEqual(mock.calls.map((call) => call.arguments[1]), [2 ** 31 - 1]);
  });

  test("refuses an expiry that has already passed, and a creator that is not a member", () => {
    using h = new RealmHarness(["Alice"]);

    assert.throws(() => share(h, h.ids[0], Date.now()), RangeError);
    assert.throws(() => share(h, "nobody"), ShareLinkRefusedError);
  });

  test("shows and revokes a link for its creator and an admin, nobody else", () => {
    using h = new RealmHarness(["Alice", "Bob", "Carol"]);
    const [alice, bob, carol] = h.ids;
    const links = h.realm.shareLinks;
    const bobs = share(h, bob);
    const carols = share(h, carol);

    assert.deepEqual(links.visibleTo(bob), [bobs]);
    assert.deepEqual(links.visibleTo(carol), [carols]);
    assert.deepEqual(links.visibleTo(alice), [bobs, carols]);

    assert.throws(() => links.revoke(carol, bobs.id), ShareLinkRefusedError);
    assert.deepEqual(links.revoke(bob, bobs.id), bobs);
    assert.deepEqual(links.revoke(alice, carols.id), carols);
    assert.throws(() => links.revoke(alice, carols.id), ShareLinkNotFoundError);

    assert.deepEqual(links.visibleTo(alice), []);
    assert.deepEqual(h.revoked, [`share:${bobs.id}`, `share:${carols.id}`]);
    assert.deepEqual([h.activity[0], h.activity[3]], [
      {
        type: "share-link-created",
        actorId: bob,
        linkId: bobs.id,
        assetId: "map-1"
      },
      {
        type: "share-link-revoked",
        actorId: alice,
        linkId: carols.id,
        assetId: "map-1"
      }
    ]);
  });
});
