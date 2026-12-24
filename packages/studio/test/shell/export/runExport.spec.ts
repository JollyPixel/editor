// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { NotificationQueue } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { FileDownload } from "../../../src/browser/FileDownload.ts";
import { runExport } from "../../../src/shell/export/runExport.ts";
import { readChips } from "../../helpers/notifications.ts";

describe("runExport", () => {
  test("shows a loading notification until the download is saved or fails", async() => {
    for (const [settle, chip] of [
      [
        (download: PromiseWithResolvers<FileDownload>) => download.resolve(
          new FileDownload(new Blob(["zip"]), "Quest-game.zip")
        ),
        "success Exported \"Quest v2.zip\""
      ],
      [
        (download: PromiseWithResolvers<FileDownload>) => download.reject(
          new Error("the game player is not built")
        ),
        "error Could not export the web game: the game player is not built"
      ]
    ] as const) {
      const notifications = new NotificationQueue();
      const download = Promise.withResolvers<FileDownload>();

      const running = runExport(notifications, {
        label: "web game",
        fileName: "Quest v2",
        download: download.promise
      });
      assert.deepEqual(readChips(notifications), ["loading Exporting the web game"]);
      settle(download);
      await running;

      assert.deepEqual(readChips(notifications), [chip]);
    }
  });
});
