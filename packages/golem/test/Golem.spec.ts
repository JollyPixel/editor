// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { SCENE_SELECTION_PRESENCE_KEY } from "@jolly-pixel/asset.scene/client";
import type { SceneAsset } from "@jolly-pixel/asset.scene/golem";
import type { MapSummary } from "@jolly-pixel/asset.voxel-map/golem";
import {
  AssetClosedError,
  CommandDeniedError,
  KindMismatchError,
  UnknownAssetError
} from "@jolly-pixel/golem.kit";
import {
  OPEN_ASSETS_KEY,
  parseAgentChatActivity
} from "@jolly-pixel/server";

// Import Internal Dependencies
import { Golem } from "#src/peer/Golem.ts";
import { golemTarget } from "#src/peer/GolemConnectOptions.ts";
import { GolemDisconnectedError } from "#src/peer/errors/GolemDisconnectedError.ts";
import { GolemTokenRefusedError } from "#src/peer/errors/GolemTokenRefusedError.ts";
import {
  STUDIO_SUITE,
  ServedStudio,
  openListed,
  peerNamed,
  until
} from "./helpers/ServedStudio.ts";

async function createScene(
  golem: Golem,
  name = "level"
): Promise<{ scene: SceneAsset; sun: { id: string; }; }> {
  const scene = await golem.open(
    await golem.catalog.create(`scenes/${name}.scene.json`, null),
    "scene"
  );
  const [sun] = await scene.addActors({ actors: [{ name: "Sun" }] });
  await scene.settled();

  return { scene, sun };
}

function renamed(
  id: string
) {
  return { action: "node-renamed", id, name: "Moon" };
}

function openIds(
  golem: Golem
): string[] {
  return golem.status().assets.map(({ assetId }) => assetId);
}

