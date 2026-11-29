// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Internal Dependencies
import { LogBuffer } from "../../../src/main/local/LogBuffer.ts";
import type { LogLine } from "../../../src/ipc/pages.ts";

describe("LogBuffer", () => {
  it("joins each stream's lines across chunks and line endings", () => {
    const logs = new LogBuffer();
    const emitted: LogLine[] = [];
    logs.on("line", (line) => emitted.push(line));

    logs.write("stdout", "Listening on ");
    logs.write("stderr", "warn: slow\r\nerr");
    logs.write("stdout", "127.0.0.1\nopened castle\n");
    logs.write("stderr", "or: gone\n");

    const expected: LogLine[] = [
      { stream: "stderr", text: "warn: slow" },
      { stream: "stdout", text: "Listening on 127.0.0.1" },
      { stream: "stdout", text: "opened castle" },
      { stream: "stderr", text: "error: gone" }
    ];
    assert.deepEqual(logs.lines(), expected);
    assert.deepEqual(emitted, expected);
  });

  it("ends the unfinished lines before its own note", () => {
    const logs = new LogBuffer();

    logs.write("stdout", "crashed mid-line");
    logs.note("The local server failed.");
    logs.write("stdout", "next run\n");

    assert.deepEqual(logs.lines(), [
      { stream: "stdout", text: "crashed mid-line" },
      { stream: "app", text: "The local server failed." },
      { stream: "stdout", text: "next run" }
    ]);
  });

  it("keeps only the latest lines up to its capacity", () => {
    const logs = new LogBuffer(2);

    logs.write("stdout", "one\ntwo\nthree\n");

    assert.deepEqual(logs.lines().map((line) => line.text), ["two", "three"]);
  });
});
