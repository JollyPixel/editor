// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { DependencyIndex } from "#src/client/index.ts";

function refs(
  ...ids: string[]
): { id: string; kind: string; }[] {
  return ids.map((id) => {
    return { id, kind: "pixelart" };
  });
}

function indexOf(
  edges: Record<string, string[]>
): DependencyIndex {
  const index = new DependencyIndex();
  for (const [assetId, targets] of Object.entries(edges)) {
    index.set(assetId, refs(...targets));
  }

  return index;
}

describe("DependencyIndex", () => {
  test("indexes edges both ways", () => {
    const index = indexOf({ map: ["a", "b"], model: ["a"] });

    assert.deepEqual(index.listDependencies("map"), refs("a", "b"));
    assert.deepEqual(index.listDependents("a"), ["map", "model"]);
    assert.deepEqual(index.listDependents("b"), ["map"]);
    assert.deepEqual(index.listDependencies("unknown"), []);
    assert.deepEqual(index.listDependents("unknown"), []);
  });

  test("set replaces the outgoing edges and reports a change", () => {
    const index = new DependencyIndex();

    assert.strictEqual(index.set("map", refs("a")), true);
    assert.strictEqual(index.set("map", refs("a")), false);
    assert.strictEqual(index.set("map", refs("b")), true);
    assert.deepEqual(index.listDependents("a"), []);
    assert.deepEqual(index.listDependents("b"), ["map"]);
  });

  test("an empty edge list is still an entry", () => {
    const index = new DependencyIndex();

    assert.strictEqual(index.set("map", []), true);
    assert.strictEqual(index.has("map"), true);
    assert.strictEqual(index.set("map", []), false);
  });

  test("delete drops outgoing edges and keeps incoming ones", () => {
    const index = indexOf({ map: ["a"], a: ["b"] });

    assert.strictEqual(index.delete("a"), true);
    assert.strictEqual(index.delete("a"), false);
    assert.deepEqual(index.listDependencies("a"), []);
    assert.deepEqual(index.listDependents("a"), ["map"]);
    assert.deepEqual(index.listDependents("b"), []);
  });

  test("transitiveDependencies walks breadth first, through cycles, without the root", () => {
    const layered = indexOf({ map: ["a", "b"], a: ["c"], b: ["c", "d"] });
    const cyclic = indexOf({ a: ["b"], b: ["c"], c: ["a", "b"] });

    assert.deepEqual(layered.transitiveDependencies("map"), refs("a", "b", "c", "d"));
    assert.deepEqual(cyclic.transitiveDependencies("a"), refs("b", "c"));
  });

  test("dependenciesFirst lists each asset once, after its dependencies", () => {
    const index = indexOf({ map: ["a", "b"], a: ["c"], b: ["c", "map"] });

    assert.deepEqual(
      index.dependenciesFirst(refs("map", "c", "e")),
      refs("c", "a", "b", "map", "e")
    );
  });

  test("copies the edges it takes and returns", () => {
    const index = new DependencyIndex();
    const input = refs("a");
    index.set("map", input);
    input[0].id = "mutated";

    assert.deepEqual(index.listDependencies("map"), refs("a"));
    assert.notStrictEqual(
      index.listDependencies("map")[0],
      index.listDependencies("map")[0]
    );
  });

  test("toJSON maps each indexed asset to its edges until cleared", () => {
    const index = indexOf({ map: ["a"], a: [] });

    assert.deepEqual(index.toJSON(), { map: refs("a"), a: [] });

    index.clear();
    assert.deepEqual(index.toJSON(), {});
  });
});
