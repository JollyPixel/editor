// Import Node.js Dependencies
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import {
  describe,
  it,
  type TestContext
} from "node:test";

// Import Internal Dependencies
import {
  PortFile,
  type Listen
} from "../../src/server/PortFile.ts";
import { tempDir } from "../helpers/tempDir.ts";

// CONSTANTS
const kAssignedPort = 52001;

interface Refusal {
  port: number;
  code: string;
}

async function portFile(
  t: TestContext
): Promise<string> {
  const directory = await tempDir(t, "desktop-port-");

  return path.join(directory, "state", "local-server.json");
}

function fakeListen(
  requested: number[],
  refusal: Refusal | null = null
): Listen {
  return async(port) => {
    requested.push(port);
    if (port === refusal?.port) {
      throw Object.assign(new Error(`listen ${refusal.code}`), {
        code: refusal.code
      });
    }

    return new URL(`http://127.0.0.1:${port === 0 ? kAssignedPort : port}/`);
  };
}

describe("PortFile", () => {
  it("listens on any port first, then on that same port next time", async(t) => {
    const file = await portFile(t);
    const requested: number[] = [];

    const url = await new PortFile(file).listen(fakeListen(requested));
    await new PortFile(file).listen(fakeListen(requested));

    assert.equal(url.port, String(kAssignedPort));
    assert.deepEqual(requested, [0, kAssignedPort]);
  });

  it("listens on any port and remembers it when the remembered one is taken", async(t) => {
    const file = await portFile(t);
    await new PortFile(file).listen(async() => new URL("http://127.0.0.1:4100/"));
    const requested: number[] = [];

    await new PortFile(file).listen(fakeListen(requested, {
      port: 4100,
      code: "EADDRINUSE"
    }));
    await new PortFile(file).listen(fakeListen(requested));

    assert.deepEqual(requested, [4100, 0, kAssignedPort]);
  });

  it("rethrows any other listen failure without retrying", async(t) => {
    const file = await portFile(t);
    await new PortFile(file).listen(async() => new URL("http://127.0.0.1:4100/"));
    const requested: number[] = [];

    await assert.rejects(
      new PortFile(file).listen(fakeListen(requested, {
        port: 4100,
        code: "EACCES"
      })),
      { code: "EACCES" }
    );
    assert.deepEqual(requested, [4100]);
  });

  it("listens on any port when the file holds no valid port", async(t) => {
    const file = await portFile(t);
    await fs.mkdir(path.dirname(file), { recursive: true });

    for (const text of ["{", "{\"port\":70000}", "{\"port\":\"80\"}"]) {
      await fs.writeFile(file, text);
      const requested: number[] = [];

      await new PortFile(file).listen(fakeListen(requested));

      assert.deepEqual(requested, [0], text);
    }
  });
});
