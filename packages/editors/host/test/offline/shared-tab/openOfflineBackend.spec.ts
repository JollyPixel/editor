// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { once } from "@openally/emitt";
import { BINARY_KIND } from "@jolly-pixel/asset-server";
import { CatalogClient } from "@jolly-pixel/asset-server/client";
import { parsePeerProfile } from "@jolly-pixel/network/client";

// Import Internal Dependencies
import {
  joinOfflineBackend,
  openOfflineBackend
} from "#src/offline/shared-tab/openOfflineBackend.ts";
import type { OfflineBackend } from "#src/offline/OfflineBackend.ts";
import { openBridgeChannel } from "#src/offline/shared-tab/protocol.ts";

async function openTabs(
  context: TestContext
) {
  const name = `shared-${crypto.randomUUID()}`;
  let loads = 0;
  const options = {
    name,
    project: () => {
      loads++;

      return {
        handlers: [],
        seed: {
          "readme.bin": {
            id: "readme",
            kind: BINARY_KIND,
            content: () => new TextEncoder().encode("hello")
          }
        }
      };
    }
  };
  const owner = await openOfflineBackend(options);
  const follower = await openOfflineBackend(options);
  assert.equal(loads, 1);
  context.after(async() => {
    await follower.close();
    await owner.close();
  });

  return {
    name,
    owner,
    follower
  };
}

async function launchTarget(
  backend: OfflineBackend
): Promise<string | undefined> {
  const [source] = backend.launchSources(BINARY_KIND);

  return (await source.read())?.target.value;
}

describe("openOfflineBackend", () => {
  test("a second tab edits the persistent catalog through its owner, which alone may reset it", async(t) => {
    const { owner, follower } = await openTabs(t);
    const [first, second] = [owner.connect(), follower.connect()];
    const [firstCatalog, secondCatalog] = await Promise.all([
      CatalogClient.connect(first.client),
      CatalogClient.connect(second.client)
    ]);

    assert.deepEqual([owner.persistent, follower.persistent], [true, true]);
    assert.throws(() => follower.reset(), /Only the tab that owns/);

    const changed = once(secondCatalog, "change");
    const id = await firstCatalog.create(
      "second.bin",
      new TextEncoder().encode("second"),
      { kind: BINARY_KIND }
    );
    await changed;
    assert.equal(secondCatalog.record(id)?.path, "second.bin");

    firstCatalog.dispose();
    secondCatalog.dispose();
    first.client.destroy();
    second.client.destroy();
  });

  test("hands the launch catalog of a second tab to its first connection only", async(t) => {
    const { follower } = await openTabs(t);

    assert.equal(await launchTarget(follower), "readme");
    const first = follower.connect();
    const catalog = await first.openCatalog?.(first.client, {});
    assert.equal(catalog?.record("readme")?.kind, BINARY_KIND);
    assert.equal(await launchTarget(follower), "readme");
    const second = follower.connect();
    assert.equal(second.openCatalog, undefined);

    catalog?.dispose();
    first.client.destroy();
    second.client.destroy();
    await follower.close();
    assert.throws(() => follower.connect(), /host is unavailable/);
  });

  test("claims an observer profile for a page that joins as an observer", async(t) => {
    const { name } = await openTabs(t);
    const joining = joinOfflineBackend({
      name,
      observer: true
    });
    const strangers = openBridgeChannel(name);
    strangers.postMessage({
      type: "owner",
      tab: "another tab",
      owner: "not this one"
    });
    const observer = await joining;
    strangers.close();
    const { client } = observer.connect();
    assert.equal(await launchTarget(observer), "readme");

    assert.equal(parsePeerProfile(client.room("lobby").profile).observer, true);

    client.destroy();
    await observer.close();
  });

  test("keeps socket traffic off the shared offline channel", async(t) => {
    const { name, follower } = await openTabs(t);
    const shared = openBridgeChannel(name);
    const types: string[] = [];
    shared.addEventListener("message", ({ data }) => types.push(data.type));
    const { client } = follower.connect();
    const catalog = await CatalogClient.connect(client);

    assert.ok(types.includes("connect"));
    assert.deepEqual(types.filter((type) => type === "send" || type === "event"), []);

    catalog.dispose();
    client.destroy();
    shared.close();
  });
});
