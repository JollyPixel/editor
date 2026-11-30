// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Third-party Dependencies
import type {
  ReactiveController,
  ReactiveControllerHost
} from "lit";

// Import Internal Dependencies
import { ScrollFollower } from "../../src/renderer/ScrollFollower.ts";

class FakeHost implements ReactiveControllerHost {
  controllers: ReactiveController[] = [];
  updates = 0;
  updateComplete = Promise.resolve(true);

  addController(
    controller: ReactiveController
  ): void {
    this.controllers.push(controller);
  }

  removeController(): void {
    this.controllers = [];
  }

  requestUpdate(): void {
    this.updates++;
  }

  update(): void {
    for (const controller of this.controllers) {
      controller.hostUpdated?.();
    }
  }
}

function setup() {
  const host = new FakeHost();
  const log = {
    scrollHeight: 1_000,
    scrollTop: 0,
    clientHeight: 200
  };
  const follower = new ScrollFollower(host, () => log);

  return {
    host,
    log,
    follower
  };
}

describe("ScrollFollower", () => {
  it("pins the log to its end after each host update", () => {
    const { host, log } = setup();

    host.update();
    assert.equal(log.scrollTop, 1_000);

    log.scrollHeight = 1_400;
    host.update();
    assert.equal(log.scrollTop, 1_400);
  });

  it("keeps following within the slack of the end", () => {
    const { host, log, follower } = setup();
    log.scrollTop = 795;

    follower.track();

    assert.equal(follower.following, true);
    assert.equal(host.updates, 0);
  });

  it("stops following once the user scrolls up", () => {
    const { host, log, follower } = setup();
    log.scrollTop = 400;

    follower.track();
    host.update();

    assert.equal(follower.following, false);
    assert.equal(host.updates, 1);
    assert.equal(log.scrollTop, 400);
  });

  it("jumps back to the end and follows again", () => {
    const { host, log, follower } = setup();
    log.scrollTop = 400;
    follower.track();

    follower.jump();
    host.update();

    assert.equal(follower.following, true);
    assert.equal(host.updates, 2);
    assert.equal(log.scrollTop, 1_000);
  });
});
