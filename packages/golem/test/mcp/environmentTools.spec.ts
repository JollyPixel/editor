// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  createEnvironmentFile,
  type EnvironmentFile
} from "@jolly-pixel/asset.environment/client";

// Import Internal Dependencies
import { McpAgent } from "../helpers/McpAgent.ts";
import { createForest } from "../helpers/mcpScene.ts";
import {
  STUDIO_SUITE_TIMEOUT_MS,
  createAgentToken,
  registered,
  serveStudio
} from "../helpers/studio.ts";

describe("environment tools", { timeout: STUDIO_SUITE_TIMEOUT_MS }, () => {
  test("changes an environment from a preset and points a scene at it", async() => {
    await using backend = await serveStudio();
    const bob = await registered(backend, "Bob");
    await using agent = await McpAgent.connect({
      url: backend.url,
      token: (await createAgentToken(backend, bob, "Builder")).value
    });
    const { assetId } = await agent.call<{ assetId: string; }>(
      "catalog_create",
      { path: "environments/dusk.environment.json" }
    );
    const sceneId = await createForest(agent);

    const opened = await agent.call<{
      guide: string;
      intents: { name: string; input: { properties: object; }; }[];
    }>("asset_open", { assetId });
    assert.match(opened.guide, /`change` intent/);
    assert.deepEqual(opened.intents.map(({ name }) => name), ["change"]);
    assert.ok("fog" in opened.intents[0].input.properties);

    const changed = await agent.intent<string[]>(assetId, "change", {
      preset: "day",
      fog: {
        kind: "linear",
        far: 80
      }
    });
    await agent.intent(sceneId, "useEnvironment", {
      environment: "environments/dusk.environment.json"
    });

    const day = createEnvironmentFile("day");
    const environment = await agent.call<EnvironmentFile>("asset_read", { assetId });
    assert.deepEqual(environment, {
      ...day,
      fog: {
        kind: "linear",
        color: "#c8d2dc",
        near: 10,
        far: 80
      }
    });
    assert.ok(changed.includes("sky") && changed.includes("fog"));
    const scene = await agent.call<{ environment: unknown; }>(
      "asset_read",
      { assetId: sceneId }
    );
    assert.deepEqual(scene.environment, {
      id: assetId,
      kind: "environment"
    });
    assert.match(
      await agent.intentError(sceneId, "useEnvironment", {
        environment: "levels/forest.scene.json"
      }),
      /is a scene, not an environment/
    );
  });

  test("refuses an unknown intent and an input outside its schema", async() => {
    await using backend = await serveStudio();
    const bob = await registered(backend, "Bob");
    await using agent = await McpAgent.connect({
      url: backend.url,
      token: (await createAgentToken(backend, bob, "Builder")).value
    });
    const { assetId } = await agent.call<{ assetId: string; }>(
      "catalog_create",
      { path: "environments/dusk.environment.json" }
    );

    assert.match(
      await agent.error("asset_intent", {
        assetId,
        intent: "repaint"
      }),
      /no "repaint" intent; they have change/
    );
    assert.match(
      await agent.error("asset_intent", {
        assetId,
        intent: "change",
        input: {
          fog: {
            kind: "volumetric"
          }
        }
      }),
      /intent input is invalid[\s\S]*fog\.kind/
    );
    assert.deepEqual(
      await agent.call("asset_read", { assetId }),
      createEnvironmentFile()
    );
  });
});
