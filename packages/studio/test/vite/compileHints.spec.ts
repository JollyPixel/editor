// Import Node.js Dependencies
import {
  after,
  before,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";

// Import Third-party Dependencies
import { build } from "vite";

// Import Internal Dependencies
import {
  COMPILE_HINT,
  compileHints
} from "../../vite/compileHints.ts";
import { TempDir } from "../helpers/tempDir.ts";

interface BuiltChunk {
  fileName: string;
  readByLaterPlugin: string;
  lines: string[];
  mappings: string;
}

async function buildChunks(
  dir: TempDir,
  modules: RegExp[]
): Promise<Record<string, BuiltChunk>> {
  const chunks: Record<string, BuiltChunk> = {};
  await build({
    root: dir.root,
    configFile: false,
    logLevel: "silent",
    build: {
      sourcemap: true,
      rollupOptions: {
        input: {
          editor: dir.path("hot/editor.ts"),
          cold: dir.path("cold.ts")
        },
        preserveEntrySignatures: "exports-only",
        output: {
          entryFileNames: "[name]-[hash].js"
        }
      }
    },
    plugins: [
      {
        name: "reads-written-chunks",
        async writeBundle(output, bundle) {
          for (const item of Object.values(bundle)) {
            if (item.type === "chunk" && item.isEntry) {
              chunks[item.name] = {
                fileName: item.fileName,
                readByLaterPlugin: await fs.readFile(path.join(output.dir ?? "", item.fileName), "utf8"),
                lines: [],
                mappings: ""
              };
            }
          }
        }
      },
      compileHints({ modules })
    ]
  });
  for (const chunk of Object.values(chunks)) {
    chunk.lines = (await dir.read(`dist/${chunk.fileName}`)).split("\n");
    chunk.mappings = JSON.parse(await dir.read(`dist/${chunk.fileName}.map`)).mappings;
  }

  return chunks;
}

describe("compileHints", () => {
  let dir: TempDir;
  let hinted: Record<string, BuiltChunk>;

  before(async() => {
    dir = await TempDir.create({
      "hot/editor.ts": [
        "import { small } from \"../small.ts\";",
        "export function open(name: string) { return small() + name; }",
        "export const later = () => import(\"../lazy.ts\");",
        `export const help = "${"editor ".repeat(1_000)}";`
      ].join("\n"),
      "small.ts": "export function small() { return \"a\"; }\n",
      "lazy.ts": "import { small } from \"./small.ts\";\nexport function lazy() { return small(); }\n",
      "cold.ts": "export function cold(value: number) { return value * 2; }\n"
    });
    hinted = await buildChunks(dir, [/\/hot\//]);
  });

  after(() => dir[Symbol.asyncDispose]());

  test("hints a chunk mostly made of matching modules, before other plugins read it", () => {
    const { lines, readByLaterPlugin, mappings } = hinted.editor;

    assert.equal(lines[0], COMPILE_HINT);
    assert.match(lines[1], /__vite__mapDeps/);
    assert.ok(readByLaterPlugin.startsWith(COMPILE_HINT));
    assert.ok(mappings.startsWith(";;"));
  });

  test("leaves a chunk of other modules unhinted", () => {
    assert.doesNotMatch(hinted.cold.lines.join("\n"), /allFunctionsCalledOnLoad/);
    assert.ok(!hinted.cold.mappings.startsWith(";"));
  });

  test("names a hinted chunk apart from the same chunk unhinted", async() => {
    const unhinted = await buildChunks(dir, []);

    assert.notEqual(unhinted.editor.fileName, hinted.editor.fileName);
    assert.equal(unhinted.cold.fileName, hinted.cold.fileName);
  });
});
