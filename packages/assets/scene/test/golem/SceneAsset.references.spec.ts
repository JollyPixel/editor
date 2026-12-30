// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { openScene } from "../helpers/golem.ts";

test("points script fields at actors and components of the scene", async() => {
  const { scene, actorNamed } = await openScene();
  const [door] = await scene.addActors({
    actors: [{
      name: "Door",
      components: [{ type: "Script", data: { behavior: "Hinge" } }, { type: "Light" }]
    }]
  });
  await scene.settled();

  await scene.addActors({
    actors: [{
      name: "Lever",
      components: [{
        type: "Script",
        data: { behavior: "Lever" },
        references: {
          owner: { actor: "Door" },
          hinge: { actor: door.id, component: "Hinge" },
          lamp: { actor: "Door", component: "Light" }
        }
      }]
    }]
  });
  await scene.settled();

  const [hinge, lamp] = actorNamed("Door").components;
  assert.deepEqual(actorNamed("Lever").components[0].bindings, {
    "property:owner": { actor: door.id },
    "property:hinge": { component: hinge.id },
    "property:lamp": { component: lamp.id }
  });
  await assert.rejects(scene.addComponents({
    actor: "Lever",
    components: [{ type: "Script", references: { hinge: { actor: "Door", component: "Lock" } } }]
  }), { name: "UnknownEntryError" });
  await assert.rejects(scene.addComponents({
    actor: "Lever",
    components: [{ type: "Light", references: { owner: { actor: "Door" } } }]
  }), { name: "ComponentSlotError", slot: "property:owner" });
  await assert.rejects(scene.apply([{
    action: "component-bindings-changed",
    id: lamp.id,
    bindings: { "property:owner": { actor: door.id } }
  }]), { name: "ComponentSlotError", slot: "property:owner" });
});

test("sets a script's asset field, and refuses its slot elsewhere or with another kind", async() => {
  const { scene, actorNamed } = await openScene();
  await scene.addActors({
    actors: [{
      name: "Door",
      components: [{
        type: "Script",
        data: { behavior: "Hinge" },
        assets: { script: "scripts/spin.ts", "property:opened": "sounds/creak.ogg" }
      }]
    }]
  });
  await scene.settled();

  assert.deepEqual(actorNamed("Door").components[0].assets, {
    script: { id: "spin-script", kind: "script" },
    "property:opened": { id: "creak", kind: "sound" }
  });
  await assert.rejects(scene.addComponents({
    actor: "Door",
    components: [{ type: "Script", assets: { "property:opened": "models/tree.obj" } }]
  }), { name: "ComponentSlotError", message: /takes a "sound" asset, not a "model"/ });
  await assert.rejects(scene.addComponents({
    actor: "Door",
    components: [{ type: "Light", assets: { "property:opened": "sounds/creak.ogg" } }]
  }), { name: "ComponentSlotError", message: /does not exist/ });
});
