// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { NotificationQueue } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { AddingNotice } from "../../../src/shell/assets/AddingNotice.ts";
import { readChips } from "../../helpers/notifications.ts";

describe("AddingNotice", () => {
  test("ends as a success, a warning or an error, naming each file that failed", () => {
    for (const [failed, chip] of [
      [[], "success Added 2 files"],
      [["a.png"], "warning Added 1 of 2 files: \"a.png\": too large"],
      [
        ["a.png", "b.png"],
        "error Could not add 2 files: \"a.png\": too large\n\"b.png\": too large"
      ]
    ] as const) {
      const notifications = new NotificationQueue();
      const notice = new AddingNotice(notifications, ["a.png", "b.png"]);
      for (const name of failed) {
        notice.fail(name, new Error("too large"));
      }
      notice.settle();

      assert.deepEqual(readChips(notifications), [chip]);
    }
  });
});
