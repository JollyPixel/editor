// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ImportProjectDialog } from "../../src/projects/page/ImportProjectDialog.ts";
import { ProjectNameDialog } from "../../src/projects/page/ProjectNameDialog.ts";
import {
  mount,
  settle
} from "../helpers/elements.ts";

// CONSTANTS
const kConfirm = "[slot=actions][variant=accent]";

async function dialog<TElement extends ProjectNameDialog | ImportProjectDialog>(
  element: TElement
) {
  const mounted = await mount(element);

  return {
    ...mounted,
    ready: () => !mounted.find(kConfirm).hasAttribute("disabled"),
    async name(
      value: string
    ): Promise<void> {
      mounted.find("jolly-text").dispatchEvent(new CustomEvent("jolly-input", {
        detail: { value }
      }));
      await settle(element);
    }
  };
}

describe("ProjectNameDialog", () => {
  test("submits a free name, and shows why the server refused it", async() => {
    using naming = await dialog(new ProjectNameDialog());
    const submitted: string[] = [];
    await naming.element.open({
      heading: "New project",
      icon: "plus",
      confirmLabel: "Create",
      pendingLabel: "Creating…",
      slug: "",
      taken: ["castle"],
      submit: async(slug) => {
        submitted.push(slug);
        if (submitted.length === 1) {
          throw new Error("the disk is full");
        }
      }
    });

    await naming.name("castle");
    assert.equal(naming.ready(), false);
    await naming.name(" moon ");
    assert.equal(naming.ready(), true);
    await naming.click(kConfirm);
    assert.equal(naming.text("[role=alert]"), "the disk is full");
    await naming.click(kConfirm);

    assert.deepEqual(submitted, ["moon", "moon"]);
  });
});

describe("ImportProjectDialog", () => {
  test("names the project after the archive picked, refusing another file", async() => {
    using importing = await dialog(new ImportProjectDialog());
    const imported: unknown[] = [];
    await importing.element.open({
      taken: [],
      import: async(slug, archive) => {
        imported.push([slug, archive]);
      }
    });
    const archive = new File(["zip"], "Space Truckers.zip");
    async function drop(
      file: File
    ): Promise<void> {
      importing.find(".drop").dispatchEvent(Object.assign(new Event("drop"), {
        dataTransfer: { files: [file] }
      }));
      await settle(importing.element);
    }

    await drop(new File(["text"], "notes.txt"));
    assert.match(importing.text("[role=alert]"), /zip/i);
    assert.equal(importing.ready(), false);
    await drop(archive);
    assert.equal(importing.all("[role=alert]").length, 0);
    await importing.click(kConfirm);

    assert.deepEqual(imported, [["Space-Truckers", archive]]);
  });
});
