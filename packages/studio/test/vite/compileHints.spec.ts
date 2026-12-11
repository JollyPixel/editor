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
import {
  build,
  type Plugin
} from "vite";

// Import Internal Dependencies
import {
  COMPILE_HINT,
  compileHints
} from "../../vite/compileHints.ts";
import {
  createTempDir,
  removeTempDir
} from "../helpers/tempDir.ts";

interface BuiltChunk {
  fileName: string;
  readByLaterPlugin: string;
}

interface BuiltChunks {
  outDir: string;
  chunks: Map<string, BuiltChunk>;
}

describe("compileHints", () => {
  let root: string;
  let hinted: BuiltChunks;

  before(async() => {
    root = await createTempDir("studio-compile-hints-");
    await fs.mkdir(path.join(root, "hot"));
    await fs.writeFile(
      path.join(root, "hot", "editor.ts"),
      [
        "import { small } from \"../small.ts\";",
        "export function open(name: string) { return small() + name; }",
        "export const later = () => import(\"../lazy.ts\");",
        `export const help = "${"editor ".repeat(1_000)}";`
      ].join("\n")
    );
    await fs.writeFile(
      path.join(root, "small.ts"),
      "export function small() { return \"a\"; }\n"
    );
    await fs.writeFile(
      path.join(root, "lazy.ts"),
      "import { small } from \"./small.ts\";\nexport function lazy() { return small(); }\n"
    );
    await fs.writeFile(
      path.join(root, "cold.ts"),
      "export function cold(value: number) { return value * 2; }\n"
    );
    hinted = await buildChunks(root, "hinted", [/\/hot\//]);
  });

  after(async() => {
    await removeTempDir(root);
  });

  test("writes the hint on the first line of a chunk mostly made of matching modules", async() => {
    const lines = (await readChunk(hinted, "editor")).split("\n");

    assert.equal(lines[0], COMPILE_HINT);
    assert.match(lines[1], /__vite__mapDeps/);
  });

  test("leaves a chunk of other modules unhinted", async() => {
    assert.doesNotMatch(await readChunk(hinted, "cold"), /allFunctionsCalledOnLoad/);
  });

  test("hints the chunk before other plugins read the written files", () => {
    assert.ok(hinted.chunks.get("editor")?.readByLaterPlugin.startsWith(COMPILE_HINT));
  });

  test("moves the source map of a hinted chunk down one line", async() => {
    assert.ok((await mappings(hinted, "editor")).startsWith(";;"));
    assert.ok(!(await mappings(hinted, "cold")).startsWith(";"));
  });

  test("names a hinted chunk apart from the same chunk unhinted", async() => {
    const unhinted = await buildChunks(root, "unhinted", []);

    assert.notEqual(unhinted.chunks.get("editor")?.fileName, hinted.chunks.get("editor")?.fileName);
    assert.equal(unhinted.chunks.get("cold")?.fileName, hinted.chunks.get("cold")?.fileName);
  });
});

async function buildChunks(
  root: string,
  name: string,
  modules: RegExp[]
): Promise<BuiltChunks> {
  const outDir = path.join(root, "out", name);
  const chunks = new Map<string, BuiltChunk>();
  await build({
    root,
    configFile: false,
    logLevel: "silent",
    build: {
      outDir,
      sourcemap: true,
      rollupOptions: {
        input: {
          editor: path.join(root, "hot", "editor.ts"),
          cold: path.join(root, "cold.ts")
        },
        preserveEntrySignatures: "exports-only",
        output: {
          entryFileNames: "[name]-[hash].js"
        }
      }
    },
    plugins: [
      readsWrittenChunks(chunks),
      compileHints({ modules })
    ]
  });

  return {
    outDir,
    chunks
  };
}

async function readChunk(
  built: BuiltChunks,
  name: string
): Promise<string> {
  return fs.readFile(path.join(built.outDir, chunkFileName(built, name)), "utf8");
}

async function mappings(
  built: BuiltChunks,
  name: string
): Promise<string> {
  const map = JSON.parse(
    await fs.readFile(path.join(built.outDir, `${chunkFileName(built, name)}.map`), "utf8")
  );

  return map.mappings;
}

function chunkFileName(
  built: BuiltChunks,
  name: string
): string {
  const chunk = built.chunks.get(name);
  assert.ok(chunk, `no chunk named ${name}`);

  return chunk.fileName;
}

function readsWrittenChunks(
  chunks: Map<string, BuiltChunk>
): Plugin {
  return {
    name: "reads-written-chunks",
    async writeBundle(output, bundle) {
      for (const item of Object.values(bundle)) {
        if (item.type === "chunk" && item.isEntry) {
          chunks.set(item.name, {
            fileName: item.fileName,
            readByLaterPlugin: await fs.readFile(path.join(output.dir ?? "", item.fileName), "utf8")
          });
        }
      }
    }
  };
}
