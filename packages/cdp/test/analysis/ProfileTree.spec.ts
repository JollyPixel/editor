// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ProfileTree } from "../../src/analysis/ProfileTree.ts";
import { TimeWindow } from "../../src/analysis/TimeWindow.ts";
import { writeTempJson } from "../helpers/writeTempJson.ts";

// CONSTANTS
const kCpuProfile = {
  nodes: [
    { ...node(1, "(root)"), children: [2] },
    { ...node(2, "load"), children: [3] },
    node(3, "render")
  ],
  samples: [2, 3, 2],
  timeDeltas: [0, 1_000, 500]
};

describe("ProfileTree", () => {
  test("weighs each CPU sample by the time until the next one, within the window", (t) => {
    const file = writeTempJson(t, "open.cpuprofile", kCpuProfile);
    const whole = ProfileTree.read(file);

    assert.deepEqual(weights(whole), [["load", 1_000], ["render", 500]]);
    assert.equal(whole.measure.format(whole.total), "1.5 ms");
    assert.deepEqual(
      weights(ProfileTree.read(file, TimeWindow.between(1))),
      [["render", 500], ["load", 0]]
    );
  });

  test("walks a node's stack up to the root without yielding it", () => {
    const [, render] = ProfileTree.fromCpuProfile(kCpuProfile).nodes();

    assert.deepEqual(
      Array.from(render.stack(), ({ functionName }) => functionName),
      ["render", "load"]
    );
  });

  test("weighs every node of a heap profile that allocated by its self size", (t) => {
    const parse = { ...node(3, "parse"), selfSize: 1_024, children: [] };
    const load = { ...node(2, "load"), selfSize: 2_048, children: [parse] };
    const head = { ...node(1, "(root)"), selfSize: 0, children: [load] };
    const tree = ProfileTree.read(writeTempJson(t, "open.heapprofile", { head }));

    assert.deepEqual(weights(tree), [["load", 2_048], ["parse", 1_024]]);
    assert.equal(tree.measure.format(tree.total), "3 KB");
    assert.deepEqual(
      Array.from([...tree.nodes()][1].stack(), ({ functionName }) => functionName),
      ["parse", "load"]
    );
  });
});

function node(
  id: number,
  functionName: string
) {
  return {
    id,
    callFrame: {
      functionName,
      url: "",
      lineNumber: 0,
      columnNumber: 0
    }
  };
}

function weights(
  tree: ProfileTree
): [string, number][] {
  return Array.from(tree.nodes(), ({ frame, weight }) => [frame.functionName, weight]);
}
