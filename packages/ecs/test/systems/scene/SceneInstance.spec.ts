// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  LayerMask,
  RenderHints
} from "../../../src/actor/index.ts";
import {
  createInstance,
  TAG_DEFINITION
} from "../../helpers/scene/sceneInstance.ts";
import {
  createActorFile,
  createComponentFile,
  transformAt
} from "../../helpers/scene/sceneFile.ts";

describe("SceneInstance actors", () => {
  test("are built in tree order with the state of their file, then written to", () => {
    const { tree, instance, actor } = createInstance();
    instance.add([
      createActorFile("root", {
        name: "Root",
        transform: {
          position: { x: 1, y: 2, z: 3 },
          rotation: { x: 0, y: 90, z: 0 },
          scale: { x: 2, y: 2, z: 2 }
        }
      }),
      createActorFile("child", { parentId: "root", visible: false, layers: 0b110 })
    ]);
    instance.add([createActorFile("late", { parentId: "root" })]);
    const [root, child, late] = ["root", "child", "late"].map(actor);
    assert.deepEqual([tree.children, root.children], [[root], [child, late]]);
    assert.deepEqual([...instance.actorIds()], ["root", "child", "late"]);
    assert.equal(instance.actorId(child), "child");
    assert.deepEqual([root.name, root.transform.visible], ["Root", true]);
    assert.equal(root.layers, LayerMask.DEFAULT);
    const { position, eulerAngles, scale } = root.transform.local;
    assert.deepEqual([position, scale], [{ x: 1, y: 2, z: 3 }, { x: 2, y: 2, z: 2 }]);
    assert.ok(Math.abs(eulerAngles.y - (Math.PI / 2)) < 1e-9);
    assert.deepEqual(child.transform.global.position, { x: 1, y: 2, z: 3 });
    assert.deepEqual([child.transform.visible, child.layers.bits], [false, 0b110]);

    const file = { name: "Renamed", visible: true, transform: transformAt(4, 0, 0) };
    instance.write("child", { ...file, layers: 0b1000 });
    assert.deepEqual([child.name, child.transform.visible], ["Renamed", true]);
    assert.deepEqual(child.transform.local.position, { x: 4, y: 0, z: 0 });
    assert.equal(child.layers.bits, 0b1000);
    instance.write("child", file);
    assert.equal(child.layers, LayerMask.DEFAULT);
  });

  test("are skipped with a warning when their id is taken or their parent was not built", () => {
    const { instance, warnings } = createInstance({
      actors: [
        createActorFile("orphan", { parentId: "missing" }),
        createActorFile("grandchild", { parentId: "orphan" }),
        createActorFile("twin"),
        createActorFile("twin")
      ]
    });
    assert.deepEqual([...instance.actorIds()], ["twin"]);
    assert.equal(warnings.length, 3);
  });

  test("are moved keeping their local position, removed with their subtree or cleared", () => {
    const { tree, instance, actor } = createInstance({
      actors: [
        createActorFile("kept", { transform: transformAt(5, 0, 0) }),
        createActorFile("parent"),
        createActorFile("child", {
          parentId: "parent",
          transform: transformAt(1, 0, 0),
          components: [createComponentFile("tag", "Tag")]
        })
      ]
    });
    const [kept, parent, child] = ["kept", "parent", "child"].map(actor);
    instance.reparent("child", "kept");
    assert.equal(child.parent, kept);
    assert.equal(child.transform.global.position.x, 6);
    instance.reparent("child", null);
    assert.equal(child.parent, null);
    instance.reparent("child", "parent");
    const tag = instance.component("tag");
    const dropped: unknown[] = [];
    instance.on("componentDropped", (component) => dropped.push(component));
    instance.remove("parent");
    assert.deepEqual([parent.status, child.status], ["destroyed", "destroyed"]);
    assert.equal(instance.actor("child"), null);
    assert.equal(instance.component("tag"), null);
    assert.deepEqual(dropped, [tag]);
    assert.deepEqual(tree.children, [kept]);
    instance.clear();
    assert.deepEqual(tree.children, []);
    assert.deepEqual([...instance.actorIds()], []);
  });

  test("ignore an id that was not built", () => {
    const { tree, instance } = createInstance();
    instance.write("ghost", createActorFile("ghost"));
    instance.reparent("ghost", null);
    instance.remove("ghost");
    instance.rebuildComponent("ghost", createComponentFile("tag", "Tag"));
    assert.deepEqual([...instance.anchors("ghost")], []);
    assert.equal(instance.findAnchor("ghost", { component: "tag", key: "spawn" }), null);
    assert.equal(instance.component("tag"), null);
    assert.deepEqual(tree.children, []);
  });

  test("take their render hints over the ones of their parent, in play mode only", () => {
    const actors = [
      createActorFile("level", { render: { static: true } }),
      createActorFile("crate", { parentId: "level", render: { batch: true } }),
      createActorFile("door", { parentId: "level", render: { static: false } }),
      createActorFile("wall", { parentId: "level", render: { static: true } }),
      createActorFile("free")
    ];
    const { actor } = createInstance({ mode: "play", actors });
    assert.deepEqual(actor("level").render, new RenderHints(true, false));
    assert.deepEqual(actor("crate").render, new RenderHints(true, true));
    assert.deepEqual(actor("door").render, new RenderHints(false, false));
    assert.equal(actor("wall").render, actor("level").render);
    assert.equal(actor("free").render, RenderHints.NONE);
    assert.equal(createInstance({ actors }).actor("level").render, RenderHints.NONE);
  });
});