describe("Golem", STUDIO_SUITE, () => {
  test("shows its edits, focus and activity to people until it closes the asset", async() => {
    await using studio = await ServedStudio.open();
    const golem = await studio.golem("Bob");
    const watcher = await studio.golem("Bob", "Watcher");
    const chat = await studio.chat("Bob");
    const { scene, sun } = await createScene(golem);
    const { scene: other } = await createScene(golem, "other");
    const seen = await openListed(watcher, scene.id);
    const seenOther = await openListed(watcher, other.id);
    const activity = { label: "Lighting the night", progress: 0.5 };
    function shown() {
      return {
        scene: peerNamed(seen.peers(), "Builder")?.presence.activity ?? null,
        other: peerNamed(seenOther.peers(), "Builder")?.presence.activity ?? null,
        chat: parseAgentChatActivity(peerNamed(chat.room, "Builder")?.presence),
        catalog: peerNamed(watcher.peers(), "Builder")?.presence[OPEN_ASSETS_KEY]
      };
    }
    async function untilShown(
      expected: ReturnType<typeof shown>
    ): Promise<void> {
      await until(() => JSON.stringify(shown().chat) === JSON.stringify(expected.chat) &&
        JSON.stringify(shown().catalog) === JSON.stringify(expected.catalog));
      assert.deepEqual(shown(), expected);
    }
    const open = [scene.id, other.id];

    await scene.apply([renamed(sun.id)]);
    golem.activity(scene, activity);
    await until(() => seen.tree.actor(sun.id)?.name === "Moon");
    await untilShown({
      scene: activity,
      other: null,
      chat: { ...activity, assetId: scene.id },
      catalog: { open, focused: scene.id }
    });
    const peer = peerNamed(seen.peers(), "Builder");
    assert.equal(peer?.profile.via, "golem");
    assert.equal(peer?.presence[SCENE_SELECTION_PRESENCE_KEY], sun.id);

    golem.activity(other, activity);
    await untilShown({
      scene: null,
      other: activity,
      chat: { ...activity, assetId: other.id },
      catalog: { open, focused: other.id }
    });
    golem.clearActivity();
    await untilShown({ scene: null, other: null, chat: null, catalog: { open, focused: null } });
    golem.activity(other, activity);
    await until(() => shown().chat !== null);
    golem.close(other.id);
    await untilShown({
      scene: null,
      other: null,
      chat: null,
      catalog: { open: [scene.id], focused: null }
    });
    assert.throws(() => golem.activity(other, activity), AssetClosedError);
  });

  test("keeps a blockset open while the agent or a map still holds it", async() => {
    await using studio = await ServedStudio.open();
    const golem = await studio.golem("Alice");
    const mapId = await golem.catalog.create("maps/field.voxelmap.json", null);
    const map = await golem.open(mapId, "voxelmap");
    const { blocksets: [{ assetId: blocksetId }] }: MapSummary = await map.summary();
    assert.ok(blocksetId !== null);
    assert.throws(() => golem.close(blocksetId), AssetClosedError);
    await golem.open(blocksetId, "blockset");

    golem.close(blocksetId);
    assert.deepEqual(openIds(golem), [mapId, blocksetId]);
    const watcher = await studio.golem("Alice", "Watcher");
    await until(() => peerNamed(watcher.peers(), "Builder") !== undefined);
    assert.deepEqual(
      peerNamed(watcher.peers(), "Builder")?.presence[OPEN_ASSETS_KEY],
      { open: [mapId], focused: null }
    );
    golem.close(mapId);
    assert.deepEqual(openIds(golem), []);

    await golem.open(mapId, "voxelmap");
    await golem.open(blocksetId, ["blockset", "scene"]);
    golem.close(mapId);
    assert.deepEqual(openIds(golem), [blocksetId]);
    await assert.rejects(golem.open(mapId, "scene"), KindMismatchError);
    await assert.rejects(golem.open("missing"), UnknownAssetError);
  });

  test("denies an edit its owner's role may not make, before sending it", async() => {
    await using studio = await ServedStudio.open("spectator");
    const { scene: created, sun } = await createScene(await studio.golem("Alice"));
    const golem = await studio.golem("Bob");
    const scene = await openListed(golem, created.id);

    await assert.rejects(scene.apply([renamed(sun.id)]), CommandDeniedError);
    assert.equal(scene.unanswered, 0);
    assert.equal(scene.tree.actor(sun.id)?.name, "Sun");
    assert.equal(golem.role, "spectator");
  });

  test("fails edits and later opens once revoked, or disconnected until it connects again", async() => {
    await using studio = await ServedStudio.open();

    for (const [end, refusal] of [
      ["revoke", GolemTokenRefusedError],
      ["disconnect", GolemDisconnectedError]
    ] as const) {
      const { token, value } = await studio.token("Bob", end);
      const target = { url: studio.url, token: value };
      using golem = await Golem.connect(target);
      const { scene, sun } = await createScene(golem, end);
      const unopenedId = await golem.catalog.create(`scenes/${end}2.scene.json`, null);

      await studio[end]("Bob", token.id);

      await assert.rejects(async() => {
        await scene.apply([renamed(sun.id)]);
        await scene.settled();
      }, refusal);
      await assert.rejects(golem.open(unopenedId, "scene"), refusal);
      assert.deepEqual(openIds(golem), [scene.id]);
      if (end === "revoke") {
        await assert.rejects(Golem.connect(target), refusal);
      }
      else {
        using again = await Golem.connect(target);
        assert.ok(await again.open(unopenedId, "scene"));
      }
    }
  });

  test("stops waiting for the chat when aborted or disposed", async() => {
    await using studio = await ServedStudio.open();
    const golem = await studio.golem("Alice");
    const abort = new AbortController();
    await golem.chat.ready;

    const aborted = golem.chat.next({ signal: abort.signal });
    const disposed = golem.chat.next();
    abort.abort(new Error("enough"));
    await assert.rejects(aborted, /enough/);
    await assert.rejects(golem.chat.next({ signal: abort.signal }), /enough/);
    golem.dispose();
    assert.deepEqual(await disposed, []);
  });
});

test("golemTarget defaults to the environment, and needs a URL and a token", (t) => {
  const env = process.env;
  t.after(() => {
    process.env = env;
  });
  process.env = {
    JOLLY_STUDIO_URL: "http://studio.test",
    JOLLY_GOLEM_TOKEN: "secret",
    JOLLY_PROJECT: "/game"
  };

  assert.deepEqual(golemTarget(), {
    url: new URL("http://studio.test"),
    token: "secret",
    timeoutMs: 10_000,
    projectRoot: "/game"
  });
  assert.throws(() => golemTarget({ url: "" }), /set JOLLY_STUDIO_URL/);
  assert.throws(() => golemTarget({ token: "" }), /set JOLLY_GOLEM_TOKEN/);
});
