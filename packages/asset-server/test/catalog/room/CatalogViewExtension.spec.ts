// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  Client,
  LoopbackTransport,
  Server
} from "@jolly-pixel/network";

// Import Internal Dependencies
import {
  CATALOG_VIEW_ROOM,
  CatalogViewExtension
} from "#src/index.ts";
import {
  CatalogClient,
  CatalogRejectedError
} from "#src/client/index.ts";
import {
  assetProject,
  type AssetProject
} from "../../helpers/project.ts";
import { waitFor } from "../../helpers/waitFor.ts";

interface ViewHarness extends AsyncDisposable {
  readonly project: AssetProject;
  readonly ids: Record<"map" | "grass" | "stone" | "other", string>;
  viewer(): Promise<CatalogClient>;
  visible(viewer: CatalogClient): string[];
}

async function viewHarness(
  scoped = true
): Promise<ViewHarness> {
  await using stack = new AsyncDisposableStack();
  const project = stack.use(await assetProject());
  const { assetId: grass } = await project.create("textures/grass.png", "grass");
  const { assetId: stone } = await project.create("textures/stone.png", "stone");
  const ids = {
    grass,
    stone,
    other: await project.link("other.link"),
    map: await project.link("map.link", grass)
  };

  const server = new Server();
  stack.defer(() => server.close());
  server.register(new CatalogViewExtension({
    catalog: project.backend.catalog,
    scope: () => (scoped ? ids.map : null)
  }));
  const transport = new LoopbackTransport({ server });
  const owned = stack.move();

  return {
    project,
    ids,
    async viewer() {
      const client = new Client({
        socket: () => transport.connect()
      });
      owned.defer(() => client.destroy());

      return CatalogClient.connect(client, { room: CATALOG_VIEW_ROOM });
    },
    visible: (viewer) => Object.entries(ids)
      .filter(([, assetId]) => viewer.record(assetId) !== undefined)
      .map(([name]) => name)
      .sort(),
    [Symbol.asyncDispose]: () => owned.disposeAsync()
  };
}

describe("CatalogViewExtension", () => {
  test("shows a viewer only its asset and the dependency closure as links change", async() => {
    await using harness = await viewHarness();
    const { map, grass, stone } = harness.ids;
    const view = await harness.viewer();
    assert.deepEqual(harness.visible(view), ["grass", "map"]);

    await harness.project.update(map, stone);
    await waitFor(() => view.record(stone) !== undefined);

    assert.deepEqual(harness.visible(view), ["map", "stone"]);
    assert.deepEqual(view.dependencies.listDependencies(map).map(({ id }) => id), [stone]);
    assert.strictEqual(view.record(grass), undefined);
  });

  test("shows nothing to a viewer without a scope", async() => {
    await using harness = await viewHarness(false);

    assert.deepEqual(harness.visible(await harness.viewer()), []);
  });

  test("forwards no change of an asset outside the closure", async() => {
    await using harness = await viewHarness();
    const { map, other, grass, stone } = harness.ids;
    const view = await harness.viewer();
    let changes = 0;
    view.on("change", () => changes++);

    await harness.project.update(other, grass);
    await harness.project.update(map, `${grass},${stone}`);
    await waitFor(() => view.record(stone) !== undefined);

    assert.equal(changes, 1);
    assert.equal(view.record(other), undefined);
  });

  test("keeps the other viewers of an asset in step after one leaves", async() => {
    await using harness = await viewHarness();
    const { map, stone } = harness.ids;
    const leaving = await harness.viewer();
    const staying = await harness.viewer();
    leaving.dispose();

    await harness.project.update(map, stone);
    await waitFor(() => staying.record(stone) !== undefined);

    assert.deepEqual(harness.visible(staying), ["map", "stone"]);
  });

  test("rejects every command", async() => {
    await using harness = await viewHarness();
    const view = await harness.viewer();

    await assert.rejects(view.remove(harness.ids.map), CatalogRejectedError);
  });
});
