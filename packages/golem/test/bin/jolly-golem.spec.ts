// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import path from "node:path";
import { text } from "node:stream/consumers";

// Import Third-party Dependencies
import { parseAgentBridgeState } from "@jolly-pixel/server";

// Import Internal Dependencies
import {
  STUDIO_SUITE,
  ServedStudio,
  peerNamed,
  until
} from "../helpers/ServedStudio.ts";

// CONSTANTS
const kEntry = path.join(import.meta.dirname, "..", "..", "src", "bin", "jolly-golem.ts");
const kEchoAgent = path.join(import.meta.dirname, "..", "fixtures", "echoAgent.ts");

async function jollyGolem(
  t: TestContext,
  ...args: string[]
) {
  const child = spawn(process.execPath, [kEntry, ...args], {
    stdio: ["ignore", "pipe", "pipe"],
    signal: t.signal
  });
  const [stdout, stderr, [exitCode]] = await Promise.all([
    text(child.stdout),
    text(child.stderr),
    once(child, "close")
  ]);

  return { stdout, stderr, exitCode };
}

describe("jolly-golem", STUDIO_SUITE, () => {
  test("bridges an agent command to the chat until its token is revoked", async(t) => {
    await using studio = await ServedStudio.open();
    const { token, value } = await studio.token("Alice");
    const owner = await studio.chat("Alice");
    const running = jollyGolem(
      t,
      "bridge",
      ...["--url", studio.url.href, "--token", value],
      ...["--agent", `"${process.execPath}" "${kEchoAgent}"`]
    );
    await until(
      () => parseAgentBridgeState(peerNamed(owner.room, "Builder")?.presence)?.turn === "idle"
    );

    await owner.say("ping");
    await until(() => owner.messages.length === 2);
    await studio.revoke("Alice", token.id);

    const [, reply] = owner.messages;
    assert.equal(reply.username, "Builder");
    assert.match(reply.text, /^Echo: ping .*jolly-golem\.ts","mcp","--chat","bridged"\]/);
    const { stderr, exitCode } = await running;
    assert.match(stderr, /GolemTokenRefusedError/);
    assert.equal(exitCode, 1);
  });

  test("prints the studio status, or how to use it", async(t) => {
    await using studio = await ServedStudio.open();
    const { value } = await studio.token("Alice");

    const [status, help, unknown, mode] = await Promise.all([
      jollyGolem(t, "status", "--url", studio.url.href, "--token", value),
      jollyGolem(t, "--help"),
      jollyGolem(t, "dance"),
      jollyGolem(t, "mcp", "--chat", "loud")
    ]);

    assert.equal(status.exitCode, 0, status.stderr);
    assert.partialDeepStrictEqual(JSON.parse(status.stdout), { url: studio.url.href, assets: [] });
    assert.deepEqual([help.exitCode, unknown.exitCode, mode.exitCode], [0, 1, 1]);
    assert.match(help.stderr, /^Usage: jolly-golem/);
    assert.match(mode.stderr, /Unknown chat mode: loud/);
  });
});
