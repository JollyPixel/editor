// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import "#src/panes/EnvironmentPanel.ts";
import { openEdits } from "../helpers/openEdits.ts";

async function mountPanel() {
  const { document: environment, access, edits } = openEdits();
  const panel = document.createElement("jolly-environment-panel");
  panel.edits = edits;
  document.body.replaceChildren(panel);
  await panel.updateComplete;

  return { panel, environment, access, edits };
}

describe("EnvironmentPanel", () => {
  test("renders the chosen sections in file order, and keeps the folders that stay", async() => {
    const { panel } = await mountPanel();
    const all = ["sky", "sun", "ambient", "reflections", "fog", "tone-mapping", "glow", "voxel"];
    const fog = panel.renderRoot.querySelector("[key='fog']");

    for (const [choose, expected] of [
      [() => undefined, all],
      [() => panel.setAttribute("sections", "glow  fog toneMapping clouds"), ["fog", "tone-mapping", "glow"]],
      [() => Object.assign(panel, { sections: ["voxel", "fog"] }), ["fog", "voxel"]],
      [() => panel.removeAttribute("sections"), all]
    ] as const) {
      choose();
      await panel.updateComplete;
      const folders = [...panel.renderRoot.querySelectorAll("jolly-folder")];
      assert.deepEqual(folders.map((folder) => folder.getAttribute("key")), expected);
      assert.ok(folders.some((folder) => folder === fog));
    }

    panel.setAttribute("sections", "glow fog clouds");
    assert.deepEqual(panel.sections, ["fog", "glow"]);
  });

  test("stores the chosen kind, and previews its fields until they are stored", async() => {
    const { panel, environment, edits } = await mountPanel();

    for (const [section, kind, keys] of [
      ["sky", "color", ["color"]],
      ["sun", true, ["color", "intensity", "azimuth", "elevation"]],
      ["sun", false, []],
      ["ambient", null, ["skyColor", "groundColor", "intensity"]],
      ["reflections", "none", ["intensity"]],
      ["fog", "linear", ["color", "near", "far"]],
      ["fog", "exp2", ["color", "density"]],
      ["toneMapping", "agx", ["exposure"]],
      ["glow", true, ["strength", "radius"]],
      ["glow", false, []],
      ["voxel", "focused", ["shadowFill"]]
    ] as const) {
      const folder = `[key="${section.replace("M", "-m")}"]`;
      const choice = panel.renderRoot.querySelector(`${folder} :is(jolly-select, jolly-checkbox)`);
      choice?.dispatchEvent(new CustomEvent("jolly-change", { detail: { value: kind } }));
      await panel.updateComplete;
      assert.equal(choice && Reflect.get(choice, "value"), kind, section);

      const fields = panel.renderRoot.querySelectorAll(`${folder} :is(jolly-color, jolly-number)`);
      assert.equal(fields.length, keys.length, section);
      for (const [index, key] of keys.entries()) {
        const before = Object(environment.file[section]);
        const value = typeof before[key] === "string" ? "#abcdef" : 0.75;
        const after = { ...before, [key]: value };
        const message = `${section}.${key}`;
        assert.ok(key in before, message);
        assert.equal(Reflect.get(fields[index], "value"), before[key], message);

        fields[index].dispatchEvent(new CustomEvent("jolly-input", { detail: { value } }));
        assert.deepEqual(edits.file[section], after, message);
        assert.deepEqual(environment.file[section], before, message);
        fields[index].dispatchEvent(new CustomEvent("jolly-change", { detail: { value } }));
        assert.deepEqual(environment.file[section], after, message);
        await panel.updateComplete;
        assert.equal(Reflect.get(fields[index], "value"), value, message);
      }
    }
  });

  test("makes every field read-only while the member lacks \"settings\"", async() => {
    const { panel, edits, access } = await mountPanel();
    edits.commit({ sky: { kind: "color", color: "#abcdef" } });
    await panel.updateComplete;
    assert.equal(panel.renderRoot.querySelector("[readonly]"), null);

    access.viewOnly();
    await panel.updateComplete;
    assert.equal(panel.renderRoot.querySelector("jolly-folder > :not([readonly])"), null);
  });
});
