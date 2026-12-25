// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Internal Dependencies
import {
  ObjectLayerRef,
  ObjectRef,
  SelectionStore,
  VoxelLayerRef,
  type LayerRef
} from "../../src/state/index.ts";

function refs(
  keys: string
): LayerRef[] {
  return keys.split(" ").filter(Boolean).map((key) => {
    const [name, objectId] = key.slice(1).split("/");
    if (!key.startsWith("@")) {
      return new VoxelLayerRef(key);
    }

    return objectId === undefined ?
      new ObjectLayerRef(name) :
      new ObjectRef(name, objectId);
  });
}

function storeOn(
  entries: string,
  selected: string
): SelectionStore {
  const store = new SelectionStore();
  store.reconcile(refs(entries));
  store.current = refs(selected)[0];

  return store;
}

describe("SelectionStore.reconcile", () => {
  test("selects the first voxel layer, else the first object layer", () => {
    for (const [entries, expected] of [
      ["@Props Ground Roof", "Ground"],
      ["@Props @Props/a", "@Props"]
    ]) {
      const store = new SelectionStore();
      store.reconcile(refs(entries));

      assert.deepEqual(store.current, refs(expected)[0]);
    }
  });

  test("follows or replaces a selection that is gone", () => {
    for (const [title, before, selected, after, expected] of [
      ["layer below a removed one", "A B C", "B", "A C", "C"],
      ["layer above the removed last one", "A B C", "C", "A B", "B"],
      ["renamed voxel layer", "A B C", "B", "A Renamed C", "Renamed"],
      ["renamed object layer", "@Props @Spawns", "@Props", "@Items @Spawns", "@Items"],
      ["parent of a removed object", "A @Props @Props/a", "@Props/a", "A @Props", "@Props"],
      [
        "object moved to another layer",
        "@Props @Props/a @Doors",
        "@Props/a",
        "@Props @Doors @Doors/a",
        "@Doors/a"
      ],
      ["sibling of a removed object layer", "A @Props @Spawns", "@Props", "A @Spawns", "@Spawns"],
      ["voxel layer without object layers", "A @Props @Props/a", "@Props/a", "A", "A"]
    ]) {
      const store = storeOn(before, selected);
      store.reconcile(refs(after));

      assert.deepEqual(store.current, refs(expected)[0], title);
    }
  });

  test("announces nothing while the selection exists, and null once no layer is left", () => {
    const store = storeOn("Ground Roof", "Roof");
    const changes: Array<LayerRef | null> = [];
    store.subscribe("change", (selection) => changes.push(selection));

    store.reconcile(refs("Roof Ground Walls"));
    assert.deepEqual(store.current, refs("Roof")[0]);
    assert.deepEqual(changes, []);

    store.reconcile([]);
    assert.equal(store.current, null);
    assert.deepEqual(changes, [null]);
  });
});

describe("SelectionStore", () => {
  test("remembers the voxel layer selected before an object layer, while it exists", () => {
    const store = storeOn("Ground Roof @Props", "Roof");

    store.selectObjectLayer("Props");
    assert.equal(store.voxelLayer, null);
    assert.equal(store.lastVoxelLayer, "Roof");

    store.reconcile(refs("Ground @Props"));
    assert.equal(store.lastVoxelLayer, "Ground");

    store.reconcile(refs("@Props"));
    assert.equal(store.lastVoxelLayer, null);
  });

  test("selects the entry with a key and refuses a key it does not hold", () => {
    const store = storeOn("Ground @Props", "Ground");

    assert.equal(store.selectKey(new ObjectLayerRef("Props").key), true);
    assert.equal(store.selectKey(new VoxelLayerRef("Gone").key), false);
    assert.equal(store.objectLayer, "Props");
  });
});
