// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  Welcome,
  WelcomeDefinitionError,
  type Tour,
  type WelcomeOptions
} from "#src/index.ts";
import { tour } from "../helpers/tours.ts";
import { path } from "../helpers/welcomes.ts";

// CONSTANTS
const kBasics = tour(undefined, { id: "editor.basics" });

function options(
  overrides: Partial<WelcomeOptions> = {}
): WelcomeOptions {
  return {
    id: "editor.welcome",
    version: 1,
    title: "Welcome",
    body: "",
    paths: [path("explore"), path("quick", [kBasics])],
    ...overrides
  };
}

describe("Welcome", () => {
  test("recommends the first path by default", () => {
    const welcome = new Welcome(options());

    assert.equal(welcome.recommended.id, "explore");
    assert.deepEqual([...welcome].map(({ id }) => id), ["explore", "quick"]);
  });

  test("recommends the named path", () => {
    const welcome = new Welcome(options({ recommended: "quick" }));

    assert.equal(welcome.recommended, welcome.path("quick"));
    assert.equal(welcome.path("missing"), null);
  });

  test("fills the path defaults and copies the tours", () => {
    const tours = [kBasics];
    const welcome = new Welcome(options({ paths: [path("quick", tours)] }));
    tours.length = 0;

    const [quick] = welcome.paths;
    assert.equal(quick.effort, null);
    assert.deepEqual(quick.tours, [kBasics]);
    assert.ok(Object.isFrozen(quick.tours));
  });

  const broken: Array<[string, string, WelcomeOptions]> = [
    ["an id that is not dotted identifiers", "id", options({ id: "editor welcome" })],
    ["a version of zero", "version", options({ version: 0 })],
    ["a blank title", "title", options({ title: " " })],
    ["no paths", "paths", options({ paths: [] })],
    ["a blank path title", "paths[0].title", options({ paths: [path("quick", [], { title: "" })] })],
    ["a blank effort", "paths[0].effort", options({ paths: [path("quick", [], { effort: " " })] })],
    [
      "a path tour that is not a tour",
      "paths[0].tours[0]",
      options({ paths: [path("quick", ["basics" as unknown as Tour])] })
    ],
    ["a repeated path tour", "paths[0].tours[1].id", options({ paths: [path("quick", [kBasics, kBasics])] })],
    ["a repeated path id", "paths[1].id", options({ paths: [path("quick"), path("quick")] })],
    ["an unknown recommended path", "recommended", options({ recommended: "full" })]
  ];
  for (const [label, field, definition] of broken) {
    test(`names the field for ${label}`, () => {
      assert.throws(
        () => new Welcome(definition),
        (error) => error instanceof WelcomeDefinitionError && error.field === field
      );
    });
  }
});
