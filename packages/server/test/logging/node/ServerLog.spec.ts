// Import Node.js Dependencies
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import {
  describe,
  test
} from "node:test";
import { promisify } from "node:util";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ServerLog,
  type ServerLogOptions
} from "#src/logging/node/ServerLog.ts";
import { TempFolder } from "../../helpers/tempFolder.ts";

// CONSTANTS
const kFixtures = path.join(import.meta.dirname, "../../fixtures/logging");
const kProgram = path.join(kFixtures, "writeLogs.ts");
const kTransport = "./transport.ts";

async function writeLogs(
  options: ServerLogOptions
): Promise<Record<string, unknown>[]> {
  const { stdout, stderr } = await promisify(execFile)(process.execPath, [
    kProgram,
    JSON.stringify({
      base: kFixtures,
      ...options
    })
  ]);
  assert.equal(stderr, "");

  return parseLines(stdout);
}

function parseLines(
  text: string
): Record<string, unknown>[] {
  return text
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => JSON.parse(line));
}

function messages(
  lines: Record<string, unknown>[]
): unknown[] {
  return lines.map(({ msg }) => msg);
}

describe("ServerLog", () => {
  test("writes the lines of its level to stdout, without their secrets", async() => {
    const [lines, detailed, silent] = await Promise.all([
      writeLogs({}),
      writeLogs({ level: "debug" }),
      writeLogs({ level: "silent" })
    ]);

    assert.deepEqual(messages(lines), ["first", "last"]);
    assert.deepEqual(messages(detailed), ["detail", "first", "last"]);
    assert.deepEqual(silent, []);
    assert.partialDeepStrictEqual(lines[0], {
      level: 50,
      project: "castle",
      err: { message: "outage" }
    });
    assert.doesNotMatch(JSON.stringify(lines), /hunter2/);
  });

  test("forwards the same lines to its transport, all delivered once it is disposed", async() => {
    await using folder = await TempFolder.create();
    const file = folder.join("forwarded.log");

    const lines = await writeLogs({
      transport: {
        target: kTransport,
        options: { file }
      }
    });

    assert.deepEqual(messages(lines), ["first", "last"]);
    assert.deepEqual(parseLines(await fs.readFile(file, "utf8")), [lines[0]]);
  });

  test("keeps writing to stdout when its transport fails, saying so once", async() => {
    await using folder = await TempFolder.create();

    const lines = await writeLogs({
      transport: {
        target: kTransport,
        options: {
          file: folder.join("forwarded.log"),
          failsOn: "first"
        }
      }
    });

    assert.deepEqual(messages(lines), ["first", "log forwarding stopped", "last"]);
  });

  test("refuses a transport it cannot find", () => {
    for (const target of ["./missing.ts", "not-installed"]) {
      assert.throws(
        () => new ServerLog({
          base: kFixtures,
          transport: { target }
        }),
        { message: `the log transport "${target}" was not found from "${kFixtures}"` }
      );
    }
  });
});
