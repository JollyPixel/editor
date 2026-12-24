// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { VOXEL_ABSENT } from "../../../../src/document/world/index.ts";
import { VoxelStore } from "../../../../src/document/world/storage/VoxelStore.ts";

function fill(
  count: number,
  store = new VoxelStore()
): VoxelStore {
  for (let key = 0; key < count; key++) {
    store.set(key * 7, key + 1);
  }

  return store;
}

function collect(
  store: VoxelStore
): Map<number, number> {
  const { keys, values, capacity } = store;
  const found = new Map<number, number>();
  for (let slot = 0; slot < capacity; slot++) {
    if (keys[slot] >= 0) {
      found.set(keys[slot], values[slot]);
    }
  }

  return found;
}

describe("VoxelStore", () => {
  it("rounds its capacity up to a power of two, 16 at least", () => {
    assert.deepEqual(
      [undefined, 2, 1000, 1024].map((capacity) => new VoxelStore(capacity).capacity),
      [16, 16, 1024, 1024]
    );
  });

  it("writes, overwrites and deletes a key, 0 included", () => {
    const store = new VoxelStore();
    assert.equal(store.get(0), VOXEL_ABSENT);
    assert.equal(store.has(0), false);
    assert.equal(store.delete(0), false);
    assert.equal(store.set(0, 5), true);
    assert.equal(store.set(0, 0), false);
    assert.equal(store.get(0), 0, "a zero value is not an absent key");
    assert.equal(store.has(0), true);
    assert.equal(store.size, 1);
    assert.equal(store.delete(0), true);
    assert.equal(store.get(0), VOXEL_ABSENT);
    assert.equal(store.size, 0);
  });

  it("matches a Map through a churn of writes and deletes, under a 3/4 load", () => {
    const store = new VoxelStore();
    const reference = new Map<number, number>();
    let seed = 12345;
    function random(): number {
      seed = (Math.imul(seed, 1103515245) + 12345) & 0x7FFFFFFF;

      return seed;
    }
    for (let step = 0; step < 20000; step++) {
      const key = random() % 800;
      if (random() % 3 === 0) {
        assert.equal(store.delete(key), reference.delete(key), `delete ${key}`);
      }
      else {
        const value = (random() % 1000) + 1;
        assert.equal(store.set(key, value), !reference.has(key), `set ${key}`);
        reference.set(key, value);
      }
      assert.equal(store.size, reference.size, `size at step ${step}`);
      assert.ok(store.size < (store.capacity * 3) / 4, `load at step ${step}`);
    }
    for (const [key, value] of reference) {
      assert.equal(store.get(key), value, `key ${key}`);
    }
    assert.deepEqual(collect(store), reference);
  });

  it("drops every entry on clear but stays usable", () => {
    const store = fill(100);
    store.clear();
    assert.equal(store.size, 0);
    assert.equal(collect(store).size, 0);
    store.set(7, 3);
    assert.deepEqual(collect(store), new Map([[7, 3]]));
  });

  it("reserves room once, keeping its entries and never shrinking", () => {
    const store = fill(10);
    store.reserve(100);
    const { capacity } = store;
    assert.deepEqual(collect(store), collect(fill(10)));
    fill(100, store);
    assert.equal(store.capacity, capacity);
    store.reserve(1);
    assert.equal(store.capacity, capacity);
  });
});

describe("VoxelStore copyFrom", () => {
  it("takes the entries and capacity of a larger or smaller source", () => {
    for (const [held, copied] of [[3, 40], [40, 1], [2, 1]]) {
      const source = fill(copied);
      const target = fill(held);
      target.copyFrom(source);
      assert.equal(target.size, copied);
      assert.equal(target.capacity, source.capacity);
      assert.deepEqual(collect(target), collect(source));
      for (let key = 0; key < copied; key++) {
        assert.equal(target.delete(key * 7), true);
      }
      fill(60, target);
      assert.deepEqual(collect(target), collect(fill(60)));
      assert.deepEqual(collect(source), collect(fill(copied)), "source untouched");
    }
  });
});

describe("VoxelStore shared memory", () => {
  it("moves its entries into SharedArrayBuffers and stays there when it grows", () => {
    const store = fill(2);
    assert.equal(store.shared, false);
    store.share();
    assert.deepEqual(collect(store), collect(fill(2)));
    fill(100, store);
    assert.equal(store.shared, true);
    assert.ok(store.keys.buffer instanceof SharedArrayBuffer);
    assert.ok(store.values.buffer instanceof SharedArrayBuffer);
    assert.deepEqual(collect(store), collect(fill(100)));
  });

  it("reads another store's arrays and sees its later writes", () => {
    const owner = fill(2);
    owner.share();
    const view = VoxelStore.fromArrays(owner.keys, owner.values, owner.size);
    owner.set(8, 80);
    assert.equal(view.shared, true);
    assert.equal(view.size, 2);
    assert.equal(view.get(7), 2);
    assert.equal(view.get(8), 80);
  });

  it("rejects arrays that are not one power-of-two table", () => {
    for (const [keys, values] of [[24, 24], [16, 32], [8, 8]]) {
      assert.throws(
        () => VoxelStore.fromArrays(new Int32Array(keys), new Uint32Array(values), 0),
        RangeError,
        `${keys} keys`
      );
    }
  });
});
