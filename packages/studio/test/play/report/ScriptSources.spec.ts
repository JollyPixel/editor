// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { buildScript } from "@jolly-pixel/scripting";

// Import Internal Dependencies
import { ScriptSources } from "../../../src/play/report/ScriptSources.ts";

// CONSTANTS
const kModules = new URL("http://localhost/studio/api/game/modules/");
const kSource = [
  "interface Hit {",
  "  damage: number;",
  "}",
  "",
  "export function hit(value: Hit): number {",
  "  throw new Error(String(value.damage));",
  "}",
  ""
].join("\n");

function scriptSources(
  code: string,
  fetched: string[] = []
): ScriptSources {
  return new ScriptSources({
    modules: kModules,
    scriptId: (path) => (path === "scripts/My Hit.ts" ? "hit-1" : undefined),
    fetch: (url) => {
      fetched.push(url);

      return Promise.resolve(new Response(code));
    }
  });
}

describe("ScriptSources", () => {
  test("maps a frame in a project script to the script and its source position", async() => {
    const code = await buildScript(kSource);
    const lines = code.split("\n");
    const line = lines.findIndex((text) => text.includes("throw")) + 1;
    const column = lines[line - 1].indexOf("throw") + 1;
    const fetched: string[] = [];
    const sources = scriptSources(code, fetched);
    const url = `${kModules.href}scripts/My%20Hit.ts.js?revision=3`;

    const frame = await sources.resolve({ call: "hit", url, line, column });
    await sources.resolve({ call: "hit", url, line, column });

    assert.deepStrictEqual(frame, {
      call: "hit",
      file: "scripts/My Hit.ts",
      line: 6,
      column: 3,
      script: "hit-1"
    });
    assert.deepStrictEqual(fetched, [url]);
  });

  test("keeps the position of a script served without a source map", async() => {
    const sources = scriptSources("export const a = 1;\n");

    const frame = await sources.resolve({
      call: "",
      url: `${kModules.href}scripts/My%20Hit.ts.js`,
      line: 1,
      column: 14
    });

    assert.deepStrictEqual(frame, {
      call: "",
      file: "scripts/My Hit.ts",
      line: 1,
      column: 14,
      script: "hit-1"
    });
  });

  test("leaves the frames outside project scripts as they are, without fetching", async() => {
    const fetched: string[] = [];
    const sources = scriptSources("", fetched);

    const frames = await Promise.all([
      "http://localhost/studio/play/index.js",
      `${kModules.href}scripts/Unknown.ts.js`,
      "http://elsewhere/studio/api/game/modules/scripts/My%20Hit.ts.js"
    ].map((url) => sources.resolve({ call: "run", url, line: 3, column: 9 })));

    assert.deepStrictEqual(frames.map((frame) => [frame.file, frame.script]), [
      ["http://localhost/studio/play/index.js", null],
      [`${kModules.href}scripts/Unknown.ts.js`, null],
      ["http://elsewhere/studio/api/game/modules/scripts/My%20Hit.ts.js", null]
    ]);
    assert.deepStrictEqual(fetched, []);
  });
});
