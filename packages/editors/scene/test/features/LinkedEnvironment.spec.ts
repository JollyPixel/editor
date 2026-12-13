// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  EnvironmentDocument,
  type EnvironmentCommand
} from "@jolly-pixel/asset.environment/client";
import type { SceneEnvironmentJSON } from "@jolly-pixel/asset.scene/client";
import {
  ENVIRONMENT_CAPABILITY_TABLE,
  EnvironmentEdits,
  type EnvironmentCapability,
  type EnvironmentEditsLease
} from "@jolly-pixel/editor.environment";
import { Systems } from "@jolly-pixel/ecs";
import { CommandHistory } from "@jolly-pixel/history";
import type { RoomGrantsEventMap } from "@jolly-pixel/network/client";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import { LinkedEnvironment } from "../../src/features/environment/LinkedEnvironment.ts";
import {
  SCENE_HISTORY_SCOPE,
  type SceneHistoryScope
} from "../../src/features/history/sceneHistory.ts";

// CONSTANTS
const kDusk = { kind: "exp2", color: "#30203a", density: 0.04 } as const;

class FullAccess extends Emitter<
  RoomGrantsEventMap<EnvironmentCommand["action"], EnvironmentCapability>
> {
  current = ENVIRONMENT_CAPABILITY_TABLE.full;
}

class Environments {
  readonly documents = new Map<string, EnvironmentDocument>();
  readonly released: string[] = [];
  readonly synced = Promise.withResolvers<void>();

  constructor(
    ...assetIds: string[]
  ) {
    for (const assetId of assetIds) {
      this.documents.set(assetId, new EnvironmentDocument());
    }
  }

  open = (assetId: string): EnvironmentEditsLease | null => {
    const document = this.documents.get(assetId);
    if (document === undefined) {
      return null;
    }

    const edits = new EnvironmentEdits(document, new FullAccess());

    return {
      document,
      edits,
      ready: this.synced.promise,
      release: () => {
        edits.dispose();
        this.released.push(assetId);
      }
    };
  };
}

function createLinked(
  environments: Environments
): {
  linked: LinkedEnvironment;
  history: CommandHistory<SceneHistoryScope>;
} {
  const history = new CommandHistory<SceneHistoryScope>({ limit: 10 });
  const linked = new LinkedEnvironment({
    open: environments.open,
    history
  });

  return { linked, history };
}

function environmentReference(
  id: string
): SceneEnvironmentJSON {
  return {
    id,
    kind: "environment"
  };
}

describe("LinkedEnvironment", () => {
  test("shows the default preset until an environment is linked", () => {
    const { linked } = createLinked(new Environments("dusk"));

    assert.equal(linked.edits, null);
    assert.deepEqual(linked.file, Systems.ENVIRONMENT_PRESETS.default);
  });

  test("follows the linked environment, previews included", () => {
    const environments = new Environments("dusk");
    const { linked } = createLinked(environments);
    let changes = 0;
    linked.subscribe("change", () => changes++);

    linked.link(environmentReference("dusk"));
    assert.notEqual(linked.edits, null);
    assert.equal(changes, 1);

    assert.ok(linked.edits);
    linked.edits.preview({ fog: kDusk });
    assert.deepEqual(linked.file.fog, kDusk);
    const duskDocument = environments.documents.get("dusk");
    assert.ok(duskDocument);
    assert.deepEqual(duskDocument.file.fog, { kind: "none" });
    assert.equal(changes, 2);
  });

  test("is ready once the linked environment's document is", async() => {
    const environments = new Environments("dusk");
    const { linked } = createLinked(environments);
    let ready = false;

    linked.link(environmentReference("dusk"));
    const waiting = linked.ready.then(() => {
      ready = true;
    });
    await Promise.resolve();
    assert.equal(ready, false);

    environments.synced.resolve();
    await waiting;
    assert.equal(ready, true);
  });

  test("is ready at once without a linked environment, or when it fails to load", async() => {
    const environments = new Environments("dusk");
    const { linked } = createLinked(environments);
    await linked.ready;

    linked.link(environmentReference("dusk"));
    environments.synced.reject(new Error("offline"));
    await linked.ready;
  });

  test("releases the previous environment when the link changes or clears", () => {
    const environments = new Environments("dusk", "noon");
    const { linked } = createLinked(environments);

    linked.link(environmentReference("dusk"));
    linked.link(environmentReference("noon"));
    assert.deepEqual(environments.released, ["dusk"]);

    linked.link(null);
    assert.deepEqual(environments.released, ["dusk", "noon"]);
    assert.equal(linked.edits, null);
    assert.deepEqual(linked.file, Systems.ENVIRONMENT_PRESETS.default);
  });

  test("opens an environment again after a failed open", () => {
    const environments = new Environments();
    const { linked } = createLinked(environments);

    linked.link(environmentReference("dusk"));
    assert.equal(linked.edits, null);

    environments.documents.set("dusk", new EnvironmentDocument());
    linked.link(environmentReference("dusk"));
    assert.notEqual(linked.edits, null);
  });

  test("undoes an environment change through the scene history", () => {
    const environments = new Environments("dusk");
    const { linked, history } = createLinked(environments);
    const document = environments.documents.get("dusk");
    assert.ok(document);

    linked.link(environmentReference("dusk"));
    assert.ok(linked.edits);
    linked.edits.commit({ fog: kDusk });
    assert.deepEqual(document.file.fog, kDusk);

    assert.equal(history.undo(SCENE_HISTORY_SCOPE), true);
    assert.deepEqual(document.file.fog, { kind: "none" });
  });

  test("stops recording an environment once it is unlinked", () => {
    const environments = new Environments("dusk");
    const { linked, history } = createLinked(environments);
    const document = environments.documents.get("dusk");
    assert.ok(document);

    linked.link(environmentReference("dusk"));
    linked.dispose();
    document.change({ fog: kDusk });

    assert.equal(history.undo(SCENE_HISTORY_SCOPE), false);
  });
});
