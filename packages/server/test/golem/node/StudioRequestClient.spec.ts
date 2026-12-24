// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { StudioRequestBody } from "#src/golem/studioRequest.ts";
import { StudioRequestClient } from "#src/golem/StudioRequestClient.ts";
import { StudioRequestResponder } from "#src/golem/StudioRequestResponder.ts";
import {
  SHARES_URL_PATH,
  createdShareReplySchema
} from "#src/shares/api.ts";
import { publishStudioTargets } from "#src/testing.ts";
import { sendJson } from "../../helpers/requests.ts";
import { serveBackend } from "../../helpers/serverBackend.ts";
import { StudioClients } from "../../helpers/StudioClients.ts";

// CONSTANTS
const kTimeoutMs = 10_000;

describe("StudioRequestClient", { timeout: kTimeoutMs }, () => {
  test("carries a golem's request to its owner's studio and the answer back", async() => {
    await using backend = await serveBackend();
    using clients = new StudioClients(backend);
    const alice = await backend.signedIn("Alice");
    using studio = StudioRequestResponder.join(clients.person(alice), async(body) => {
      assert.ok(body.action === "capture");
      if (body.frames > 100) {
        throw new Error("Too many frames for this test.");
      }

      return { frames: body.frames };
    });
    const { value } = await clients.token(alice);
    using golem = StudioRequestClient.join(clients.holder(value));
    await publishStudioTargets(studio, { assetIds: ["map"], play: false });
    const body: StudioRequestBody = {
      action: "capture",
      target: { kind: "asset", assetId: "map" },
      frames: 30
    };

    assert.deepEqual(await golem.ask(body), { frames: 30 });
    await assert.rejects(golem.ask({ ...body, frames: 300 }), {
      name: "StudioRequestFailedError",
      message: "Too many frames for this test."
    });
    await assert.rejects(golem.ask({ ...body, target: { kind: "play" } }), {
      name: "StudioRequestFailedError",
      message: /Play with profiler/
    });
  });

  test("stops waiting when aborted, disposed or refused the room", async() => {
    await using backend = await serveBackend();
    using clients = new StudioClients(backend);
    const alice = await backend.signedIn("Alice");
    const asked = Promise.withResolvers<void>();
    using studio = StudioRequestResponder.join(clients.person(alice), () => {
      asked.resolve();

      return Promise.withResolvers<never>().promise;
    });
    const { value } = await clients.token(alice);
    const golem = StudioRequestClient.join(clients.holder(value));
    await publishStudioTargets(studio, { assetIds: [], play: true });
    const body: StudioRequestBody = {
      action: "capture",
      target: { kind: "play" },
      frames: 30
    };
    const aborted = new AbortController();
    const reason = new Error("the user stopped the golem");

    const waiting = golem.ask(body, { signal: aborted.signal });
    await asked.promise;
    aborted.abort(reason);
    await assert.rejects(waiting, reason);
    await assert.rejects(golem.ask(body, { signal: aborted.signal }), reason);

    const closing = golem.ask(body);
    golem[Symbol.dispose]();
    await assert.rejects(closing, /The connection to the studio was closed/);

    const response = await sendJson(alice, new URL(SHARES_URL_PATH, backend.url), {
      assetId: "map-overworld",
      lifetime: "1d"
    });
    const { link } = createdShareReplySchema.parse(await response.json());
    using guest = StudioRequestClient.join(clients.holder(link.token));
    await assert.rejects(guest.ask(body), /The studio refused the request room/);
  });
});
