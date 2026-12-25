// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  CapabilityTable,
  defineCapabilities
} from "@jolly-pixel/network/client";
import type { NotificationInit } from "@jolly-pixel/ui";
import { FakeRoom } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import { EditorAccess } from "#src/session/EditorAccess.ts";

// CONSTANTS
const kTable = new CapabilityTable(defineCapabilities<"edited">()([
  {
    name: "text",
    label: "Text",
    events: ["edited"]
  }
]));

test("EditorAccess raises one notification per burst of refused writes, until disposed", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const [target, dependency] = [new FakeRoom({ id: "target" }), new FakeRoom({ id: "dependency" })];
  const notified: NotificationInit[] = [];
  const access = new EditorAccess({
    target,
    notifications: {
      notify: (init) => {
        notified.push(init);

        return {
          id: "refused",
          update: () => undefined,
          dismiss: () => undefined
        };
      }
    }
  });
  function deny(
    ...rooms: FakeRoom[]
  ): void {
    for (const room of rooms) {
      room.emit("denied", {
        event: "edited",
        reason: "read-only"
      });
    }
  }
  access.target(kTable);
  assert.throws(() => access.target(kTable), /already exist/);
  access.follow(dependency, kTable);

  deny(target, dependency, target);
  assert.deepEqual(notified.map(({ tone }) => tone), ["error"]);

  t.mock.timers.tick(4_000);
  deny(dependency);
  assert.equal(notified.length, 2);

  access.dispose();
  deny(target);
  assert.equal(notified.length, 2);
});