describe("SceneInstance components", () => {
  test("are built from parsed data with their asset slots, and mapped by file id", () => {
    const { instance, resolved, actor, tag } = createInstance();
    const built: string[] = [];
    instance.on("componentBuilt", ({ id, actorId }) => built.push(`${actorId}/${id}`));
    const map = { id: "map-1", kind: "texture" };
    instance.add([
      createActorFile("actor", {
        components: [
          createComponentFile("labelled", "Tag", { label: "sun" }, { map, empty: null }),
          createComponentFile("invalid", "Tag", { label: 4 })
        ]
      })
    ]);
    assert.deepEqual([...actor("actor").components], [tag("labelled"), tag("invalid")]);
    assert.deepEqual([tag("labelled").label, tag("invalid").label], ["sun", "default"]);
    assert.deepEqual(built, ["actor/labelled", "actor/invalid"]);
    const { mode, assets } = tag("labelled").built;
    assert.equal(mode, "edit");
    assert.equal(assets.resolve("map"), "value:map-1");
    assert.equal(assets.resolve("empty"), null);
    assert.equal(assets.resolve("absent"), null);
    assert.deepEqual(resolved, [map]);
  });

  test("of an unknown type are skipped, with a warning in play mode only", () => {
    for (const [mode, warned] of [["play", 1], ["edit", 0]] as const) {
      const { instance, actor, warnings } = createInstance({
        mode,
        actors: [
          createActorFile("actor", { components: [createComponentFile("unknown", "Particles")] })
        ]
      });
      assert.equal(instance.component("unknown"), null);
      assert.deepEqual([...actor("actor").components], []);
      assert.equal(warnings.length, warned);
    }
  });

  test("are rebuilt in place of the one with the same id", () => {
    const { instance, actor, tag } = createInstance({
      actors: [
        createActorFile("actor", {
          components: [createComponentFile("tag", "Tag", { label: "old" })]
        })
      ]
    });
    const old = tag("tag");
    instance.rebuildComponent("actor", createComponentFile("tag", "Tag", { label: "new" }));
    assert.equal(tag("tag").label, "new");
    assert.deepEqual([...actor("actor").components], [tag("tag")]);
    assert.equal(old.status, "destroyed");
  });
});

describe("SceneInstance preview", () => {
  function createPreview(
    previewed: Set<string>,
    mode: "edit" | "play" = "edit"
  ) {
    return createInstance({
      mode,
      definitions: [{
        ...TAG_DEFINITION,
        type: "Moving",
        previewable: true,
        create: (actor, label, context) => (
          context.preview ? TAG_DEFINITION.create(actor, label, context) : null
        )
      }],
      previewing: (actorId) => previewed.has(actorId),
      actors: [
        createActorFile("platform", {
          components: [createComponentFile("move", "Moving"), createComponentFile("tag", "Tag")]
        }),
        createActorFile("door", { components: [createComponentFile("open", "Moving")] })
      ]
    });
  }

  test("builds the previewable components of the previewed actors, after the others", () => {
    const { instance, actor, tag } = createPreview(new Set(["platform"]));
    assert.equal(instance.component("open"), null);
    assert.equal(tag("tag").built.preview, true);
    assert.deepEqual([...actor("platform").components], [tag("tag"), tag("move")]);
    assert.deepEqual(
      Array.from(instance.components(), ({ id, preview }) => [id, preview]),
      [["tag", false], ["move", true]]
    );
    assert.deepEqual(Array.from(instance.previewedComponents(), ({ id }) => id), ["move"]);
    const moving = tag("move");
    instance.rebuildComponent("platform", createComponentFile("tag", "Tag"));
    assert.equal(moving.status, "destroyed");
    assert.deepEqual([...actor("platform").components], [tag("tag"), tag("move")]);
  });

  test("never previews a scene built for play", () => {
    const { instance, tag } = createPreview(new Set(["platform"]), "play");
    assert.equal(instance.component("move"), null);
    assert.equal(tag("tag").built.preview, false);
  });

  test("starts or stops with the actors it is refreshed for", () => {
    const previewed = new Set<string>();
    const { instance, tag } = createPreview(previewed);
    const sibling = tag("tag");
    previewed.add("platform").add("door");
    instance.refreshPreview(["platform"]);
    const moving = tag("move");
    assert.equal(instance.component("open"), null);
    assert.equal(tag("tag"), sibling);
    previewed.clear();
    instance.refreshPreview(["platform"]);
    assert.equal(instance.component("move"), null);
    assert.equal(moving.status, "destroyed");
    assert.deepEqual([...instance.previewedComponents()], []);
  });
});
