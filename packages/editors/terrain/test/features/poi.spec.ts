// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  PoiChunkDrag,
  type PoiChunkMode
} from "#src/features/poi/model/PoiChunkDrag.ts";
import { PoiEditor } from "#src/features/poi/model/PoiEditor.ts";
import { PoiSelection } from "#src/features/poi/model/PoiSelection.ts";
import {
  chunkCentre,
  editingSetup
} from "../helpers/editing.ts";

function poiSetup() {
  const editing = editingSetup([[0, 0], [1, 0], [2, 0]]);
  const selection = new PoiSelection(editing.document);
  const editor = new PoiEditor({ ...editing, selection });
  function add(): string {
    const id = editor.add();
    assert.ok(id !== null);

    return id;
  }

  return {
    ...editing,
    selection,
    editor,
    add,
    points: () => editing.document.pointsOfInterest.pointsOfInterest()
  };
}

describe("points of interest", () => {
  test("adding names each point apart and selects it; removing it ends its selection and editing", () => {
    const { undo, selection, editor, add, points } = poiSetup();
    const first = add();
    const second = add();
    selection.edit(true);
    assert.deepEqual(points().map(({ name }) => name), ["Point of interest 1", "Point of interest 2"]);
    assert.deepEqual([selection.selected, selection.editing], [second, true]);

    editor.remove(second);
    assert.deepEqual([selection.selected, selection.editing], [null, false]);
    selection.edit(true);
    assert.equal(selection.editing, false);

    undo();
    undo();
    assert.deepEqual(points().map(({ id }) => id), [first]);
  });

  test("a rename is one undo step, and only a known point is selected", () => {
    const { undo, selection, editor, add, points } = poiSetup();
    const id = add();
    assert.equal(editor.update(id, { name: "Mesa" }), true);
    assert.equal(points()[0].name, "Mesa");
    undo();
    assert.equal(points()[0].name, "Point of interest 1");

    selection.select("gone");
    assert.equal(selection.selected, null);
    selection.select(id);
    selection.dispose();
    editor.remove(id);
    assert.equal(selection.selected, id);
  });

  test("a chunk drag adds or removes the known chunks it crosses, each as one step", () => {
    const { document, history, undo, undoCount, add, points } = poiSetup();
    const id = add();
    function drag(
      mode: PoiChunkMode,
      from: number,
      to: number
    ): void {
      const chunkDrag = new PoiChunkDrag({ document, history }, { id, mode }, chunkCentre(from, 0));
      chunkDrag.moveTo(chunkCentre(to, 0));
      chunkDrag.end();
    }
    function chunks(): number[] {
      return points()[0].chunks.map(({ x }) => x);
    }

    drag("add", 0, 3);
    assert.deepEqual(chunks(), [0, 1, 2]);
    drag("remove", 1, 1);
    assert.deepEqual(chunks(), [0, 2]);
    drag("add", 0, 0);
    assert.equal(undoCount(), 3);

    undo();
    assert.deepEqual(chunks(), [0, 1, 2]);
    undo();
    assert.deepEqual(chunks(), []);
  });
});
