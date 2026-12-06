// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setTimeout } from "node:timers/promises";

// Import Third-party Dependencies
import type { CodeCheck } from "@jolly-pixel/asset.script/golem";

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

describe("script intents", { timeout: STUDIO_SUITE_TIMEOUT_MS }, () => {
  test("answer the lint and type diagnostics of each edit", async() => {
    await using backend = await serveStudio();
    const bob = await registered(backend, "Bob");
    await using agent = await McpAgent.connect({
      url: backend.url,
      token: (await createAgentToken(backend, bob, "Builder")).value
    });
    const { assetId } = await agent.call<{ assetId: string; }>(
      "catalog_create",
      { path: "scripts/Speed.ts" }
    );

    const broken = await agent.intent<CodeCheck>(assetId, "write", {
      text: "export const speed: number = \"fast\";\ndebugger;\n"
    });
    const fixed = await agent.intent<CodeCheck & { replaced: number; }>(
      assetId,
      "replace",
      {
        search: "\"fast\";\ndebugger;",
        replace: "2;"
      }
    );

    assert.deepEqual(
      broken.diagnostics.map(({ line, severity, code }) => {
        return { line, severity, code };
      }),
      [
        {
          line: 1,
          severity: "error",
          code: "ts(2322)"
        },
        {
          line: 2,
          severity: "warning",
          code: "eslint(no-debugger)"
        }
      ]
    );
    assert.equal(broken.linted, true);
    assert.deepEqual(fixed, {
      replaced: 1,
      errors: 0,
      warnings: 0,
      diagnostics: [],
      linted: true
    });
  });
});

describe("project lint config", { timeout: STUDIO_SUITE_TIMEOUT_MS }, () => {
  test("lints scripts with the rules of the root .oxlintrc.json once the studio saved it", async() => {
    await using backend = await serveStudio();
    const bob = await registered(backend, "Bob");
    await using agent = await McpAgent.connect({
      url: backend.url,
      token: (await createAgentToken(backend, bob, "Builder")).value
    });
    const config = await agent.call<{ assetId: string; }>(
      "catalog_create",
      { path: ".oxlintrc.json" }
    );
    const script = await agent.call<{ assetId: string; }>(
      "catalog_create",
      { path: "scripts/Same.ts" }
    );
    await agent.intent(script.assetId, "write", {
      text: "export const same = (a: number) => a == 2;\n"
    });

    await agent.intent(config.assetId, "write", {
      text: "{ \"rules\": { \"eqeqeq\": \"error\" } }\n"
    });
    let check = await agent.intent<CodeCheck>(script.assetId, "check");
    for (let attempt = 0; check.errors === 0 && attempt < 40; attempt++) {
      await setTimeout(250);
      check = await agent.intent<CodeCheck>(script.assetId, "check");
    }

    assert.deepEqual(check.diagnostics.map(({ code }) => code), ["eslint(eqeqeq)"]);
  });
});
