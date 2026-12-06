// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

// Import Third-party Dependencies
import { sceneDocumentKind } from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import type { ScriptRun } from "#src/mcp/ScriptRunner.ts";
import type { StudioStatus } from "#src/peer/Golem.ts";
import { AssetPeer } from "../helpers/AssetPeer.ts";
import { McpAgent } from "../helpers/McpAgent.ts";
import {
  actorNamed,
  createForest
} from "../helpers/mcpScene.ts";
import { tempDir } from "../helpers/tempDir.ts";
import {
  STUDIO_SUITE_TIMEOUT_MS,
  createAgentToken,
  registered,
  serveStudio
} from "../helpers/studio.ts";

// CONSTANTS
const kGolemDocs = path.join(import.meta.dirname, "..", "..", "docs");
const kSkillFile = path.join(import.meta.dirname, "..", "..", "skill", "SKILL.md");
const kNoStudio = "http://127.0.0.1:9";

interface SchemaVariant {
  properties: {
    action: {
      const: string;
    };
  };
}

interface TruncatedResult {
  truncated: boolean;
  length: number;
  head: string;
}

function renamed(
  id: string,
  name: string
): object {
  return {
    action: "node-renamed",
    id,
    name
  };
}

function pillar(
  index: number
): object {
  return {
    id: `pillar-${index}`,
    name: `Pillar ${index}`,
    parentId: null,
    visible: true,
    transform: {
      position: {
        x: index,
        y: 0,
        z: 0
      },
      rotation: {
        x: 0,
        y: 0,
        z: 0
      },
      scale: {
        x: 1,
        y: 1,
        z: 1
      }
    },
    components: []
  };
}

describe("GolemMcpServer", { timeout: STUDIO_SUITE_TIMEOUT_MS }, () => {
  test("creates and edits a scene a peer watches, then reports it open", async() => {
    await using backend = await serveStudio();
    const bob = await registered(backend, "Bob");
    const builder = await createAgentToken(backend, bob, "Builder");
    const watcher = await createAgentToken(backend, bob, "Watcher");
    await using agent = await McpAgent.connect({
      url: backend.url,
      token: builder.value
    });

    const assetId = await createForest(agent);
    const opened = await agent.call<{
      kind: string;
      schema: string;
      intents: { name: string; }[];
    }>("asset_open", { assetId });
    assert.equal(opened.kind, "scene");
    assert.ok(opened.intents.some(({ name }) => name === "addActors"));
    const schema = JSON.parse(await agent.read(opened.schema));
    assert.ok(schema.oneOf.some(
      (command: SchemaVariant) => command.properties.action.const === "node-renamed"
    ));
    using peer = await AssetPeer.join({
      socketUrl: backend.socketUrl,
      credential: watcher.value,
      assetId,
      documentKind: sceneDocumentKind()
    });
    const sunId = await actorNamed(agent, assetId, "Sun");

    await agent.call("asset_apply", {
      assetId,
      commands: [renamed(sunId, "Moon")]
    });
    await agent.call("presence_activity", {
      assetId,
      label: "Lighting the night"
    });

    await peer.until(() => peer.synced.document.tree.actor(sunId)?.name === "Moon" &&
      peer.peerNamed("Builder")?.presence.activity !== undefined);
    assert.deepEqual(
      peer.peerNamed("Builder")?.presence.activity,
      { label: "Lighting the night" }
    );
    const status = await agent.call<StudioStatus>("studio_status");
    assert.deepEqual(status.assets, [
      {
        assetId,
        kind: "scene",
        unanswered: 0,
        peers: [
          {
            name: "Watcher",
            role: "admin",
            via: "golem"
          }
        ]
      }
    ]);
    assert.deepEqual(await agent.call("catalog_list", { folder: "levels" }), [
      {
        assetId,
        kind: "scene",
        path: "levels/forest.scene.json"
      }
    ]);
  });

  test("restores a tag while the scene is open", async() => {
    await using backend = await serveStudio();
    const bob = await registered(backend, "Bob");
    await using agent = await McpAgent.connect({
      url: backend.url,
      token: (await createAgentToken(backend, bob, "Builder")).value
    });
    const assetId = await createForest(agent);
    const sunId = await actorNamed(agent, assetId, "Sun");
    await agent.call("catalog_tag", {
      assetId,
      name: "before-night"
    });
    await agent.call("asset_apply", {
      assetId,
      commands: [renamed(sunId, "Moon")]
    });

    await agent.call("catalog_restore", {
      assetId,
      tag: "before-night"
    });

    assert.equal(await actorNamed(agent, assetId, "Sun"), sunId);
  });

  test("truncates a read too large for one tool result", async() => {
    await using backend = await serveStudio();
    const bob = await registered(backend, "Bob");
    await using agent = await McpAgent.connect({
      url: backend.url,
      token: (await createAgentToken(backend, bob, "Builder")).value
    });
    const assetId = await createForest(agent);
    await agent.call("asset_apply", {
      assetId,
      commands: Array.from({ length: 300 }, (_, index) => {
        return {
          action: "node-added",
          nodes: [pillar(index)]
        };
      })
    });

    const read = await agent.call<TruncatedResult>("asset_read", { assetId });

    assert.equal(read.truncated, true);
    assert.ok(read.length > read.head.length);
  });

  test("tells the agent the studio is unreachable", async() => {
    await using agent = await McpAgent.connect({
      url: kNoStudio,
      token: "any",
      timeoutMs: 100
    });

    const error = await agent.error("studio_status");

    assert.match(error, /studio at http:\/\/127\.0\.0\.1:9\/ is not reachable/);
  });

  test("runs scripts from the folder it is given", async(t) => {
    const scriptsDir = await tempDir(t, "golem-mcp-scripts-");
    fs.writeFileSync(path.join(scriptsDir, "hello.mjs"), "console.log(\"hello\");");
    await using agent = await McpAgent.connect({
      url: kNoStudio,
      token: "any",
      scriptsDir
    });

    const run = await agent.call<ScriptRun>("script_run", {
      script: "hello.mjs"
    });

    assert.equal(run.exitCode, 0);
    assert.equal(run.stdout, "hello\n");
  });

  test("ends the guide with the project's AGENTS.md", async() => {
    await using backend = await serveStudio();
    const bob = await registered(backend, "Bob");
    await using agent = await McpAgent.connect({
      url: backend.url,
      token: (await createAgentToken(backend, bob, "Builder")).value
    });
    const skill = fs.readFileSync(kSkillFile, "utf-8");
    assert.equal(await agent.read("jollypixel://guide"), skill);

    const { assetId } = await agent.call<{ assetId: string; }>(
      "catalog_create",
      { path: "AGENTS.md" }
    );
    await agent.intent(assetId, "write", {
      text: "Name every actor in French.\n"
    });
    const guide = await agent.read("jollypixel://guide");

    assert.ok(guide.startsWith(skill));
    assert.match(guide, /\n## This project\n/);
    assert.ok(guide.endsWith("\n\nName every actor in French.\n\n"));
  });

  test("serves package docs without a studio, but no file outside docs/", async() => {
    await using agent = await McpAgent.connect({
      url: kNoStudio,
      token: "any"
    });

    assert.equal(
      await agent.read("jollypixel://docs/golem/Golem.md"),
      fs.readFileSync(path.join(kGolemDocs, "Golem.md"), "utf-8")
    );
    await assert.rejects(
      agent.read("jollypixel://docs/golem/..%2FREADME.md"),
      /No documentation/
    );
  });
});
