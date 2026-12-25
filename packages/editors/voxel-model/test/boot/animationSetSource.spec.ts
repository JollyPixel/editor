// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  AnimationDocument,
  voxelAnimationDocumentKind
} from "@jolly-pixel/asset.voxel-animation/client";
import type { EditorSession } from "@jolly-pixel/editor.host";
import { FakeGrants } from "@jolly-pixel/network/testing";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import {
  sessionAnimationSets,
  setName
} from "#src/boot/animationSetSource.ts";
import { ANIMATION_SET_CAPABILITY_TABLE } from "#src/access/AnimationSetAccess.ts";

function createSource(
  modelPath = "models/Knight.voxelmodel.json"
) {
  const calls: unknown[][] = [];
  const records = [
    { id: "model", kind: "voxelmodel", path: modelPath },
    { id: "walk", kind: "voxelanimation", path: "animations/Walk.voxelanim.json" }
  ];
  const catalog = Object.assign(
    new Emitter<Record<"change" | "dependencies" | "rights", () => void>>(),
    {
      record: (id: string) => records.find((record) => record.id === id),
      records: () => records.values(),
      can: (action: string) => action === "catalog:rename",
      listDependents: (id: string) => (id === "walk" ? ["model", "scene"] : []),
      create: (...asset: unknown[]) => {
        calls.push(asset);

        return Promise.resolve("new");
      },
      rename: (...asset: unknown[]) => {
        calls.push(asset);

        return Promise.resolve();
      }
    }
  );
  const document = new AnimationDocument();
  const grants = new FakeGrants(ANIMATION_SET_CAPABILITY_TABLE);
  const session = {
    catalog,
    target: { record: { id: "model" } },
    assets: {
      open: (_kind: unknown, id: string) => {
        calls.push(["open", id]);

        return { document, room: null, release: () => calls.push(["release"]) };
      }
    }
  };
  const access = {
    follow: () => Object.assign(grants, { dispose: () => calls.push(["dispose"]) })
  };

  return {
    calls,
    catalog,
    document,
    source: sessionAnimationSets(
      session as unknown as EditorSession,
      voxelAnimationDocumentKind(),
      access as unknown as Parameters<typeof sessionAnimationSets>[2]
    )
  };
}

describe("sessionAnimationSets", () => {
  test("creates and renames sets in the animations folder, whatever the name holds", async() => {
    const { calls, source } = createSource();
    const options = { kind: "voxelanimation", onConflict: "suffix" };

    assert.deepEqual(await source.create(" Walk/Run "), { id: "new", kind: "voxelanimation" });
    await source.create("  ");
    await source.createOwn();
    await source.rename("walk", "Jog");

    assert.deepEqual(calls, [
      ["animations/Walk-Run.voxelanim.json", null, options],
      ["animations/Animation set.voxelanim.json", null, options],
      ["animations/Knight.voxelanim.json", null, options],
      ["walk", "animations/Jog.voxelanim.json"]
    ]);
  });

  test("falls back to a generic name for a model file without one", async() => {
    const { calls, source } = createSource(".voxelmodel.json");

    await source.createOwn();

    assert.equal(calls[0][0], "animations/Model animations.voxelanim.json");
  });

  test("lists the project's sets with their users and the catalog's rights", () => {
    const { source } = createSource();

    assert.deepEqual([...source.records()], [{ id: "walk", kind: "voxelanimation", name: "Walk" }]);
    assert.equal(source.countUsers("walk"), 2);
    assert.deepEqual([source.canCreate(), source.canRename()], [false, true]);
    assert.equal(setName("odd.txt"), "odd.txt");
  });

  test("opens a set with its grants and releases both", () => {
    const { calls, document, source } = createSource();

    const lease = source.open("walk");
    assert.equal(lease.document, document);
    lease.release();

    assert.deepEqual(calls, [["open", "walk"], ["dispose"], ["release"]]);
  });

  test("tells about catalog changes until unsubscribed", () => {
    const { catalog, source } = createSource();
    const events = ["change", "dependencies", "rights"] as const;
    let changes = 0;
    const unsubscribe = source.subscribe(() => changes++);

    events.forEach((event) => catalog.emit(event));
    unsubscribe();
    events.forEach((event) => catalog.emit(event));

    assert.equal(changes, 3);
  });
});
