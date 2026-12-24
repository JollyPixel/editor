// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  WelcomeDefinitionError,
  type Tour,
  type Welcome
} from "#src/index.ts";
import {
  path,
  tour,
  welcome
} from "../helpers/definitions.ts";

// CONSTANTS
const kTour = tour();

describe("Welcome", () => {
  test("recommends the first path unless another is named", () => {
    const first = welcome();
    const named = welcome(undefined, { recommended: "course" });

    assert.deepEqual([...first].map(({ id }) => id), ["explore", "course"]);
    assert.equal(first.recommended, first.path("explore"));
    assert.equal(named.recommended, named.path("course"));
    assert.equal(first.path("missing"), null);
  });

  test("fills the path defaults and copies the tours", () => {
    const tours = [kTour];
    const [quick] = welcome([path("quick", tours)]).paths;
    tours.length = 0;

    assert.equal(quick.effort, null);
    assert.deepEqual(quick.tours, [kTour]);
    assert.ok(Object.isFrozen(quick.tours));
  });

  const broken: Array<[string, string, () => Welcome]> = [
    ["an id that is not dotted identifiers", "id", () => welcome(undefined, { id: "editor welcome" })],
    ["a version of zero", "version", () => welcome(undefined, { version: 0 })],
    ["a blank title", "title", () => welcome(undefined, { title: " " })],
    ["no paths", "paths", () => welcome([])],
    ["a blank path title", "paths[0].title", () => welcome([path("quick", [], { title: "" })])],
    ["a blank effort", "paths[0].effort", () => welcome([path("quick", [], { effort: " " })])],
    ["a path tour that is not a tour", "paths[0].tours[0]", () => welcome([
      path("quick", ["basics" as unknown as Tour])
    ])],
    ["a repeated path tour", "paths[0].tours[1].id", () => welcome([path("quick", [kTour, kTour])])],
    ["a repeated path id", "paths[1].id", () => welcome([path("quick"), path("quick")])],
    ["an unknown recommended path", "recommended", () => welcome(undefined, { recommended: "full" })]
  ];
  for (const [label, field, define] of broken) {
    test(`names the field for ${label}`, () => {
      assert.throws(define, (error) => error instanceof WelcomeDefinitionError && error.field === field);
    });
  }
});
