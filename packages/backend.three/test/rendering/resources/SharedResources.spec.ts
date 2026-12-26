// Import Node.js Dependencies
import {
  describe,
  it,
  mock
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ownedResource,
  SharedResources
} from "../../../src/rendering/resources/SharedResources.ts";

function createResource() {
  return { dispose: mock.fn() };
}

describe("SharedResources", () => {
  it("shares one value per key, disposed once its last lease is released", () => {
    const resources = new SharedResources<ReturnType<typeof createResource>>();
    const first = resources.lease("red", createResource);
    const second = resources.lease("red", createResource);
    const other = resources.lease("blue", createResource);
    const { dispose } = first.value;

    assert.equal(first.value, second.value);
    assert.notEqual(first.value, other.value);
    assert.equal(resources.size, 2);

    first.release();
    first.release();
    assert.equal(dispose.mock.callCount(), 0);
    second.release();
    assert.equal(dispose.mock.callCount(), 1);
    assert.equal(resources.size, 1);
    assert.notEqual(resources.lease("red", createResource).value, first.value);
  });

  it("disposes an owned value on the first release only", () => {
    const resource = createResource();
    const lease = ownedResource(resource);
    lease.release();
    lease.release();

    assert.equal(lease.value, resource);
    assert.equal(resource.dispose.mock.callCount(), 1);
  });
});
