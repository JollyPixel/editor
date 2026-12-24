// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  AUDIT_EXPORT_MIME_TYPE,
  AUDIT_URL_PATH
} from "#src/audit/api.ts";
import { assertFailure } from "../../helpers/requests.ts";
import { serveBackend } from "../../helpers/serverBackend.ts";

describe("audit routes", () => {
  test("list the actors and download the rows as CSV, only for a role that audits", async() => {
    await using server = await serveBackend();
    const alice = await server.signedIn("Alice");
    const bob = await server.signedIn("Bob");
    const [actorsUrl, exportUrl] = ["actors", "export?category=accounts"].map(
      (path) => new URL(AUDIT_URL_PATH + path, server.url)
    );

    const actors = await (await alice.fetch(actorsUrl)).json();
    assert.deepEqual(
      actors.map(({ name, kind }: Record<string, string>) => [name, kind]),
      [["Alice", "user"], ["Bob", "user"]]
    );

    const download = await alice.fetch(exportUrl);
    assert.equal(download.headers.get("content-type"), AUDIT_EXPORT_MIME_TYPE);
    assert.match(download.headers.get("content-disposition") ?? "", /^attachment;.*\.csv/);
    assert.equal((await download.text()).trimEnd().split("\r\n").length, 3);

    for (const url of [actorsUrl, exportUrl]) {
      await assertFailure(await bob.fetch(url), 403, "refused");
    }
  });
});
