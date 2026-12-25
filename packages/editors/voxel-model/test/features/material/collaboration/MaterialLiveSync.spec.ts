// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test,
  type TestContext
} from "node:test";

// Import Third-party Dependencies
import {
  MaterialSurface,
  type MaterialSurfaceJSON
} from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import { MaterialLiveSync } from "#src/features/material/collaboration/MaterialLiveSync.ts";
import { createModelFixture } from "../../../fixtures/model.ts";
import { createRoom } from "../../../fixtures/room.ts";

function createHarness(
  t: TestContext
) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1000 });
  const room = createRoom();
  room.seedPeer("bob");
  const { document, previews, addBlock } = createModelFixture();
  const materialId = document.addMaterial({ name: "Glass" });
  assert.ok(materialId !== null);
  const block = addBlock({ materialId });
  const sync = new MaterialLiveSync({ room, document, previews });
  t.after(() => sync.dispose());

  function receive(
    materialLive: unknown
  ): void {
    room.patchPeerPresence("bob", { materialLive });
  }

  return {
    document,
    previews,
    room,
    materialId,
    receive,
    stream: (changes: object, options: object = {}) => receive({ materialId, changes, ...options }),
    preview: (changes: Partial<MaterialSurfaceJSON>) => previews.set(materialId, null, changes),
    sent: () => room.presencePatches.map(({ materialLive }) => materialLive),
    assertShown(
      changes: Partial<MaterialSurfaceJSON>,
      layer: object | undefined
    ): void {
      assert.deepEqual(block.surface, MaterialSurface.create(changes));
      assert.deepEqual(previews.layer(materialId, "bob"), layer);
    }
  };
}

describe("MaterialLiveSync receiving", () => {
  test("shows a peer's dragged fields as that peer's layer until they stop or leave", (t) => {
    const { room, receive, stream, assertShown } = createHarness(t);

    stream({ roughness: 0.3 });
    assertShown({ roughness: 0.3 }, { roughness: 0.3 });
    receive(null);
    assertShown({}, undefined);

    stream({ opacity: 0.2 });
    assertShown({ opacity: 0.2 }, { opacity: 0.2 });
    room.removePeer("bob");
    assertShown({}, undefined);
  });

  test("ends a saved stream with its command, whichever comes first", (t) => {
    const { document, materialId, stream, assertShown } = createHarness(t);

    stream({ metalness: 0.8 });
    stream({ metalness: 0.8 }, { saved: true });
    assertShown({ metalness: 0.8 }, { metalness: 0.8 });
    document.changeMaterial(materialId, { metalness: 0.8 });
    assertShown({ metalness: 0.8 }, undefined);

    stream({ metalness: 0.2 });
    document.changeMaterial(materialId, { metalness: 0.2 });
    assertShown({ metalness: 0.2 }, { metalness: 0.2 });
    stream({ metalness: 0.2 }, { saved: true });
    assertShown({ metalness: 0.2 }, undefined);
  });

  test("drops a saved stream whose command never arrives after 3 seconds", (t) => {
    const { stream, assertShown } = createHarness(t);

    stream({ metalness: 0.8 }, { saved: true });
    t.mock.timers.tick(2999);
    assertShown({ metalness: 0.8 }, { metalness: 0.8 });
    t.mock.timers.tick(1);
    assertShown({}, undefined);
  });

  test("ignores a stream with an invalid field", (t) => {
    const { stream, assertShown } = createHarness(t);

    for (const changes of [{ opacity: 3 }, { shine: 1 }]) {
      stream(changes);
      assertShown({}, undefined);
    }
  });
});

describe("MaterialLiveSync sending", () => {
  test("streams this person's layer at most every 50 ms, ending on its latest fields", (t) => {
    const { previews, materialId, preview, sent } = createHarness(t);

    preview({ metalness: 0.1 });
    preview({ metalness: 0.2 });
    preview({ metalness: 0.3 });
    previews.set(materialId, "bob", { roughness: 0.5 });
    assert.deepEqual(sent(), [{ materialId, changes: { metalness: 0.1 } }]);

    t.mock.timers.tick(50);
    assert.deepEqual(sent().slice(1), [{ materialId, changes: { metalness: 0.3 } }]);
  });

  test("ends as saved when the stored surface holds the layer's fields, and as dropped otherwise", (t) => {
    const { document, previews, materialId, preview, sent } = createHarness(t);

    preview({ metalness: 0.1 });
    preview({ metalness: 0.2 });
    document.changeMaterial(materialId, { metalness: 0.2 });
    previews.end(materialId, null);
    t.mock.timers.tick(50);
    preview({ metalness: 0.3 });
    preview({ metalness: 0.4 });
    previews.end(materialId, null);
    t.mock.timers.tick(50);

    assert.deepEqual(sent(), [
      { materialId, changes: { metalness: 0.1 } },
      { materialId, changes: { metalness: 0.2 }, saved: true },
      { materialId, changes: { metalness: 0.3 } },
      null
    ]);
  });
});
