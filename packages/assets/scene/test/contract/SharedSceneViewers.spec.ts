// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { SharedSceneViewers } from "#src/contract/SharedSceneViewers.ts";

function createViewers() {
  const viewers: ReturnType<typeof open>[] = [];
  function open(
    assetId: string
  ) {
    const loaded = Promise.withResolvers<void>();

    return {
      assetId,
      attached: 0,
      released: false,
      loaded,
      ready: loaded.promise,
      release() {
        this.released = true;
      }
    };
  }
  const shared = new SharedSceneViewers({
    open: (assetId) => {
      const viewer = open(assetId);
      viewers.push(viewer);

      return viewer;
    },
    source: (viewer, hold) => {
      return {
        viewer,
        attach: () => {
          viewer.attached++;

          return hold(() => {
            viewer.attached--;
          });
        }
      };
    }
  });

  return {
    shared,
    viewers,
    resolve: (id: string) => shared.resolve({ id, kind: "voxelmap" })
  };
}

describe("SharedSceneViewers", () => {
  test("shares one viewer between the components showing the same asset, until disposed", () => {
    const { shared, viewers, resolve } = createViewers();

    const first = resolve("asset-a");
    const second = resolve("asset-a");
    resolve("asset-b").attach();
    first.attach();
    second.attach();

    assert.deepEqual(viewers.map((viewer) => viewer.assetId), ["asset-a", "asset-b"]);
    assert.equal(first.viewer, second.viewer);
    assert.equal(viewers[0].attached, 2);

    shared.dispose();
    assert.deepEqual(viewers.map((viewer) => viewer.released), [true, true]);
  });

  test("releases a viewer once its last view detaches, but not across a rebuild", async() => {
    const { viewers, resolve } = createViewers();
    const detachFirst = resolve("asset").attach();
    const detachSecond = resolve("asset").attach();

    detachFirst();
    detachSecond();
    const rebuilt = resolve("asset").attach();
    await Promise.resolve();
    assert.equal(viewers.length, 1);
    assert.equal(viewers[0].released, false);
    assert.equal(viewers[0].attached, 1);

    rebuilt();
    await Promise.resolve();
    assert.equal(viewers[0].released, true);
    resolve("asset");
    assert.equal(viewers.length, 2);
  });

  test("settles ready once the viewer its components share is ready", async() => {
    const { shared, viewers, resolve } = createViewers();
    resolve("asset").attach();
    let settled = false;
    const ready = shared.ready({ id: "asset", kind: "voxelmap" })
      .then(() => {
        settled = true;
      });

    await Promise.resolve();
    assert.equal(settled, false);
    viewers[0].loaded.resolve();
    await ready;
    assert.equal(viewers.length, 1);
  });
});
