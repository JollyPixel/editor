// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { decodeSceneTransfer } from "#src/contract/index.ts";
import { CopiedComponent } from "#src/index.ts";
import {
  actor,
  component,
  CONNECTION,
  loadedTree,
  template
} from "../../helpers/scene.ts";

describe("CopiedComponent", () => {
  test("points links to itself and its actor at the actor it lands on", () => {
    const source = loadedTree([
      actor("door", {
        components: [{
          ...component("hinge", { speed: 2 }),
          connections: [
            { ...CONNECTION, id: "self", target: "hinge" },
            { id: "hide", signal: "open", actor: "door", action: "hide" },
            { ...CONNECTION, id: "far", target: "bell" }
          ]
        }]
      }),
      actor("porch", { components: [component("bell")] })
    ]);
    const transfer = decodeSceneTransfer(JSON.stringify(CopiedComponent.from(source, "hinge")));
    assert.ok(transfer instanceof CopiedComponent);

    const { component: copy, lostLinks } = transfer.pasteOnto(loadedTree([actor("gate")]), actor("gate"));

    assert.notEqual(copy.id, "hinge");
    assert.deepEqual([copy.type, copy.data, lostLinks], ["Light", { speed: 2 }, 1]);
    assert.deepEqual(copy.connections, [
      { ...CONNECTION, id: "self", target: copy.id },
      { id: "hide", signal: "open", actor: "gate", action: "hide" }
    ]);
    assert.equal(transfer.pasteOnto(source, actor("porch")).lostLinks, 0);
    assert.equal(CopiedComponent.from(source, "gone"), null);
  });

  test("follows a link into its own instance only onto an instance of the same template", () => {
    const first = actor("lamp-1", {
      template: { id: "lamp" },
      components: [{ ...component("switch"), bindings: { light: { actor: "lamp-1/bulb" } } }]
    });
    const second = actor("lamp-2", { template: { id: "lamp" } });
    const plain = actor("plain");
    const source = loadedTree([template("lamp"), actor("bulb", { parentId: "lamp" }), first, second, plain]);
    const transfer = decodeSceneTransfer(JSON.stringify(CopiedComponent.from(source, "switch")));
    assert.ok(transfer instanceof CopiedComponent);

    const same = transfer.pasteOnto(source, second);
    assert.deepEqual([same.component.bindings, same.lostLinks], [{ light: { actor: "lamp-2/bulb" } }, 0]);

    const other = transfer.pasteOnto(source, plain);
    assert.deepEqual([other.component.bindings, other.lostLinks], [{ light: { actor: "lamp-1/bulb" } }, 0]);

    const lost = transfer.pasteOnto(loadedTree([plain]), plain);
    assert.deepEqual([lost.component.bindings, lost.lostLinks], [{}, 1]);
  });
});
