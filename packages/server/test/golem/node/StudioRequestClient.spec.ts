// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  Client,
  connectWebSocket
} from "@jolly-pixel/network/client";

// Import Internal Dependencies
import { serveBackend } from "../../helpers/serverBackend.ts";
import {
  publishStudioTargets,
  signedInSocket,
  type Browser,
  type ServedBackend
} from "#src/testing.ts";
import { StudioRequestClient } from "#src/golem/StudioRequestClient.ts";
import { StudioRequestResponder } from "#src/golem/StudioRequestResponder.ts";
import { StudioRequestFailedError } from "#src/golem/errors/StudioRequestFailedError.ts";
import type { StudioRequestBody } from "#src/golem/studioRequest.ts";
import {
  GOLEM_TOKENS_URL_PATH,
  createdAgentTokenReplySchema
} from "#src/golem/api.ts";

// CONSTANTS
const kPassword = "p".repeat(43);
const kTimeoutMs = 10_000;

async function signedIn(
  backend: ServedBackend,
  username: string
): Promise<Browser> {
  const account = backend.browser();
  await account.client.register(username, kPassword);

  return account;
}

async function golemClient(
  backend: ServedBackend,
  owner: Browser
): Promise<Client> {
  const response = await owner.fetch(
    new URL(`.${GOLEM_TOKENS_URL_PATH}`, backend.url),
    {
      method: "POST",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({ name: "Golem" })
    }
  );
  const token = createdAgentTokenReplySchema.parse(await response.json());

  return new Client({
    reconnect: false,
    socket: () => connectWebSocket({
      url: backend.socketUrl,
      credential: token.value
    })
  });
}

function personClient(
  backend: ServedBackend,
  account: Browser
): Client {
  return new Client({
    reconnect: false,
    socket: () => signedInSocket(backend.socketUrl, account)
  });
}

describe("StudioRequestClient", { timeout: kTimeoutMs }, () => {
  test("carries a golem's request to its owner's studio and the answer back", async() => {
    await using backend = await serveBackend();
    const alice = await signedIn(backend, "Alice");
    const person = personClient(backend, alice);
    const agent = await golemClient(backend, alice);
    const asked: number[] = [];
    using studio = StudioRequestResponder.join(person, async(body) => {
      assert.equal(body.action, "capture");
      asked.push(body.frames);
      if (body.frames > 100) {
        throw new Error("Too many frames for this test.");
      }

      return { frames: body.frames };
    });
    using golem = StudioRequestClient.join(agent);
    try {
      await publishStudioTargets(studio, { assetIds: ["map"], play: false });

      const body: StudioRequestBody = {
        action: "capture",
        target: { kind: "asset", assetId: "map" },
        frames: 30
      };
      const answer = await golem.ask(body);
      const refused = await golem.ask({ ...body, frames: 300 }).catch((error: unknown) => error);
      const missing = await golem.ask({ ...body, target: { kind: "play" } }).catch((error: unknown) => error);

      assert.deepEqual(answer, { frames: 30 });
      assert.deepEqual(asked, [30, 300]);
      assert.ok(refused instanceof StudioRequestFailedError);
      assert.equal(refused.message, "Too many frames for this test.");
      assert.ok(missing instanceof StudioRequestFailedError);
      assert.match(missing.message, /Play with profiler/);
    }
    finally {
      person.destroy();
      agent.destroy();
    }
  });
});
