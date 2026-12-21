// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { FacadeBinding } from "../../src/facade/Binding.ts";
import {
  bindFields,
  type BindingHost
} from "../../src/facade/bindingFields.ts";

function createHost(): BindingHost & { added: string[]; } {
  const added: string[] = [];

  return {
    added,
    addBinding(
      object,
      key,
      options
    ) {
      added.push(String(key));

      return new FacadeBinding(object, key, options);
    }
  };
}

function commit(
  element: HTMLElement,
  value: unknown
): void {
  element.dispatchEvent(
    new CustomEvent("jolly-change", {
      detail: { value }
    })
  );
}

describe("bindFields", () => {
  test("adds the listed fields in declaration order", () => {
    const host = createHost();
    const settings = { width: 1, color: "#ffffff", hidden: true };

    const bindings = bindFields(host, settings, {
      color: { label: "Color" },
      width: { min: 0, max: 4 }
    });

    assert.deepEqual(host.added, ["color", "width"]);
    assert.deepEqual(Object.keys(bindings), ["color", "width"]);
    assert.equal(bindings.width.element.localName, "jolly-slider");
  });

  test("runs the shared handler after the object is updated", () => {
    const settings = { width: 1, visible: true };
    const seen: unknown[] = [];
    const bindings = bindFields(createHost(), settings, {
      width: {},
      visible: {}
    }, ({ value, last }) => seen.push([value, last, { ...settings }]));

    commit(bindings.width.element, 3);
    commit(bindings.visible.element, false);

    assert.deepEqual(seen, [
      [3, true, { width: 3, visible: true }],
      [false, true, { width: 3, visible: false }]
    ]);
  });
});
