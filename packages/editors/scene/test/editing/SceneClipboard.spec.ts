// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { SceneDocument } from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import {
  assertClose,
  at,
  component,
  lampLevel
} from "../helpers/levels.ts";
import {
  actorNames,
  createSceneEditing
} from "../helpers/sceneEditing.ts";

function copied(
  document: SceneDocument,
  ...ids: string[]
): string {
  const { clipboard, selection } = createSceneEditing(document);
  selection.select(ids);
  const text = clipboard.copy();
  assert.ok(text !== null);

  return text;
}

function copiedComponent(): string {
  const document = new SceneDocument();
  document.addActor({
    id: "door",
    name: "Door",
    components: [component("hinge", "Patched", { label: "brass" })]
  });
  const { clipboard, selection } = createSceneEditing(document);
  selection.focus({ ownerId: "door", componentId: "hinge" });

  return clipboard.copy() ?? "";
}

function shelf(): SceneDocument {
  const document = new SceneDocument();
  document.addActor({ id: "shelf", name: "Shelf", transform: { position: at(4) } });
  document.addActor({
    id: "book",
    name: "Book",
    parentId: "shelf",
    transform: { position: at(1) }
  });
  document.addActor({ id: "vase", name: "Vase", parentId: "shelf" });

  return document;
}

describe("SceneClipboard on actors", () => {
  test("pastes into an empty scene where the actors stood, selected, in one undo step", () => {
    const text = copied(shelf(), "book", "vase");
    const { document, clipboard, selection, actions } = createSceneEditing();

    assert.equal(clipboard.paste(text), true);

    const [book, vase] = document.tree.actors();
    assert.deepEqual(actorNames(document), ["Book", "Vase"]);
    assertClose(book.transform.position, at(5));
    assertClose(vase.transform.position, at(4));
    assert.deepEqual(selection.ids, [book.id, vase.id]);
    actions.undo();
    assert.equal(document.tree.size, 0);
  });

  test("lands after the last selected actor, under its parent, without moving in the world", () => {
    const { document, clipboard, selection } = createSceneEditing(shelf());
    selection.select(["book"]);
    const text = clipboard.copy() ?? "";

    clipboard.paste(text);

    assert.deepEqual(actorNames(document), ["Shelf", "Book", "Book (1)", "Vase"]);
    const copy = document.tree.actor(selection.ids[0]);
    assert.equal(copy?.parentId, "shelf");
    assertClose(copy.transform.position, at(1));
  });

  test("lands inside the template being edited", () => {
    const text = copied(shelf(), "vase");
    const { document, clipboard, selection, isolation } = createSceneEditing(lampLevel());
    isolation.enter("lamp");

    clipboard.paste(text);
    selection.select(["lamp"]);
    clipboard.paste(text);

    const [, ...content] = document.tree.subtree("lamp");
    assert.deepEqual(content.map(({ name, parentId }) => [name, parentId]), [
      ["Bulb", "lamp"],
      ["Vase", "lamp"],
      ["Vase (1)", "lamp"]
    ]);
  });

  test("brings the template of an instance, and removes both in one undo step", () => {
    const text = copied(lampLevel(), "lamp-1");
    const { document, clipboard, actions } = createSceneEditing();

    clipboard.paste(text);
    clipboard.paste(text);

    assert.deepEqual(Array.from(document.tree.templates(), ({ id }) => id), ["lamp"]);
    assert.deepEqual(actorNames(document), ["Lamp", "Bulb", "Lamp 1", "Lamp 1 (1)"]);
    actions.undo();
    actions.undo();
    assert.equal(document.tree.size, 0);
  });

  test("adds nothing when the scene already uses a part of the template", () => {
    const text = copied(lampLevel(), "lamp-1");
    const { document, clipboard, commands, logged } = createSceneEditing();
    document.addActor({ id: "bulb", name: "Bulb" });
    commands.length = 0;

    clipboard.paste(text);

    assert.deepEqual(commands, []);
    assert.deepEqual(logged, ["Nothing was pasted: this scene already uses parts of the copied template."]);
  });

  test("says what it left out", () => {
    const source = new SceneDocument();
    source.addActor({ id: "self", name: "Self", prefab: { id: "loop", kind: "scene" } });
    source.addActor({ id: "sun", name: "Sun" });
    source.addActor({
      id: "lever",
      name: "Lever",
      components: [{
        ...component("handle", "Patched"),
        bindings: { light: { actor: "sun" } }
      }]
    });
    const { document, clipboard, logged } = createSceneEditing();

    clipboard.paste(copied(source, "self", "lever"));

    assert.deepEqual(actorNames(document), ["Lever"]);
    assert.deepEqual(logged, [
      "1 link dropped: this scene does not have the target.",
      "1 instance left out: the scene or template would hold itself."
    ]);
  });
});

