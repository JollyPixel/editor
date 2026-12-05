// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { McpAgent } from "../helpers/McpAgent.ts";
import {
  STUDIO_SUITE_TIMEOUT_MS,
  createAgentToken,
  registered,
  serveStudio
} from "../helpers/studio.ts";

describe("text intents", { timeout: STUDIO_SUITE_TIMEOUT_MS }, () => {
  test("writes, replaces and reads back a range of lines", async() => {
    await using backend = await serveStudio();
    const bob = await registered(backend, "Bob");
    await using agent = await McpAgent.connect({
      url: backend.url,
      token: (await createAgentToken(backend, bob, "Builder")).value
    });
    const { assetId } = await agent.call<{ assetId: string; }>(
      "catalog_create",
      { path: "notes/todo.md" }
    );

    await agent.intent(assetId, "write", {
      text: "# Todo\n- bread\n- milk\n- bread\n"
    });
    await agent.intent(assetId, "replace", {
      search: "- milk\n",
      replace: ""
    });

    assert.deepEqual(await agent.intent(assetId, "lines", {
      from: 2,
      to: 9
    }), {
      from: 2,
      to: 4,
      lineCount: 4,
      text: "- bread\n- bread\n"
    });
  });
});
