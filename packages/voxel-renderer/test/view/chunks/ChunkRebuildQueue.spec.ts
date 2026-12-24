// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ChunkRebuildQueue } from "../../../src/view/chunks/ChunkRebuildQueue.ts";
import { ChunkViewport } from "../../../src/view/chunks/ChunkViewport.ts";
import type { ChunkMeshTarget } from "../../../src/view/chunks/ChunkMeshLayout.ts";
import { ViewDistance } from "../../../src/view/options/index.ts";

// CONSTANTS
const kChunkSize = 4;

function targetAt(
  cx: number
): ChunkMeshTarget {
  return {
    kind: "cell",
    key: `cell:${cx},0,0`,
    cx,
    cy: 0,
    cz: 0,
    origin: { x: cx * kChunkSize, y: 0, z: 0 }
  };
}

function makeQueue(
  ...columns: number[]
): ChunkRebuildQueue {
  const queue = new ChunkRebuildQueue();
  for (const cx of columns) {
    queue.push(targetAt(cx));
  }

  return queue;
}

function viewportAt(
  x: number
): ChunkViewport {
  return new ChunkViewport({
    focus: { x, y: 0, z: 0 },
    viewDistance: ViewDistance.Unlimited,
    policy: "hide",
    chunkSize: kChunkSize
  });
}

function drain(
  queue: ChunkRebuildQueue,
  budgetMs = 0,
  accepts = true
): ChunkMeshTarget[] {
  const offered: ChunkMeshTarget[] = [];
  queue.drain(budgetMs, (target) => {
    offered.push(target);

    return accepts;
  });

  return offered;
}

describe("ChunkRebuildQueue", () => {
  it("queues a key once, rebuilding the latest target pushed under it", () => {
    const queue = makeQueue();
    const moved = { ...targetAt(0), origin: { x: 8, y: 0, z: 0 } };
    assert.equal(queue.push(targetAt(0)), true);
    assert.equal(queue.push(moved), false);
    assert.equal(queue.size, 1);
    assert.deepEqual(drain(queue), [moved]);
    assert.equal(queue.size, 0);
    assert.deepEqual(drain(queue), []);
  });

  it("skips a cancelled target until it is pushed again, once", () => {
    const queue = makeQueue(0, 1);
    queue.cancel(targetAt(1).key);
    assert.deepEqual(drain(queue), [targetAt(0)]);
    queue.push(targetAt(2));
    queue.cancel(targetAt(2).key);
    queue.push(targetAt(2));
    assert.deepEqual(drain(queue), [targetAt(2)]);
  });

  it("rebuilds at least one target per drain, resuming where it stopped", () => {
    const queue = makeQueue(0, 1, 2);
    for (const cx of [0, 1, 2]) {
      assert.equal(queue.size, 3 - cx);
      assert.deepEqual(drain(queue, Number.MIN_VALUE), [targetAt(cx)]);
    }
    assert.equal(queue.size, 0);
  });

  it("keeps a deferred target queued and stops draining", () => {
    const queue = makeQueue(0, 1);
    assert.deepEqual(drain(queue, 0, false), [targetAt(0)]);
    assert.equal(queue.size, 2);
    assert.deepEqual(drain(queue), [targetAt(0), targetAt(1)]);
  });

  it("drains targets nearest the focus first, also after a partial drain", () => {
    const queue = makeQueue(9, 4, 0, 2);
    drain(queue, Number.MIN_VALUE);
    queue.sortBy(viewportAt(2));
    assert.deepEqual(drain(queue), [targetAt(0), targetAt(2), targetAt(4)]);
  });

  it("reports the focus moved by half a chunk since the last sort", () => {
    const queue = makeQueue();
    assert.equal(queue.focusMovedSinceSort(viewportAt(0)), true);
    queue.sortBy(viewportAt(0));
    assert.equal(queue.focusMovedSinceSort(viewportAt(1)), false);
    assert.equal(queue.focusMovedSinceSort(viewportAt(2)), true);
    queue.push(targetAt(0));
    queue.clear();
    assert.equal(queue.size, 0);
    assert.equal(queue.focusMovedSinceSort(viewportAt(0)), true);
  });
});
