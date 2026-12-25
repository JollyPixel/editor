// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  AssetKindMismatchError,
  AssetNotFoundError
} from "@jolly-pixel/asset";
import { CATALOG_ROOM } from "@jolly-pixel/asset-server/client";

// Import Internal Dependencies
import {
  changedMessage,
  fakeDocumentKind
} from "../helpers/rooms.ts";
import {
  MAP,
  SessionOpenError,
  openSession
} from "../helpers/session/connection.ts";

describe("EditorSession", () => {
  test("holds the target's room without joining it when no kind models it", async(t) => {
    const { client, session } = await openSession(t);
    await session.targetReady;

    assert.equal(session.identity.username, "alice");
    assert.equal(client.fakeRoom("voxelmap:map").joins, 0);
    assert.equal("document" in session.target, false);

    client.fakeRoom(CATALOG_ROOM).receive(changedMessage("map", {
      ...MAP,
      path: "maps/overworld.voxelmap.json"
    }));
    assert.equal(session.targetRecord.path, "maps/overworld.voxelmap.json");
    assert.equal(session.target.record.path, MAP.path);
  });

  test("leases the target as a document of its own kind until it closes", async(t) => {
    for (const [target, tag, room] of [
      ["map", null, "voxelmap:map"],
      ["map", "v1", "voxelmap@v1:map"],
      ["grass", null, "pixelart:grass"]
    ] as const) {
      const kinds = [fakeDocumentKind("voxelmap"), fakeDocumentKind("pixelart")] as const;
      const [modelling, other] = target === "map" ? kinds : [kinds[1], kinds[0]];
      const { client, session } = await openSession(t, {
        target,
        tag,
        kinds: [...kinds],
        settle: modelling.resolveAll
      });
      await session.targetReady;
      const lease = session.targetLease(...kinds);

      assert.deepEqual([modelling.documents.length, other.documents.length], [1, 0], room);
      assert.equal(lease.document, modelling.documents[0]);
      assert.equal(lease.document.room, client.fakeRoom(room));
      assert.equal(client.fakeRoom(room).joins, 1);

      session.dispose();
      assert.equal(lease.document.disposed, true);
      assert.equal(client.fakeRoom(room).leaves, 1);
    }
  });

  test("holds another asset leased on request until it closes", async(t) => {
    const { client, session } = await openSession(t);
    const kind = fakeDocumentKind("pixelart");
    const lease = session.lease(kind, "grass");
    assert.equal(client.fakeRoom("pixelart:grass").leaves, 0);

    session.dispose();

    assert.equal(lease.document.disposed, true);
    assert.equal(client.fakeRoom("pixelart:grass").leaves, 1);
    assert.throws(() => session.lease(kind, "grass"), /disposed/);
  });

  test("leases the modelled assets of the target's transitive closure", async(t) => {
    const kind = fakeDocumentKind("pixelart");
    const { client, session } = await openSession(t, {
      kinds: [kind],
      dependencies: {
        map: ["grass", "sound"],
        grass: ["stone"],
        stone: ["grass"]
      },
      settle: kind.resolveAll
    });

    assert.deepEqual(Array.from(session.dependencies(), ({ record }) => record.id), ["grass", "stone"]);
    assert.equal(session.dependency("stone")?.document, kind.documents[1]);
    assert.equal(client.fakeRoom("pixelart:grass").joins, 1);
    assert.equal(client.rooms.has("audio:sound"), false);
  });

  test("rejects a missing target, or one of another kind", async(t) => {
    for (const [target, error] of [
      ["nope", AssetNotFoundError],
      ["grass", AssetKindMismatchError]
    ] as const) {
      await assert.rejects(
        openSession(t, { target }),
        ({ cause }) => cause instanceof error
      );
    }
  });

  test("leaves every room when a document cannot be built or never gets ready", async(t) => {
    const failure = new Error("sync failed");
    for (const broken of ["factory", "pixelart", "voxelmap"]) {
      const kind = fakeDocumentKind(broken === "voxelmap" ? broken : "pixelart");
      const audio = {
        kind: "audio",
        syncDocument: () => {
          throw failure;
        }
      };

      await assert.rejects(openSession(t, {
        kinds: broken === "factory" ? [kind, audio] : [kind],
        dependencies: { map: ["grass", "sound"] },
        settle: broken === "factory" ? undefined : () => kind.rejectAll(failure)
      }), (error) => {
        assert.ok(error instanceof SessionOpenError);
        assert.equal(error.cause, failure);
        assert.equal(kind.documents[0].disposed, true, broken);
        assert.equal(error.client.fakeRoom("voxelmap:map").leaves, 1, broken);
        assert.equal(kind.documents[0].room, error.client.fakeRoom(kind.documents[0].room.id));
        assert.equal(error.client.fakeRoom(kind.documents[0].room.id).leaves, 1, broken);

        return true;
      });
    }
  });
});
