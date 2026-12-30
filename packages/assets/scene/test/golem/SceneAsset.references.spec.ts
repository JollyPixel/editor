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
