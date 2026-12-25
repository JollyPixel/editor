// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { EnvironmentDocument } from "@jolly-pixel/asset.environment/client";
import {
  ENVIRONMENT_CAPABILITY_TABLE,
  EnvironmentEdits
} from "@jolly-pixel/editor.environment";
import { Systems } from "@jolly-pixel/ecs";
import { CommandHistory } from "@jolly-pixel/history";
import { FakeGrants } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import { LinkedEnvironment } from "#src/features/environment/LinkedEnvironment.ts";
import {
  SCENE_HISTORY_SCOPE,
  type SceneHistoryScope
} from "#src/features/history/sceneHistory.ts";

// CONSTANTS
const kDusk = { kind: "exp2", color: "#30203a", density: 0.04 } as const;
const kNone = { kind: "none" };

function createLinked() {
  const dusk = new EnvironmentDocument();
  const documents = new Map([["dusk", dusk], ["noon", new EnvironmentDocument()]]);
  const released: string[] = [];
  const synced = Promise.withResolvers<void>();
  const history = new CommandHistory<SceneHistoryScope>({ limit: 10 });
  const linked = new LinkedEnvironment({
    history,
    open: (assetId) => {
      const document = documents.get(assetId);
      if (document === undefined) {
        return null;
      }
      const edits = new EnvironmentEdits(document, new FakeGrants(ENVIRONMENT_CAPABILITY_TABLE));

      return {
        document,
        edits,
        ready: synced.promise,
        release: () => {
          edits.dispose();
          released.push(assetId);
        }
      };
    }
  });
  function link(
    id: string
  ): void {
    linked.link({ id, kind: "environment" });
  }

  return {
    dusk,
    documents,
    released,
    synced,
    linked,
    link,
    undo: () => history.undo(SCENE_HISTORY_SCOPE)
  };
}

describe("LinkedEnvironment", () => {
  test("follows the linked environment, previews included, and the default preset without one", () => {
    const { dusk, released, linked, link } = createLinked();
    let changes = 0;
    linked.subscribe("change", () => changes++);
    assert.deepEqual([linked.edits, linked.file], [null, Systems.ENVIRONMENT_PRESETS.default]);

    link("dusk");
    assert.equal(changes, 1);

    linked.edits?.preview({ fog: kDusk });
    assert.deepEqual([linked.file.fog, dusk.file.fog], [kDusk, kNone]);
    assert.equal(changes, 2);

    link("noon");
    assert.deepEqual(released, ["dusk"]);
    linked.link(null);
    assert.deepEqual(released, ["dusk", "noon"]);
    assert.equal(linked.edits, null);
    assert.deepEqual(linked.file, Systems.ENVIRONMENT_PRESETS.default);
  });

  test("is ready at once without an environment, else once its document is", async() => {
    const { synced, linked, link } = createLinked();
    await linked.ready;
    let ready = false;

    link("dusk");
    const waiting = linked.ready.then(() => {
      ready = true;
    });
    await Promise.resolve();
    assert.equal(ready, false);

    synced.resolve();
    await waiting;
    assert.equal(ready, true);
  });

  test("is ready when the environment fails to load", async() => {
    const { synced, linked, link } = createLinked();

    link("dusk");
    synced.reject(new Error("offline"));

    await linked.ready;
  });

  test("opens an environment again after a failed open", () => {
    const { documents, linked, link } = createLinked();

    link("night");
    assert.equal(linked.edits, null);

    documents.set("night", new EnvironmentDocument());
    link("night");
    assert.notEqual(linked.edits, null);
  });

  test("undoes an environment change through the scene history until it is unlinked", () => {
    const { dusk, linked, link, undo } = createLinked();
    link("dusk");

    linked.edits?.commit({ fog: kDusk });
    assert.deepEqual(dusk.file.fog, kDusk);
    assert.equal(undo(), true);
    assert.deepEqual(dusk.file.fog, kNone);

    linked.dispose();
    dusk.change({ fog: kDusk });
    assert.equal(undo(), false);
  });
});
