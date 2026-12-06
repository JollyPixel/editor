// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ownedResource,
  SharedResources
} from "../../../src/rendering/resources/SharedResources.ts";

class Resource {
  readonly name: string;
  disposals = 0;

  constructor(
    name: string
  ) {
    this.name = name;
  }

  dispose(): void {
    this.disposals++;
  }
}

describe("SharedResources", () => {
  it("creates one value per key and hands it to every lease", () => {
    const resources = new SharedResources<Resource>();
    let created = 0;
    function create(): Resource {
      return new Resource(`r${++created}`);
    }

    const first = resources.lease("red", create);
    const second = resources.lease("red", create);
    const other = resources.lease("blue", create);

    assert.equal(first.value, second.value);
    assert.notEqual(first.value, other.value);
    assert.equal(created, 2);
    assert.equal(resources.size, 2);
  });

  it("disposes a value when its last lease is released, once", () => {
    const resources = new SharedResources<Resource>();
    const first = resources.lease("red", () => new Resource("red"));
    const second = resources.lease("red", () => new Resource("unused"));

    first.release();
    first.release();
    assert.equal(first.value.disposals, 0);

    second.release();
    assert.equal(first.value.disposals, 1);
    assert.equal(resources.size, 0);
  });

  it("creates a fresh value after the previous one was disposed", () => {
    const resources = new SharedResources<Resource>();
    const first = resources.lease("red", () => new Resource("first"));
    first.release();

    const second = resources.lease("red", () => new Resource("second"));

    assert.equal(second.value.name, "second");
  });
});

describe("ownedResource", () => {
  it("disposes its value on the first release only", () => {
    const resource = new Resource("owned");
    const lease = ownedResource(resource);

    lease.release();
    lease.release();

    assert.equal(lease.value, resource);
    assert.equal(resource.disposals, 1);
  });
});
