// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { JSONObject } from "@jolly-pixel/asset.scene/client";
import type {
  DeclaredProperty,
  NamedSceneComponentPackage
} from "@jolly-pixel/asset.scene/contract";

// Import Internal Dependencies
import type {
  ScriptPropertiesChangeDetail
} from "#src/features/inspector/ScriptPropertiesEditor.ts";
import { renderBody } from "../helpers/componentBody.ts";
import { component } from "../helpers/levels.ts";
import { createSceneComponents } from "../helpers/sceneComponents.ts";

// CONSTANTS
const kSpeed: DeclaredProperty = {
  key: "speed",
  type: "number",
  label: "Speed",
  description: "",
  default: 1
};

afterEach(() => {
  document.body.replaceChildren();
});

async function renderProperties(
  properties: JSONObject,
  declared?: readonly DeclaredProperty[]
) {
  const scripted: NamedSceneComponentPackage = ["scripted", {
    components: [
      {
        definition: {
          type: "Scripted",
          parse: (data) => data,
          create: () => null
        },
        label: "Scripted",
        category: "logic",
        form: () => [
          { control: "properties", path: ["properties"], label: "Properties", declared }
        ]
      }
    ]
  }];
  const body = renderBody(component("one", "Scripted", { properties }), {
    components: createSceneComponents(scripted),
    draft: {
      component: (stored: unknown) => stored,
      components: { commit: () => undefined }
    }
  });
  const editor = body.query<HTMLElementTagNameMap["jolly-scene-script-properties"]>(
    "jolly-scene-script-properties"
  );
  await editor?.updateComplete;
  const changes: JSONObject[] = [];
  editor?.addEventListener("script-properties-change", (event) => {
    changes.push((event as CustomEvent<ScriptPropertiesChangeDetail>).detail.properties);
  });

  return {
    body,
    changes,
    editor,
    types: () => [...editor?.renderRoot.querySelectorAll(".type") ?? []].map(
      (type) => type.textContent
    ),
    rename(
      key: string
    ): void {
      const name = editor?.renderRoot.querySelector(".stored > jolly-text");
      assert.ok(name);
      name.dispatchEvent(new CustomEvent("jolly-change", { detail: { value: key } }));
    }
  };
}

describe("ScriptPropertiesEditor", () => {
  test("lists what the script declares, with nothing to add another property", async() => {
    const { editor, types } = await renderProperties({}, [kSpeed]);

    assert.deepEqual(types(), ["number"]);
    assert.equal(editor?.renderRoot.querySelectorAll(".property").length, 1);
  });

  test("shows no section when there is nothing to list", async() => {
    const { body, editor } = await renderProperties({}, []);

    assert.equal(editor, null);
    assert.equal(body.query("jolly-separator"), null);
  });

  test("marks a stored value as undeclared only once the declared ones are known", async() => {
    assert.deepEqual((await renderProperties({ pace: 4 }, [kSpeed])).types(), ["number", "Undeclared"]);
    assert.deepEqual((await renderProperties({ pace: 4 })).types(), ["number"]);
  });

  test("moves an undeclared value to a declared property, or removes it", async() => {
    const { changes, editor, rename } = await renderProperties({ pace: 4 }, [kSpeed]);

    rename("speed");
    editor?.renderRoot.querySelector<HTMLElement>(".stored > .remove")?.click();

    assert.deepEqual(changes, [{ speed: 4 }, {}]);
  });

  test("refuses to rename over a stored value", async() => {
    const { changes, rename } = await renderProperties({ pace: 4, speed: 2 }, [kSpeed]);

    rename("speed");

    assert.deepEqual(changes, []);
  });
});
