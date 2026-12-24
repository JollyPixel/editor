// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { build } from "vite";

// Import Internal Dependencies
import { bootPreloads } from "../../vite/bootPreloads.ts";
import { TempDir } from "../helpers/tempDir.ts";

// CONSTANTS
const kEditorPage = "editors/scene/index.html";

async function buildPages(
  mode: string
) {
  await using dir = await TempDir.create({
    "index.html": "<script type=\"module\" src=\"./main.ts\"></script>",
    [kEditorPage]: "<script type=\"module\" src=\"../../main.ts\"></script>",
    "main.ts": "if (location.search) { void import(\"./offline.ts\"); }\nexport {};\n",
    "offline.ts": "import { kinds } from \"./kinds.ts\";\nexport const connect = () => kinds;\n",
    "kinds.ts": "export const kinds = [\"scene\"];\n"
  });
  await build({
    root: dir.root,
    mode,
    base: "./",
    configFile: false,
    logLevel: "silent",
    build: {
      rollupOptions: {
        input: ["index.html", kEditorPage].map((page) => dir.path(page))
      }
    },
    plugins: [
      bootPreloads({
        offlineModule: dir.path("offline.ts")
      })
    ]
  });

  return {
    shell: await dir.read("dist/index.html"),
    editor: await dir.read(`dist/${kEditorPage}`)
  };
}

function preloads(
  html: string
): string[] {
  return Array.from(
    html.matchAll(/<link rel="preload" href="([^"]+)" as="fetch"/g),
    ([, href]) => href
  );
}

function offlineScript(
  html: string
): string | undefined {
  return /<script>(if \(new URLSearchParams[^<]+)<\/script>/.exec(html)?.[1];
}

describe("bootPreloads", () => {
  test("preloads the manifest, the session and the ?offline modules on the shell only", async() => {
    const { shell, editor } = await buildPages("production");
    const script = offlineScript(shell);

    assert.match(script ?? "", /"\.\/assets\/offline-[\w-]+\.js"/);
    assert.doesNotMatch(script ?? "", /main-/);
    assert.deepEqual(preloads(shell), [
      "./project-manifest.json",
      "./api/accounts/me"
    ]);
    assert.equal(offlineScript(editor), undefined);
    assert.deepEqual(preloads(editor), []);
  });

  test("preloads the offline modules but no session in the static build", async() => {
    const { shell } = await buildPages("static");

    assert.deepEqual(
      Array.from(
        shell.matchAll(/<link rel="modulepreload" href="\.\/assets\/(\w+)-[^"]+" crossorigin/g),
        ([, name]) => name
      ),
      ["offline"]
    );
    assert.equal(offlineScript(shell), undefined);
    assert.deepEqual(preloads(shell), ["./project-manifest.json"]);
  });
});
