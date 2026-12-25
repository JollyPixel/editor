// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ComponentChange,
  TemplateReference,
  type SceneDocument,
  type SceneImage
} from "#src/index.ts";
import type { SceneCommand } from "#src/model/types.ts";
import {
  actor,
  added,
  at,
  component,
  DUSK,
  HISTORY_SCOPE,
  historyScene,
  LIBRARY
} from "../helpers/scene.ts";

type Edit = (document: SceneDocument) => unknown;
type PeerCase = [
  name: string,
  edit: Edit,
  peer: SceneCommand,
  undone: boolean,
  read: Edit,
  expected: unknown
];

function intensity(
  id: string,
  value: number
): Edit {
  return (document) => document.changeComponent(id, new ComponentChange({ data: { intensity: value } }));
}

function addLamp(
  document: SceneDocument
): unknown {
  return document.addActor({ id: "N", name: "N", components: [component("n1", { intensity: 1 })] });
}

describe("scene history", () => {
  test("undoes what a peer left alone, and refuses what a peer changed since", () => {
    const door = { action: "actor-overridden", id: "P", path: "door" } as const;
    const cases: PeerCase[] = [
      [
        "an actor whose component a peer edited",
        addLamp,
        { action: "component-changed", id: "n1", data: { intensity: 4 } },
        false,
        ({ tree }) => tree.has("N"),
        true
      ],
      [
        "an actor a peer put a node under, at any depth",
        (document) => document.addSubtree([actor("N"), actor("M", { parentId: "N" })]),
        added(actor("L", { parentId: "M" })),
        false,
        ({ tree }) => tree.has("N"),
        true
      ],
      [
        "one component field, a peer editing another",
        intensity("light", 3),
        { action: "component-changed", id: "light", data: { color: "#ff0000" } },
        true,
        ({ tree }) => tree.component("light")?.data,
        { intensity: 1, color: "#ff0000" }
      ],
      [
        "one override field, a peer overriding another",
        (document) => document.changeVisibility("P/door", false),
        { ...door, set: { name: "Peer door" } },
        true,
        ({ tree }) => tree.actor("P")?.overrides?.actors?.door,
        { name: "Peer door" }
      ],
      [
        "an override a peer rewrote",
        (document) => document.rename("P/door", "Mine"),
        { ...door, set: { name: "Theirs" } },
        false,
        ({ tree }) => tree.actor("P")?.overrides?.actors?.door,
        { name: "Theirs" }
      ]
    ];

    for (const [name, edit, peer, undone, read, expected] of cases) {
      const { document, history } = historyScene();
      history.record(HISTORY_SCOPE, null, () => edit(document));

      assert.ok(document.applyRemote(peer, "peer"), name);

      assert.equal(history.undo(HISTORY_SCOPE), undone, name);
      assert.deepEqual(read(document), expected, name);
    }
  });

  test("redoes the edits of a node or component after redoing its creation", () => {
    const creations: Edit[][] = [
      [addLamp, (document) => document.rename("N", "Dee"), intensity("n1", 4)],
      [(document) => document.addComponent("B", { id: "n1", type: "Light" }), intensity("n1", 4)]
    ];

    for (const steps of creations) {
      const { document, history } = historyScene();
      for (const step of steps) {
        history.record(HISTORY_SCOPE, null, () => assert.ok(step(document)));
      }
      const after = document.tree.toJSON();

      assert.ok(steps.every(() => history.undo(HISTORY_SCOPE)));
      assert.ok(steps.every(() => history.redo(HISTORY_SCOPE)));

      assert.deepEqual(document.tree.toJSON(), after);
    }
  });

  test("rewinds pending edits to the scene they found", () => {
    const { document } = historyScene();
    const before = document.tree.toJSON();
    const images: SceneImage[] = [];
    document.on("change", ({ image }) => images.push(image));

    document.rename("B", "Bee");
    document.rename("B", "Bea");
    document.move("C", { parentId: "A" }, { transform: at(1), beforeId: "B" });
    document.remove("H");
    document.addFolder({ name: "New" });
    document.changeEnvironment(DUSK);
    assert.equal(images.length, 6);
    document.revert(images);

    assert.deepEqual(document.tree.toJSON(), before);
  });
});

test("TemplateReference tells templates of this scene from those of another", () => {
  const own = new TemplateReference("a#b");
  const shared = TemplateReference.from({ id: "rock", scene: LIBRARY });

  assert.deepEqual([own.local, own.key, own.toJSON()], [true, "a%23b", { id: "a#b" }]);
  assert.deepEqual([shared.local, shared.key], [false, "library#rock"]);
  assert.deepEqual(shared.toJSON(), { id: "rock", scene: LIBRARY });
  assert.deepEqual([shared.matches({ id: "rock" }), shared.matches(shared.toJSON())], [false, true]);
  assert.equal(own.matches(undefined), false);
});