describe("SceneClipboard on components", () => {
  test("pastes on every selected actor that can hold it, in one undo step", () => {
    const { document, clipboard, selection, actions } = createSceneEditing(shelf());
    document.addActor({ id: "house", name: "House", prefab: { id: "house", kind: "scene" } });
    selection.select(["book", "vase", "house"]);
    function pasted() {
      return ["book", "vase", "house"].map(
        (id) => document.tree.actor(id)?.components.map(({ data }) => data)
      );
    }

    assert.equal(clipboard.paste(copiedComponent()), true);

    assert.deepEqual(pasted(), [[{ label: "brass" }], [{ label: "brass" }], []]);
    assert.deepEqual(selection.ids, ["book", "vase", "house"]);
    actions.undo();
    assert.deepEqual(pasted(), [[], [], []]);
  });

  test("lands after the focused component and takes the focus", () => {
    const { document, clipboard, selection } = createSceneEditing(shelf());
    for (const id of ["first", "last"]) {
      document.addComponent("book", component(id, "Patched"));
    }
    selection.focus({ ownerId: "book", componentId: "first" });

    clipboard.paste(copiedComponent());

    const ids = document.tree.actor("book")?.components.map(({ id }) => id);
    assert.deepEqual(ids, ["first", selection.focused?.componentId, "last"]);
  });

  test("asks for an actor when none is selected", () => {
    const { clipboard, commands, logged } = createSceneEditing(shelf());

    assert.equal(clipboard.paste(copiedComponent()), true);

    assert.deepEqual([commands, logged], [[], ["Select an actor to paste the component on."]]);
  });
});

describe("SceneClipboard access", () => {
  test("copies nothing without a selection, or from a template root", () => {
    const { clipboard, selection } = createSceneEditing(lampLevel());
    assert.deepEqual([clipboard.canCopy, clipboard.copy()], [false, null]);

    selection.select(["lamp"]);
    assert.deepEqual([clipboard.canCopy, clipboard.copy()], [false, null]);

    selection.select(["lamp-1"]);
    assert.equal(clipboard.canCopy, true);
  });

  test("leaves text that is no copy alone", () => {
    const { clipboard, commands, logged } = createSceneEditing(shelf());

    assert.equal(clipboard.paste("hello"), false);
    assert.deepEqual([commands, logged], [[], []]);
  });

  test("copies but does not paste without the right to edit", () => {
    const text = copied(shelf(), "book");
    const { clipboard, selection, access, commands, logged } = createSceneEditing(shelf());
    selection.select(["book"]);

    access.grant("components");
    assert.deepEqual([clipboard.canPaste, clipboard.paste(text)], [true, true]);
    access.viewOnly();

    assert.deepEqual([clipboard.canCopy, clipboard.canPaste, clipboard.paste(text)], [true, false, true]);
    assert.deepEqual(commands, []);
    assert.deepEqual(logged, Array(2).fill("You do not have the permission to paste this here."));
  });

  test("goes through the system clipboard from the menus, and says when it is blocked", async() => {
    let held = "hello";
    const open = createSceneEditing(shelf(), {
      system: {
        readText: () => Promise.resolve(held),
        writeText: async(text) => {
          held = text;
        }
      }
    });
    await open.clipboard.pasteFromSystem();
    open.selection.select(["vase"]);
    await open.clipboard.copyToSystem();
    await open.clipboard.pasteFromSystem();
    assert.deepEqual(actorNames(open.document), ["Shelf", "Book", "Vase", "Vase (1)"]);
    assert.deepEqual(open.logged, ["The clipboard holds no actor or component."]);

    for (const system of [undefined, {
      readText: () => Promise.reject(new Error("denied")),
      writeText: () => Promise.reject(new Error("denied"))
    }]) {
      const { clipboard, selection, logged } = createSceneEditing(shelf(), { system });
      selection.select(["vase"]);
      await clipboard.copyToSystem();
      await clipboard.pasteFromSystem();
      assert.equal(logged.length, 2);
      assert.match(String(logged[0]), /browser blocked the clipboard/);
    }
  });
});
