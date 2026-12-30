// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  CommandDeniedError,
  CommandInvalidError,
  CommandRefusedError,
  MAX_BATCH_COMMANDS,
  MAX_UNANSWERED_COMMANDS
} from "@jolly-pixel/golem.kit";

// Import Internal Dependencies
import { SCENE_GOLEM_KIND } from "#src/golem/sceneGolemKind.ts";
import { SCENE_SELECTION_PRESENCE_KEY } from "#src/network/client.ts";
import type { SceneCommand } from "#src/model/types.ts";
import { openScene } from "../helpers/golem.ts";
import {
  at,
  DUSK
} from "../helpers/scene.ts";

// CONSTANTS
const { intents } = SCENE_GOLEM_KIND;
const kPosition = { position: { x: 4, y: 0, z: -2 } };
const kScale = { scale: { x: 2, y: 2, z: 2 } };

function renames(
  id: string,
  count = 1
): SceneCommand[] {
  return Array.from({ length: count }, (_, index) => {
    return { action: "node-renamed", id, name: `Sun ${index}` };
  });
}

async function openFullRoom() {
  const opened = await openScene();
  const { id } = opened.actorNamed("Sun");
  opened.room.holdAnswers();
  for (let sent = 0; sent < MAX_UNANSWERED_COMMANDS; sent += MAX_BATCH_COMMANDS) {
    await opened.scene.apply(renames(id, MAX_BATCH_COMMANDS));
  }

  return { ...opened, held: opened.scene.apply(renames(id)) };
}

describe("SceneAsset intents", () => {
  test("adds, moves, transforms and removes actors by name or id, showing the last one touched", async() => {
    const { scene, room, actorNamed } = await openScene();

    const added = await scene.addActors({
      actors: [
        {
          name: "Tower",
          transform: kPosition,
          layers: [1, 3],
          children: [{
            name: "Roof",
            visible: false,
            components: [{ type: "Light", data: { on: true } }]
          }]
        },
        { name: "Well", transform: kPosition, layers: [0] }
      ]
    });
    await scene.settled();

    assert.deepEqual(added.map(({ name }) => name), ["Tower", "Roof", "Well"]);
    const [tower, roof, well] = added.map(({ id }) => scene.tree.actor(id));
    assert.ok(tower && roof && well);
    assert.deepEqual([tower.parentId, roof.parentId, well.parentId], [null, tower.id, null]);
    assert.deepEqual(tower.transform, { ...at(0), ...kPosition });
    assert.deepEqual([tower.layers, "layers" in well], [0b1010, false]);
    assert.deepEqual([tower.visible, roof.visible], [true, false]);
    assert.partialDeepStrictEqual(roof.components, [{ type: "Light", data: { on: true }, assets: {} }]);
    assert.equal(room.presence[SCENE_SELECTION_PRESENCE_KEY], well.id);

    await intents.moveActors.run(scene, { actors: ["Well"], parent: tower.id, before: "Roof" });
    await intents.transformActors.run(scene, { changes: [{ actor: "Roof", transform: kScale }] });
    await intents.addActors.run(scene, { parentId: "Tower", actors: [{ name: "Flag" }] });
    await scene.settled();

    assert.deepEqual(
      Array.from(scene.tree.childActors(tower.id), ({ name }) => name),
      ["Well", "Roof", "Flag"]
    );
    assert.deepEqual(actorNamed("Well").transform, { ...at(0), ...kPosition });
    assert.deepEqual(actorNamed("Roof").transform, { ...at(0), ...kScale });

    await intents.removeActors.run(scene, { actors: ["Tower", "Well"] });
    await scene.settled();

    assert.deepEqual(scene.read().nodes.map(({ name }) => name), ["Main Camera", "Sun", "Sky", "house"]);
  });

  test("adds templates, and places instances of them or of those another scene shares", async() => {
    const { scene, actorNamed } = await openScene();

    const [crate, bulb] = await scene.addTemplates({
      templates: [
        { name: "Crate", exported: true, components: [{ type: "Light" }], children: [{ name: "Bulb" }] }
      ]
    });
    await intents.addTemplates.run(scene, { templates: [{ name: "Plain" }] });
    const placed = await scene.placeInstances({
      template: "Crate",
      instances: [{ transform: kPosition }, { name: "Big crate", visible: false, transform: kScale }]
    });
    await intents.placeInstances.run(scene, {
      template: "tree-template",
      scene: "scenes/forest.scene.json",
      parentId: "Sun",
      instances: [{}]
    });
    await scene.settled();

    assert.partialDeepStrictEqual(scene.tree.template(crate.id), {
      name: "Crate",
      exported: true,
      components: [{ type: "Light" }]
    });
    assert.equal("exported" in actorNamed("Plain"), false);
    assert.equal(scene.tree.actor(bulb.id)?.parentId, crate.id);
    assert.deepEqual(placed.map(({ name }) => name), ["Crate", "Big crate"]);
    assert.partialDeepStrictEqual(placed.map(({ id }) => scene.tree.actor(id)), [
      { template: { id: crate.id }, visible: true, transform: kPosition },
      { template: { id: crate.id }, visible: false, transform: kScale }
    ]);
    assert.partialDeepStrictEqual(actorNamed("tree-template"), {
      parentId: actorNamed("Sun").id,
      template: { id: "tree-template", scene: { id: "forest", kind: "scene" } }
    });
  });

  test("names assets by catalog path or reference in component slots and the environment", async() => {
    const { scene, state, actorNamed } = await openScene();
    const model = { id: "tree-model", kind: "model" };

    const components = ["models/tree.obj", model, null].map((ref) => {
      return { type: "Model", assets: { model: ref } };
    });

    const added = await scene.addComponents({ actor: "Sun", components });
    await intents.addComponents.run(scene, { actor: "Sky", components: [{ type: "Light" }] });
    const environment = await intents.useEnvironment.run(scene, {
      environment: "environments/dusk.environment.json"
    });
    await scene.settled();

    assert.deepEqual(added.map(({ type }) => type), ["Model", "Model", "Model"]);
    assert.deepEqual(added.map(({ id }) => scene.tree.component(id)?.assets.model), [model, model, null]);
    assert.equal(scene.tree.componentOwner(added[0].id), actorNamed("Sun").id);
    assert.deepEqual([environment, state.environment], [DUSK, DUSK]);
    assert.equal(actorNamed("Sky").components.length, 2);

    await intents.useEnvironment.run(scene, { environment: null });
    await scene.settled();
    assert.equal(state.environment, null);
  });

  test("refuses what the scene, the catalog or the studio does not have, and sends nothing", async() => {
    const { scene, room } = await openScene();
    const [lamp, inLamp, bulb] = await scene.addActors({
      actors: [{ name: "Lamp", children: [{ name: "Bulb" }] }, { name: "Bulb" }]
    });
    const [model] = await scene.addComponents({ actor: "Sun", components: [{ type: "Model" }] });
    await scene.settled();
    const sent = room.sent.length;
    function addModel(type: string, assets = {}): Promise<unknown> {
      return scene.addComponents({ actor: "Sun", components: [{ type, assets }] });
    }
    const cases: [Promise<unknown>, { name: string; message?: RegExp; candidates?: string[]; }][] = [
      [
        scene.addActors({ parentId: "nowhere", actors: [{ name: "Lost" }] }),
        { name: "UnknownEntryError", message: /no actor or folder "nowhere"/ }
      ],
      [
        scene.removeActors({ actors: ["Bulb"] }),
        { name: "UnknownEntryError", candidates: [`${inLamp.id} under "Lamp"`, `${bulb.id} at the root`] }
      ],
      [
        scene.addActors({ parentId: "house", actors: [{ name: "Lost" }] }),
        { name: "TypeError", message: /"house" is a prefab instance: it cannot hold children/ }
      ],
      [
        scene.addComponents({ actor: "house", components: [{ type: "Light" }] }),
        { name: "TypeError", message: /"house" is a prefab instance: it cannot take components/ }
      ],
      [addModel("Model", { model: "models/rock.obj" }), { name: "UnknownAssetError" }],
      [addModel("Modle"), {
        name: "UnknownComponentError",
        message: /The studio has no "Modle" component\. Its components: Light, Model, Script\./
      }],
      [addModel("Model", { model: "scripts/spin.ts" }), {
        name: "ComponentSlotError",
        message: /The "Model" component's "model" slot takes a "model" asset, not a "script"\./
      }],
      [
        scene.addActors({
          actors: [{ name: "Lost", components: [{ type: "Light", assets: { cookie: null } }] }]
        }),
        {
          name: "ComponentSlotError",
          message: /The "Light" component's "cookie" slot does not exist; its slots: none\./
        }
      ],
      [
        scene.apply([{
          action: "component-assets-changed",
          id: model.id,
          assets: { model: { id: "spin-script", kind: "script" } }
        }]),
        { name: "ComponentSlotError" }
      ],
      [scene.useEnvironment({ environment: "scripts/spin.ts" }), { name: "KindMismatchError" }],
      [
        scene.placeInstances({ template: "tree", scene: "tree-model", instances: [{}] }),
        { name: "KindMismatchError" }
      ]
    ];

    for (const [edit, error] of cases) {
      await assert.rejects(edit, error);
    }
    assert.equal(room.sent.length, sent);
    assert.ok(scene.tree.has(lamp.id));
  });
});

