// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { setTimeout } from "node:timers/promises";

// Import Third-party Dependencies
import type { CodeCheck } from "@jolly-pixel/asset.script/golem";

// Import Internal Dependencies
import { MAX_PROJECT_INSTRUCTIONS_LENGTH } from "#src/mcp/projectInstructions.ts";
import { RESULT_MAX_LENGTH } from "#src/mcp/tools/results.ts";
import { McpAgent } from "../helpers/McpAgent.ts";
import {
  STUDIO_SUITE,
  ServedStudio,
  openListed,
  peerNamed,
  until
} from "../helpers/ServedStudio.ts";

// CONSTANTS
const kPackageRoot = path.join(import.meta.dirname, "..", "..");

interface OpenedAsset {
  kind: string;
  schema: string;
  guide: string;
  intents: { name: string; description: string; input: { type: string; }; }[];
}

describe("GolemMcpServer", STUDIO_SUITE, () => {
  test("edits a scene a peer watches, then reports it open until it closes it", async() => {
    await using studio = await ServedStudio.open();
    const agent = await studio.mcp("Bob");
    const watcher = await studio.golem("Bob", "Watcher");
    const assetId = await agent.create("levels/forest.scene.json");
    const seen = await openListed(watcher, assetId);

    const [sun] = await agent.intent<{ id: string; }[]>(assetId, "addActors", {
      actors: [{ name: "Sun" }]
    });
    const commands = [{ action: "node-renamed", id: sun.id, name: "Moon" }];
    assert.deepEqual(await agent.call("asset_apply", { assetId, commands }), { assetId, applied: 1 });
    assert.partialDeepStrictEqual(await agent.call("studio_status"), { assets: [{ unanswered: 0 }] });
    await agent.call("presence_activity", { assetId, label: "Lighting", progress: 0.5 });
    function activity(): unknown {
      return peerNamed(seen.peers(), "Builder")?.presence.activity;
    }
    await until(() => seen.tree.actor(sun.id)?.name === "Moon" && Boolean(activity()));

    assert.deepEqual(activity(), { label: "Lighting", progress: 0.5 });
    assert.partialDeepStrictEqual(await agent.call("studio_status"), {
      url: studio.url.href,
      role: "admin",
      peers: [{ name: "Watcher", role: "admin", via: "golem" }],
      assets: [{
        assetId,
        kind: "scene",
        unanswered: 0,
        peers: [{ name: "Watcher", role: "admin", via: "golem" }]
      }],
      unreadChat: 0
    });
    await agent.call("presence_clear");
    await until(() => !activity());
    await agent.call("asset_close", { assetId });
    assert.partialDeepStrictEqual(await agent.call("studio_status"), { assets: [] });
    assert.match(await agent.error("asset_close", { assetId }), /closed/i);
  });

  test("lists, renames, tags, restores and duplicates assets", async() => {
    await using studio = await ServedStudio.open();
    const agent = await studio.mcp("Bob");
    const notes = await agent.create("docs/notes.md");
    const scene = await agent.create("docs/a.scene.json");
    await agent.create("docs2/other.md");

    await agent.call("catalog_rename", { assetId: notes, to: "docs/todo.md" });
    const listed = [
      { assetId: scene, kind: "scene", path: "docs/a.scene.json" },
      { assetId: notes, kind: "text", path: "docs/todo.md" }
    ];
    assert.deepEqual(await agent.call("catalog_list", { folder: "docs/" }), listed);
    assert.deepEqual(await agent.call("catalog_list", { kind: "scene" }), [listed[0]]);
    const { text } = await agent.result("catalog_preview", { assetId: notes });
    assert.match(text, /has no preview/);

    await agent.intent(notes, "write", { text: "before" });
    assert.partialDeepStrictEqual(
      await agent.call("catalog_tag", { assetId: notes, name: "draft" }),
      { assetId: notes, name: "draft" }
    );
    await agent.intent(notes, "write", { text: "after" });
    await agent.call("catalog_restore", { assetId: notes, tag: "draft" });
    assert.equal(await agent.call("asset_read", { assetId: notes }), "before");

    const copy = await agent.call<{ assetId: string; }>(
      "catalog_duplicate",
      { assetId: notes, path: "docs/copy.md" }
    );
    await agent.call("asset_open", copy);
    assert.equal(await agent.call("asset_read", copy), "before");

    const long = "a".repeat(RESULT_MAX_LENGTH);
    await agent.intent(notes, "write", { text: long });
    assert.deepEqual(await agent.call("asset_read", { assetId: notes }), {
      truncated: true,
      length: RESULT_MAX_LENGTH + 2,
      head: `"${long.slice(1)}`
    });
  });

  test("opens every kind the studio serves, with its guide, intents and command schema", async() => {
    await using studio = await ServedStudio.open();
    const agent = await studio.mcp("Bob");
    const { resources } = await agent.client.listResources();
    const uris = new Set(resources.map(({ uri }) => uri));
    assert.ok(uris.has("jollypixel://docs/golem/Golem.md"));

    for (const [file, kind, intent, input] of [
      ["a.scene.json", "scene", "addActors", { actors: [] }],
      ["a.md", "text", "lines", {}],
      ["a.ts", "script", "lines", {}],
      ["a.tsl.ts", "shader", "lines", {}],
      ["a.voxelmap.json", "voxelmap", "summary", undefined],
      ["a.blockset.json", "blockset", "fillRect", { x: 0, y: 0, width: 1, height: 1, color: "#369" }],
      ["a.pixelart", "pixelart", "readPixels", { x: 0, y: 0, width: 1, height: 1 }],
      ["a.voxelmodel.json", "voxelmodel", "addMaterials", { materials: [{ name: "Rubber" }] }],
      ["a.environment.json", "environment", "change", { preset: "day" }]
    ] as const) {
      const assetId = await agent.create(`${kind}/${file}`);
      const opened = await agent.call<OpenedAsset>("asset_open", { assetId });
      const { [intent]: listed } = Object.fromEntries(
        opened.intents.map((candidate) => [candidate.name, candidate])
      );

      assert.equal(opened.kind, kind);
      assert.ok(opened.guide.length > 0, kind);
      assert.equal(listed?.input.type, "object", kind);
      assert.ok(listed.description.length > 0, kind);
      assert.ok(uris.has(opened.schema), kind);
      assert.match(await agent.read(opened.schema), /"action"/, kind);
      await agent.intent(assetId, intent, input);
    }
  });

  test("refuses an intent the kind lacks, or an input outside its schema", async() => {
    await using studio = await ServedStudio.open();
    const agent = await studio.mcp("Bob");
    const assetId = await agent.create("dusk.environment.json");
    const file = await agent.call("asset_read", { assetId });

    for (const [intent, input, reason] of [
      ["repaint", {}, /"environment" assets have no "repaint" intent; they have change/],
      ["toString", {}, /no "toString" intent/],
      ["change", { fog: { kind: "volumetric" } }, /intent input is invalid[\s\S]*fog\.kind/]
    ] as const) {
      assert.match(await agent.error("asset_intent", { assetId, intent, input }), reason);
    }
    assert.deepEqual(await agent.call("asset_read", { assetId }), file);
  });

  test("answers the diagnostics of a script edit, under the project's saved lint config", async() => {
    await using studio = await ServedStudio.open();
    const agent = await studio.mcp("Bob");
    const config = await agent.create(".oxlintrc.json");
    const script = await agent.create("scripts/Same.ts");
    async function codes(
      intent: string,
      input?: Record<string, unknown>
    ): Promise<(string | null)[]> {
      const check = await agent.intent<CodeCheck>(script, intent, input);
      assert.equal(check.linted, true);

      return check.diagnostics.map(({ code }) => code);
    }

    const text = "export const same: string = 2;\ndebugger;\n";
    assert.deepEqual(await codes("write", { text }), ["ts(2322)", "eslint(no-debugger)"]);
    assert.deepEqual(await codes("write", { text: "export const same = (a: number) => a == 2;\n" }), []);
    await agent.intent(config, "write", { text: "{ \"rules\": { \"eqeqeq\": \"error\" } }\n" });
    let found = await codes("check");
    while (found.length === 0) {
      await setTimeout(100);
      found = await codes("check");
    }

    assert.deepEqual(found, ["eslint(eqeqeq)"]);
  });

  test("ends the guide with the project's root AGENTS.md, cut when it is long", async() => {
    await using studio = await ServedStudio.open();
    const agent = await studio.mcp("Bob");
    const skill = fs.readFileSync(path.join(kPackageRoot, "skill", "SKILL.md"), "utf-8");
    await agent.create("docs/AGENTS.md");
    assert.equal(await agent.read("jollypixel://guide"), skill);

    const assetId = await agent.create("AGENTS.md");
    await agent.intent(assetId, "write", { text: "Name every actor in French." });
    const guide = await agent.read("jollypixel://guide");
    assert.ok(guide.startsWith(`${skill}\n## This project\n`));
    assert.ok(guide.includes(`(asset ${assetId})`));
    assert.ok(guide.endsWith("\n\nName every actor in French.\n"));

    const text = "~".repeat(MAX_PROJECT_INSTRUCTIONS_LENGTH + 10);
    await agent.intent(assetId, "write", { text });
    const cut = await agent.read("jollypixel://guide");
    assert.equal(cut.match(/~{9,}/)?.[0].length, MAX_PROJECT_INSTRUCTIONS_LENGTH);
    assert.ok(cut.endsWith(
      `[Cut at 32000 of 32010 characters: read the rest with the lines intent on asset ${assetId}.]\n`
    ));
  });

  test("without a studio, says so and still serves package docs, but no file outside docs/", async() => {
    await using agent = await McpAgent.withoutStudio();

    const unreachable = /studio at http:\/\/127\.0\.0\.1:9\/ is not reachable/;
    assert.match(await agent.error("studio_status"), unreachable);
    assert.match(await agent.read("jollypixel://guide"), /`AGENTS\.md` could not be read \(.*not reachable/);
    assert.equal(
      await agent.read("jollypixel://docs/golem/Golem.md"),
      fs.readFileSync(path.join(kPackageRoot, "docs", "Golem.md"), "utf-8")
    );
    await assert.rejects(agent.read("jollypixel://docs/golem/..%2FREADME.md"), /No documentation/);
  });
});
