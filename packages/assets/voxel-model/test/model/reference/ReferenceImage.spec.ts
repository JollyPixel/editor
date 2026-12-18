// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { CommandHistory } from "@jolly-pixel/history";

// Import Internal Dependencies
import { modelChangeLabel } from "#src/model/command/modelCommands.ts";
import { ModelDocument } from "#src/model/ModelDocument.ts";
import { REFERENCE_IMAGE } from "../../helpers/commands.ts";

function createFixture() {
  const document = new ModelDocument();
  const history = new CommandHistory<"model">();
  history.register({
    id: "model",
    document,
    keys: document.historyKeys,
    resolveScope: () => "model",
    label: modelChangeLabel
  });

  return { document, history };
}

describe("reference image", () => {
  test("is null in a model that has none", () => {
    const { document } = createFixture();

    assert.equal(document.tree.referenceImage, null);
    assert.equal(document.tree.toJSON().referenceImage, null);
  });

  test("keeps its own copy of the image it is given", () => {
    const { document } = createFixture();
    const image = { ...REFERENCE_IMAGE };

    document.changeReferenceImage(image);
    image.height = 1;

    assert.deepEqual(document.tree.referenceImage, REFERENCE_IMAGE);
    assert.deepEqual(document.tree.toJSON().referenceImage, REFERENCE_IMAGE);
  });

  test("undoes and redoes adding, changing and removing it", () => {
    const { document, history } = createFixture();
    const taller = { ...REFERENCE_IMAGE, height: 9 };
    document.changeReferenceImage(REFERENCE_IMAGE);
    document.changeReferenceImage(taller);
    document.changeReferenceImage(null);

    const undone = [0, 1, 2].map(() => {
      history.undo("model");

      return document.tree.referenceImage;
    });
    assert.deepEqual(undone, [taller, REFERENCE_IMAGE, null]);

    const redone = [0, 1, 2].map(() => {
      history.redo("model");

      return document.tree.referenceImage;
    });
    assert.deepEqual(redone, [REFERENCE_IMAGE, taller, null]);
  });

  test("leaves a peer's later change alone when undoing", () => {
    const { document, history } = createFixture();
    const peerImage = { ...REFERENCE_IMAGE, opacity: 1 };
    document.changeReferenceImage(REFERENCE_IMAGE);
    document.applyRemote({
      action: "reference-image-changed",
      image: peerImage
    }, "peer");

    history.undo("model");

    assert.deepEqual(document.tree.referenceImage, peerImage);
  });

  test("comes and goes with the loaded snapshot", () => {
    const { document } = createFixture();
    const empty = document.tree.toJSON();

    document.load({ ...empty, referenceImage: REFERENCE_IMAGE });
    assert.deepEqual(document.tree.referenceImage, REFERENCE_IMAGE);

    document.load(empty);
    assert.equal(document.tree.referenceImage, null);
  });
});
