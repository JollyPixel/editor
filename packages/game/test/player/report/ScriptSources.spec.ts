// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { buildScript } from "@jolly-pixel/scripting";

// Import Internal Dependencies
import { ScriptSources } from "#src/player/report/ScriptSources.ts";
import { parseStack } from "#src/player/report/StackFrames.ts";

// CONSTANTS
const kGame = "http://localhost/studio/api/game/";
const kModules = `${kGame}modules/`;
const kHitUrl = `${kModules}scripts/My%20Hit.ts.js?revision=3`;
const kSource = `interface Hit {
  damage: number;
}

export function hit(value: Hit): number {
  throw new Error(String(value.damage));
}
`;

function scriptSources(
  code: string,
  status = 200
) {
  const fetched: string[] = [];

  return {
    fetched,
    sources: new ScriptSources({
      game: new URL(kGame),
      scriptId: (path) => (path === "scripts/My Hit.ts" ? "hit-1" : undefined),
      fetch: async(url) => {
        fetched.push(url);

        return new Response(code, { status });
      }
    })
  };
}

describe("parseStack", () => {
  test("reads Chromium, Firefox and Safari frames, named, anonymous and async", () => {
    const script = "http://localhost/api/game/modules/Player.ts.js?revision=2";
    const engine = "http://localhost/play/index.js";
    const stack = [
      "Error: boom",
      `    at Player.update (${script}:12:5)`,
      `    at ${engine}:3:9`,
      `    at async load (${engine}:40:1)`,
      "    at <anonymous>",
      `update@${script}:12:5`,
      `@${engine}:3:9`,
      "    at native (not-a-url:1:2)"
    ].join("\n");

    assert.deepEqual(
      parseStack(stack).map(({ call, url, line, column }) => [call, url, line, column]),
      [
        ["Player.update", script, 12, 5],
        ["", engine, 3, 9],
        ["load", engine, 40, 1],
        ["update", script, 12, 5],
        ["", engine, 3, 9]
      ]
    );
  });
});

describe("ScriptSources", () => {
  test("maps a frame in a project script to the script and its source position", async() => {
    const code = await buildScript(kSource);
    const lines = code.split("\n");
    const index = lines.findIndex((text) => text.includes("throw"));
    const { sources, fetched } = scriptSources(code);
    const frame = {
      call: "hit",
      url: kHitUrl,
      line: index + 1,
      column: lines[index].indexOf("throw") + 1
    };

    await sources.resolve(frame);

    assert.deepEqual(await sources.resolve(frame), {
      call: "hit",
      file: "scripts/My Hit.ts",
      line: 6,
      column: 3,
      script: "hit-1"
    });
    assert.deepEqual(fetched, [kHitUrl]);
  });

  test("keeps the position of a script served without a source map, or not served", async() => {
    for (const [code, status] of [
      ["export const a = 1;\n", 200],
      [await buildScript(kSource), 404]
    ] as const) {
      const { sources } = scriptSources(code, status);

      assert.deepEqual(await sources.resolve({ call: "", url: kHitUrl, line: 1, column: 14 }), {
        call: "",
        file: "scripts/My Hit.ts",
        line: 1,
        column: 14,
        script: "hit-1"
      });
    }
  });

  test("leaves the frames outside project scripts as they are, without fetching", async() => {
    const { sources, fetched } = scriptSources("");

    for (const url of [
      "http://localhost/studio/play/index.js",
      `${kModules}scripts/Unknown.ts.js`,
      `${kModules}scripts/%E0%A4%A.ts.js`,
      "http://elsewhere/studio/api/game/modules/scripts/My%20Hit.ts.js"
    ]) {
      const { file, script } = await sources.resolve({ call: "run", url, line: 3, column: 9 });

      assert.deepEqual([file, script], [url, null]);
    }
    assert.deepEqual(fetched, []);
  });
});
