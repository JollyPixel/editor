// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  TargetPath,
  TourDefinitionError,
  type Tour,
  type TourStepOptions
} from "#src/index.ts";
import {
  fail,
  step,
  tour
} from "../helpers/definitions.ts";

function withStep(
  options: Partial<TourStepOptions>
): () => Tour {
  return () => tour([step("one", options)]);
}

describe("Tour", () => {
  test("fills the step defaults", () => {
    assert.deepEqual([...tour([step("one")])], [
      {
        id: "one",
        title: "one",
        body: "",
        side: "below",
        target: null,
        image: null,
        when: null,
        enter: null,
        until: null
      }
    ]);
  });

  test("turns a selector list into a TargetPath and keeps a target function", () => {
    const selectors = ["jolly-editor-toolbar", "[data-tour=save]"];
    const [first, second] = tour([
      step("one", { target: selectors }),
      step("two", { target: fail })
    ]).steps;

    assert.ok(first.target instanceof TargetPath);
    assert.deepEqual([...first.target], selectors);
    assert.equal(second.target, fail);
  });

  const broken: Array<[string, string, () => Tour]> = [
    ["an id that is not dotted identifiers", "id", () => tour(undefined, { id: "voxel map" })],
    ["a version of zero", "version", () => tour(undefined, { version: 0 })],
    ["a fractional version", "version", () => tour(undefined, { version: 1.5 })],
    ["a blank title", "title", () => tour(undefined, { title: " " })],
    ["no steps", "steps", () => tour([])],
    ["a blank step id", "steps[0].id", withStep({ id: "" })],
    ["a blank step title", "steps[0].title", withStep({ title: "" })],
    ["an image without src", "steps[0].image.src", withStep({ image: { src: "", alt: "" } })],
    ["an empty selector list", "steps[0].target", withStep({ target: [] })],
    ["a blank selector", "steps[0].target[1]", withStep({ target: ["jolly-dock", " "] })],
    ["an unknown side", "steps[0].side", withStep({ side: "top" as "above" })],
    ["a hook that is not a function", "steps[0].enter", withStep({ enter: "open" as unknown as () => void })],
    ["a repeated step id", "steps[1].id", () => tour([step("one"), step("one")])]
  ];
  for (const [label, field, define] of broken) {
    test(`names the field for ${label}`, () => {
      assert.throws(define, (error) => error instanceof TourDefinitionError && error.field === field);
    });
  }
});