describe("SceneAsset", () => {
  test("rejects settled with the commands the studio refused", async() => {
    const { scene, room, actorNamed } = await openScene();
    const { id } = actorNamed("Sun");
    await room.receive({ action: "node-removed", id });

    await scene.apply(renames(id));

    await assert.rejects(
      scene.settled(),
      (error) => error instanceof CommandRefusedError &&
        JSON.stringify(error.commands) === JSON.stringify(renames(id))
    );
  });

  test("sends nothing from an invalid or oversized batch, and fails once the studio denies one", async() => {
    const { scene, room, actorNamed } = await openScene();
    const { id } = actorNamed("Sun");

    await assert.rejects(
      scene.apply([...renames(id), { action: "node-renamed", id: "" }]),
      (error) => error instanceof CommandInvalidError && error.index === 1
    );
    await assert.rejects(scene.apply(renames(id, MAX_BATCH_COMMANDS + 1)), RangeError);
    assert.deepEqual(room.sent, []);

    room.holdAnswers();
    await scene.apply(renames(id));
    room.deny("node-renamed", "role spectator may only read");
    await assert.rejects(scene.settled(), CommandDeniedError);
    await assert.rejects(scene.apply(renames(id)), CommandDeniedError);
  });

  test("holds a batch back while too many commands are unanswered", async() => {
    const { room, held } = await openFullRoom();
    await new Promise(setImmediate);
    assert.equal(room.sent.length, MAX_UNANSWERED_COMMANDS);

    await room.answer();
    await held;
    assert.equal(room.sent.length, MAX_UNANSWERED_COMMANDS + 1);
  });

  test("denies a held batch when the rights change while it waits", async() => {
    const { room, held } = await openFullRoom();
    room.right = "read";
    await room.answer();

    await assert.rejects(held, CommandDeniedError);
    assert.equal(room.sent.length, MAX_UNANSWERED_COMMANDS);
  });
});
