// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  type Actor,
  Behavior,
  EditorPreview,
  SceneProperty,
  ScriptDefinition,
  type ScriptData
} from "../../../src/index.ts";
import {
  ComponentDefinitions,
  SceneInstance,
  sceneTemplates,
  type ComponentDefinition,
  type SceneActorFile,
  type SceneBindingFile,
  type SceneComponentFile
} from "../../../src/systems/scene/file/index.ts";
import { HeadlessWorld } from "../../../src/systems/HeadlessWorld.ts";
import {
  createActorFile,
  createComponentFile,
  createPrefabInstance,
  createPrefabs,
  createTemplateFile
} from "../../helpers/scene/sceneFile.ts";
import {
  createInstance,
  TagComponent,
  type CreateInstanceOptions
} from "../../helpers/scene/sceneInstance.ts";

class Door extends Behavior {}

class IronDoor extends Door {}

class Lever extends Behavior {
  owner: Actor | null = null;
  door: Door | null = null;
  next: Lever | null = null;
  tag: TagComponent | null = null;
  seenInAwake: unknown = null;

  awake() {
    this.seenInAwake = this.door;
  }
}
SceneProperty({ type: "Actor" })(Lever.prototype, "owner");
SceneProperty({ type: Door })(Lever.prototype, "door");
SceneProperty({ type: () => Lever })(Lever.prototype, "next");
SceneProperty({ type: TagComponent })(Lever.prototype, "tag");
EditorPreview()(Lever);

// CONSTANTS
const kScripts = new ScriptDefinition();
const kPreviewDefinition: ComponentDefinition<ScriptData, Behavior<any>> = {
  type: "Script",
  previewable: true,
  parse: (data) => kScripts.parse(data),
  create: (actor, data, context) => kScripts.createPreview(actor, data, { Lever }, context),
  relink: (component, bindings) => kScripts.relink(component, bindings)
};

function script(
  id: string,
  behavior: string,
  references: Record<string, SceneBindingFile> = {}
): SceneComponentFile {
  return {
    ...createComponentFile(id, "Script", { behavior }),
    bindings: Object.fromEntries(
      Object.entries(references).map(([name, binding]) => [`property:${name}`, binding])
    )
  };
}

function play(
  options: CreateInstanceOptions
) {
  const setup = createInstance({
    mode: "play",
    definitions: [new ScriptDefinition({ Door, IronDoor, Lever })],
    ...options
  });
  for (const { actor } of setup.tree.walk()) {
    actor.awake();
  }

  return {
    ...setup,
    component: (id: string) => setup.instance.component(id),
    lever(id: string): Lever {
      const lever = setup.instance.component(id);
      assert.ok(lever instanceof Lever, id);

      return lever;
    }
  };
}

function gate(): SceneActorFile[] {
  return [
    createActorFile("lever", {
      components: [
        script("pull", "Lever", {
          owner: { actor: "door" },
          door: { component: "hinge" }
        })
      ]
    }),
    createActorFile("door", { components: [script("hinge", "Door")] })
  ];
}

