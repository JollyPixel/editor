// Import Node.js Dependencies
import { EventEmitter } from "node:events";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { leaseUntilClosed } from "#src/projects/node/leaseUntilClosed.ts";

class CountedLeases {
  readonly opened = Promise.withResolvers<void>();
  held = 0;

  async acquire(
    slug: string
  ) {
    await this.opened.promise;
    this.held++;

    return {
      project: slug,
      [Symbol.dispose]: () => {
        this.held--;
      }
    };
  }
}

describe("leaseUntilClosed", () => {
  test("holds the project until the response closes", async() => {
    const projects = new CountedLeases();
    const response = new EventEmitter();
    projects.opened.resolve();

    assert.equal(await leaseUntilClosed(projects, "castle", response), "castle");
    assert.equal(projects.held, 1);

    response.emit("close");
    assert.equal(projects.held, 0);
  });

  test("releases a project that opens after the response closed", async() => {
    const projects = new CountedLeases();
    const response = new EventEmitter();
    const leasing = leaseUntilClosed(projects, "castle", response);

    response.emit("close");
    projects.opened.resolve();

    assert.equal(await leasing, null);
    assert.equal(projects.held, 0);
  });
});
