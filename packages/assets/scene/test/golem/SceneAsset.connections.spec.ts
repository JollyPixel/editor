// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as z from "zod/mini";

// Import Internal Dependencies
import { connectSignalsInputSchema } from "#src/golem/SceneInputs.ts";
import { openScene } from "../helpers/golem.ts";

// CONSTANTS
const kLever = { actor: "Lever", component: "Pull" };
const kDoor = { actor: "Door", component: "Hinge" };
const kSignal = { script: "scripts/spin.ts", name: "alarm" };

test("connects signals to methods, actors and game signals by name", async() => {
  const { scene, actorNamed } = await openScene();
  await scene.addActors({
    actors: [kLever, kDoor].map(({ actor, component }) => {
      return { name: actor, components: [{ type: "Script", data: { behavior: component } }] };
    })
  });
  await scene.settled();
  const connections = [
    { component: kLever, signal: "pulled", target: kDoor, method: "open", once: true },
    { component: kLever, signal: "pulled", actor: "Door", action: "hide" },
    { component: kLever, signal: "pulled", emit: kSignal },
    { component: kLever, on: kSignal, target: kLever, method: "lock" },
    { component: kLever, on: kSignal, actor: "Lever", action: "show" }
  ];
  const input = z.parse(connectSignalsInputSchema, { connections });

  const added = await scene.connectSignals(input);
  await scene.settled();

  const lever = actorNamed("Lever");
  const [pull] = lever.components;
  const door = actorNamed("Door");
  const alarm = { script: { id: "spin-script", kind: "script" }, name: "alarm" };
  assert.deepEqual(added.map(({ componentId }) => componentId), connections.map(() => pull.id));
  assert.deepEqual(pull.connections, [
    { signal: "pulled", target: door.components[0].id, method: "open", once: true },
    { signal: "pulled", actor: door.id, action: "hide" },
    { signal: "pulled", emit: alarm },
    { on: alarm, target: pull.id, method: "lock" },
    { on: alarm, actor: lever.id, action: "show" }
  ].map((connection, index) => {
    return { ...connection, id: added[index].id };
  }));
  await assert.rejects(scene.connectSignals({
    connections: [{ component: kLever, signal: "pulled", emit: { ...kSignal, script: "models/tree.obj" } }]
  }), { name: "KindMismatchError" });
});
