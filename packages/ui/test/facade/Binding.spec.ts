// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  FacadeBinding,
  type BindingOptions
} from "../../src/facade/Binding.ts";

function bind<TObject extends object, TKey extends keyof TObject & string>(
  object: TObject,
  key: TKey,
  options?: BindingOptions<TObject[TKey]>
) {
  const binding = new FacadeBinding(object, key, options);

  return {
    binding,
    field: binding.element as unknown as Record<string, unknown>,
    commit(value: unknown) {
      binding.element.dispatchEvent(
        new CustomEvent("jolly-change", {
          detail: { value }
        })
      );
    }
  };
}

describe("facade.Binding commits", () => {
  test("replaces a bound number outright", () => {
    const object = { opacity: 0.5 };
    bind(object, "opacity").commit(0.75);

    assert.equal(object.opacity, 0.75);
  });

  test("copies onto the bound object, keeping its identity, and hands it to the handler", () => {
    class Vector {
      x = 0;
      y = 0;
      z = 0;
      lengthSq(): number {
        return (this.x ** 2) + (this.y ** 2) + (this.z ** 2);
      }
    }
    const position = new Vector();
    const object = { position };
    const seen: unknown[] = [];
    const { binding, commit } = bind(object, "position");
    binding.on("change", ({ value }) => seen.push(value));
    commit({ x: 3, y: 0, z: 4 });

    assert.equal(object.position, position);
    assert.equal(object.position.lengthSq(), 25);
    assert.equal(seen.length, 1);
    assert.equal(seen[0], position);
  });

  test("assigns the edit back to an accessor that returns a copy", () => {
    let size = { x: 1, y: 1, z: 1 };
    const object = {
      get size() {
        return { ...size };
      },
      set size(value) {
        size = { ...value };
      }
    };
    bind(object, "size").commit({ x: 4, y: 5, z: 6 });

    assert.deepEqual(size, { x: 4, y: 5, z: 6 });
  });
});

describe("facade.Binding options", () => {
  const rotation = { x: 0, y: 0, z: 0, w: 1 };

  test("forwards bounds and axis labels to a vector field", () => {
    const options = {
      min: 1,
      max: 24,
      step: 1,
      axisLabels: { x: "width" }
    };
    const { min, max, step, axisLabels } = bind({ size: { x: 1, y: 1 } }, "size", options).field;

    assert.deepEqual({ min, max, step, axisLabels }, options);
  });

  test("forwards the axis style to vector and quaternion fields", () => {
    const vector = bind({ position: { x: 0, y: 0, z: 0 } }, "position", { axisStyle: "letter" });
    const quaternion = bind({ rotation }, "rotation", {
      view: "quaternion",
      axisStyle: "chip"
    });

    assert.equal(vector.binding.element.localName, "jolly-vector3");
    assert.equal(vector.field.axisStyle, "letter");
    assert.equal(quaternion.binding.element.localName, "jolly-quaternion");
    assert.equal(quaternion.field.axisStyle, "chip");
  });

  test("turns color alpha on for an eight-digit hex or on request", () => {
    assert.equal(bind({ color: "#4da3ff80" }, "color").field.alpha, true);
    assert.equal(bind({ color: "#4da3ff" }, "color").field.alpha, false);
    assert.equal(bind({ color: "#4da3ff" }, "color", { alpha: true }).field.alpha, true);
  });
});

describe("facade.Binding refresh", () => {
  test("keeps the field value while the bound components are unchanged", () => {
    const { binding, field } = bind({ position: { x: 1, y: 2, z: 3 } }, "position");
    const before = field.value;
    binding.refresh();

    assert.equal(field.value, before);
  });

  test("assigns a fresh record once a component moves, never the bound object", () => {
    const position = { x: 1, y: 2, z: 0 };
    const { binding, field } = bind({ position }, "position");
    const before = field.value;
    position.z = -0;
    binding.refresh();

    assert.notEqual(field.value, before);
    assert.notEqual(field.value, position);
    assert.deepEqual(field.value, { x: 1, y: 2, z: -0 });
  });

  test("replaces a field value carrying extra keys", () => {
    const { binding, field } = bind({ position: { x: 1, y: 2, z: 3 } }, "position");
    field.value = { x: 1, y: 2, z: 3, label: "stale" };
    binding.refresh();

    assert.deepEqual(field.value, { x: 1, y: 2, z: 3 });
  });
});
