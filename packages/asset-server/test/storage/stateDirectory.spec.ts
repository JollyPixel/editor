// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { MemoryAssetSource } from "@jolly-pixel/asset-source";

// Import Internal Dependencies
import {
  ensureStateGitignore,
  STATE_GITIGNORE_PATH
} from "#src/storage/stateDirectory.ts";
import {
  bytes,
  text
} from "../helpers/bytes.ts";

// CONSTANTS
const kEntries = "state.json\nevents.db\nevents.db-journal\nevents.db-wal\nevents.db-shm\nobjects\n";

describe("ensureStateGitignore", () => {
  const cases = [
    { title: "a new file", current: null, extra: [], expected: kEntries },
    {
      title: "a new file with extra entries",
      current: null,
      extra: ["accounts.db"],
      expected: `${kEntries}accounts.db\n`
    },
    {
      title: "only the extra entries a file lacks",
      current: kEntries,
      extra: ["accounts.db", "events.db"],
      expected: `${kEntries}accounts.db\n`
    },
    {
      title: "the entries an older CRLF file lacks, keeping its own",
      current: "state.json\r\nevents.db\r\nevents.db-journal\r\nevents.db-wal\r\nmine",
      extra: [],
      expected: "state.json\r\nevents.db\r\nevents.db-journal\r\nevents.db-wal\r\nmine\n" +
        "events.db-shm\nobjects\n"
    }
  ];
  for (const { title, current, extra, expected } of cases) {
    test(`writes ${title}`, async() => {
      const source = new MemoryAssetSource(
        current === null ? [] : [[STATE_GITIGNORE_PATH, bytes(current)]]
      );

      await ensureStateGitignore(source, extra);

      assert.strictEqual(text(await source.read(STATE_GITIGNORE_PATH)), expected);
    });
  }

  test("leaves a complete file untouched", async(t) => {
    const source = new MemoryAssetSource([[STATE_GITIGNORE_PATH, bytes(kEntries)]]);
    const write = t.mock.method(source, "write");

    await ensureStateGitignore(source);

    assert.strictEqual(write.mock.callCount(), 0);
  });
});
