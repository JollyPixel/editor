// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { SearchQuery } from "@jolly-pixel/ui";

// Import Internal Dependencies
import {
  assetChoices,
  matchingChoices
} from "#src/ui/assetChoices.ts";
import { record } from "../helpers/rooms.ts";

describe("assetChoices", () => {
  const choices = assetChoices([
    record("forest", "voxelmap"),
    {
      ...record("cave", "voxelmap"),
      path: "maps/caves/cave.voxelmap.json"
    }
  ]);

  test("splits each path into its folder and its name without extension, joined in its label", () => {
    assert.deepEqual(choices, [
      {
        id: "forest",
        directory: "",
        name: "forest",
        label: "forest"
      },
      {
        id: "cave",
        directory: "maps/caves/",
        name: "cave",
        label: "maps/caves/cave"
      }
    ]);
  });

  test("matches the query against the folder and the name", () => {
    assert.deepEqual(
      matchingChoices(choices, new SearchQuery("CAVES/")).map((choice) => choice.id),
      ["cave"]
    );
    assert.equal(matchingChoices(choices, SearchQuery.EMPTY).length, 2);
  });
});