describe("script references", () => {
  test("hold the actor or component they name before awake, whichever is built first", () => {
    const { actor, component, lever, warnings } = play({
      actors: [
        ...gate(),
        createActorFile("chain", {
          components: [
            script("link", "Lever", {
              door: { component: "vault" },
              next: { component: "pull" },
              tag: { component: "label" }
            }),
            script("vault", "IronDoor"),
            createComponentFile("label", "Tag")
          ]
        })
      ]
    });
    const pull = lever("pull");
    assert.equal(pull.owner, actor("door"));
    assert.equal(pull.door, component("hinge"));
    assert.equal(pull.seenInAwake, pull.door);
    const link = lever("link");
    assert.deepEqual(
      [link.door, link.next, link.tag, link.owner],
      [component("vault"), pull, component("label"), null]
    );
    assert.equal(warnings.length, 0);
  });

  test("are null with a warning when the target is missing or of another class", () => {
    const { lever, warnings } = play({
      actors: [
        createActorFile("lever", {
          components: [
            script("pull", "Lever", {
              owner: { actor: "gone" },
              door: { component: "pull" },
              next: { actor: "lever" },
              tag: { component: "gone" }
            })
          ]
        })
      ]
    });
    const { owner, door, next, tag } = lever("pull");
    assert.deepEqual([owner, door, next, tag], [null, null, null, null]);
    assert.equal(warnings.length, 4);
  });

  test("stay inside each prefab instance, which an override can point at the scene that holds it", () => {
    const { actor, component, lever } = play({
      prefabs: createPrefabs({ gate: gate() }),
      actors: [
        createPrefabInstance("a", "gate"),
        createPrefabInstance("b", "gate", {
          components: {
            pull: {
              bindings: {
                "property:owner": { actor: "hall" },
                "property:door": { component: "a/hinge" }
              }
            }
          }
        }),
        createActorFile("hall")
      ]
    });
    assert.equal(lever("a/pull").owner, actor("a/door"));
    assert.equal(lever("a/pull").door, component("a/hinge"));
    assert.equal(lever("b/pull").owner, actor("hall"));
    assert.equal(lever("b/pull").door, component("a/hinge"));
  });

  test("to the root of a template reach the instance", () => {
    const { actor, lever } = play({
      templates: sceneTemplates({
        templates: [
          createTemplateFile("gate", {
            components: [script("own", "Lever", { owner: { actor: "gate" } })],
            actors: [
              createActorFile("handle", {
                components: [
                  script("pull", "Lever", {
                    owner: { actor: "gate" },
                    next: { component: "own" }
                  })
                ]
              })
            ]
          })
        ]
      }),
      actors: [createActorFile("north", { template: { id: "gate" } })]
    });
    assert.equal(lever("north/own").owner, actor("north"));
    assert.equal(lever("north/pull").owner, actor("north"));
    assert.equal(lever("north/pull").next, lever("north/own"));
  });

  test("reach the actors kept from another scene, and their components", () => {
    const world = new HeadlessWorld();
    const components = new ComponentDefinitions().register(new ScriptDefinition({ Door, Lever }));
    const [lever, door] = gate();
    const [previous, next] = [1, 2].map(() => new SceneInstance({
      world,
      mode: "play",
      components,
      assets: { resolve: () => null as never }
    }));
    previous.add([door]);
    next.add([door, lever]);
    next.actor("lever")?.awake();
    const pull = next.component("pull");
    assert.ok(pull instanceof Lever);
    assert.equal(next.component("hinge"), null);
    assert.equal(pull.owner, previous.actor("door"));
    assert.equal(pull.door, previous.component("hinge"));
  });

  test("of a preview follow their target when it is built again, even both ways", () => {
    const label = createComponentFile("label", "Tag");
    const { instance, actor, component, lever } = play({
      mode: "edit",
      previewing: () => true,
      definitions: [kPreviewDefinition],
      actors: [
        createActorFile("left", {
          components: [
            script("a", "Lever", {
              owner: { actor: "right" },
              next: { component: "b" },
              tag: { component: "label" }
            })
          ]
        }),
        createActorFile("right", {
          components: [label, script("b", "Lever", { next: { component: "a" } })]
        })
      ]
    });
    function assertLinked() {
      assert.equal(lever("a").owner, actor("right"));
      assert.equal(lever("a").next, component("b"));
      assert.equal(lever("a").tag, component("label"));
      assert.equal(lever("b").next, component("a"));
    }
    assertLinked();
    instance.rebuildComponent("right", label);
    assertLinked();
    instance.refreshPreview(["left", "right"]);
    assertLinked();

    const kept = lever("a");
    instance.remove("right");
    instance.add([
      createActorFile("right", {
        components: [label, script("b", "Lever", { next: { component: "a" } })]
      })
    ]);
    actor("right").awake();
    assert.equal(lever("a"), kept);
    assertLinked();
  });
});
