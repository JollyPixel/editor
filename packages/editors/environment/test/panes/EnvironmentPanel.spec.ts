// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { EnvironmentDocument } from "@jolly-pixel/asset.environment/client";

// Import Internal Dependencies
import "../../src/panes/EnvironmentPanel.ts";
import { EnvironmentEdits } from "../../src/editing/EnvironmentEdits.ts";
import { TestEnvironmentAccess } from "../helpers/environmentAccess.ts";

async function mountPanel(
  sections?: string
) {
  const panel = document.createElement("jolly-environment-panel");
  if (sections !== undefined) {
    panel.setAttribute("sections", sections);
  }
  panel.edits = new EnvironmentEdits(new EnvironmentDocument(), new TestEnvironmentAccess());
  document.body.append(panel);
  await panel.updateComplete;

  return panel;
}

function folderKeys(
  panel: HTMLElement
): (string | null)[] {
  const shadow = panel.shadowRoot;
  assert.ok(shadow);

  return [...shadow.querySelectorAll("jolly-folder")].map(
    (folder) => folder.getAttribute("key")
  );
}

describe("EnvironmentPanel", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  test("renders every section by default", async() => {
    const panel = await mountPanel();

    assert.deepEqual(folderKeys(panel), [
      "sky",
      "sun",
      "ambient",
      "reflections",
      "fog",
      "tone-mapping",
      "glow",
      "voxel"
    ]);
  });

  test("renders only the listed sections, in file order, ignoring unknown names", async() => {
    const panel = await mountPanel("glow  fog toneMapping clouds");

    assert.deepEqual(panel.sections, ["fog", "toneMapping", "glow"]);
    assert.deepEqual(folderKeys(panel), ["fog", "tone-mapping", "glow"]);
  });

  test("re-renders when the sections property changes", async() => {
    const panel = await mountPanel();

    panel.sections = ["voxel", "sky"];
    await panel.updateComplete;

    assert.deepEqual(folderKeys(panel), ["sky", "voxel"]);
  });

  test("keeps each section's folder when other sections are hidden", async() => {
    const panel = await mountPanel();
    const voxel = panel.renderRoot.querySelector("jolly-folder[key='voxel']");

    panel.sections = ["voxel"];
    await panel.updateComplete;

    assert.equal(panel.renderRoot.querySelector("jolly-folder"), voxel);
  });
});
