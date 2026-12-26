// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { createEnvironmentFile } from "@jolly-pixel/asset.environment/client";

// Import Internal Dependencies
import {
  createEnvironmentHistory,
  ENVIRONMENT_HISTORY_SCOPE
} from "#src/editing/environmentHistory.ts";
import { openEdits } from "../helpers/openEdits.ts";

// CONSTANTS
const kDefaults = createEnvironmentFile();
const kDusk = { kind: "exp2", color: "#30203a", density: 0.04 } as const;
const kNight = { kind: "night" } as const;

describe("EnvironmentEdits", () => {
  test("previews changes without storing them, until a commit or a reset drops them", () => {
    const { document, edits } = openEdits();

    edits.preview({ fog: kDusk });
    edits.preview({ sky: kNight });
    assert.deepEqual(edits.file, { ...kDefaults, fog: kDusk, sky: kNight });
    assert.deepEqual(document.file, kDefaults);

    edits.commit({ fog: kDusk });
    assert.deepEqual(document.file, { ...kDefaults, fog: kDusk });
    assert.deepEqual(edits.file, document.file);

    edits.preview({ sky: kNight });
    document.load(kDefaults);
    assert.deepEqual(edits.file, kDefaults);
  });

  test("drops the preview and refuses changes while the member lacks \"settings\"", () => {
    const { document, access, edits } = openEdits();

    edits.preview({ fog: kDusk });
    access.viewOnly();
    assert.deepEqual(edits.file, kDefaults);

    edits.preview({ fog: kDusk });
    assert.deepEqual(edits.file, kDefaults);
    edits.commit({ fog: kDusk });
    assert.deepEqual(document.file, kDefaults);

    access.grant("settings");
    edits.commit({ fog: kDusk });
    assert.deepEqual(document.file.fog, kDusk);
  });

  test("announces every change once, even a refused commit, until it is disposed", () => {
    const { document, access, edits } = openEdits();
    let changes = 0;
    edits.on("change", () => changes++);

    edits.preview({ fog: kDusk });
    edits.commit({ fog: kDusk });
    document.load(kDefaults);
    access.viewOnly();
    assert.equal(changes, 4);
    edits.commit({ fog: kDusk });
    assert.equal(changes, 5);

    edits.dispose();
    document.change({ fog: kDusk });
    document.load(kDefaults);
    access.grant("settings");
    assert.equal(changes, 5);
  });
});

test("createEnvironmentHistory undoes a committed change", () => {
  const { document, edits } = openEdits();
  const history = createEnvironmentHistory(document);

  edits.commit({ fog: kDusk });
  assert.equal(history.undo(ENVIRONMENT_HISTORY_SCOPE), true);
  assert.deepEqual(document.file, kDefaults);
});
