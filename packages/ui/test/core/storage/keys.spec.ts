// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  deriveKey,
  pageNamespace,
  resolveOrder,
  slugify
} from "../../../src/core/storage/keys.ts";

describe("Storage.slugify", () => {
  test("lowercases and joins words with a single separator", () => {
    assert.equal(slugify("Transform"), "transform");
    assert.equal(slugify("Object Layer"), "object-layer");
    assert.equal(slugify("Map   Config"), "map-config");
  });

  test("folds diacritics instead of stripping the letters they sit on", () => {
    assert.equal(slugify("Rotation générale"), "rotation-generale");
    assert.equal(slugify("Échelle"), "echelle");
  });

  test("trims separators produced by leading and trailing punctuation", () => {
    assert.equal(slugify("  Size (px)  "), "size-px");
    assert.equal(slugify("--Layers--"), "layers");
  });

  test("returns an empty string for an all punctuation label", () => {
    assert.equal(slugify("---"), "");
    assert.equal(slugify(""), "");
  });
});

describe("Storage.deriveKey", () => {
  test("combines tag name and label slug", () => {
    assert.equal(deriveKey("jolly-folder", "Transform"), "jolly-folder:transform");
    assert.equal(deriveKey("jolly-vector3", "Transform"), "jolly-vector3:transform");
  });

  test("leaves the first occurrence unsuffixed and numbers the rest", () => {
    assert.equal(deriveKey("jolly-folder", "Options", 1), "jolly-folder:options");
    assert.equal(deriveKey("jolly-folder", "Options", 2), "jolly-folder:options#2");
    assert.equal(deriveKey("jolly-folder", "Options", 3), "jolly-folder:options#3");
  });

  test("falls back to the tag name when the label carries no characters", () => {
    assert.equal(deriveKey("jolly-separator", ""), "jolly-separator");
    assert.equal(deriveKey("jolly-separator", "---", 2), "jolly-separator#2");
  });

  test("normalises the tag name case", () => {
    assert.equal(deriveKey("JOLLY-FOLDER", "Transform"), "jolly-folder:transform");
  });
});

describe("Storage.resolveOrder", () => {
  test("drops stored keys that are no longer present", () => {
    assert.deepEqual(resolveOrder(["c", "gone", "a"], ["a", "c"]), ["c", "a"]);
  });

  test("inserts a new key after its nearest surviving declared sibling", () => {
    assert.deepEqual(resolveOrder(["c", "a"], ["a", "fresh", "c"]), ["c", "a", "fresh"]);
  });

  test("inserts a new leading key at the front", () => {
    assert.deepEqual(resolveOrder(["c", "a"], ["fresh", "a", "c"]), ["fresh", "c", "a"]);
  });

  test("keeps consecutive new keys in their declared order", () => {
    assert.deepEqual(resolveOrder(["b", "a"], ["a", "one", "two", "b"]), ["b", "a", "one", "two"]);
  });
});

describe("Storage.pageNamespace", () => {
  test("an explicit key wins", () => {
    assert.equal(pageNamespace("editor", "jolly-dock", "left"), "editor");
  });

  test("joins the page path with the parts", () => {
    assert.equal(pageNamespace("", "jolly-dock", "left"), "/editor/:jolly-dock:left");
  });
});
