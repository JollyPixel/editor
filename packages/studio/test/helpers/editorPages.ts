// Import Node.js Dependencies
import path from "node:path";

// Import Third-party Dependencies
import {
  EditorPackages,
  type EditorPage
} from "@jolly-pixel/server/node";
import {
  createDist,
  voxelMapEditor
} from "@jolly-pixel/server/testing";

// Import Internal Dependencies
import { EditorPageFiles } from "../../vite/pages/EditorPageFiles.ts";
import { TempDir } from "./tempDir.ts";

// CONSTANTS
export const EDITOR_CSS = "body { margin: 0; }";

export async function builtEditor() {
  const dist = await createDist();
  const parent = new TempDir(path.dirname(dist));

  return {
    dist,
    [Symbol.asyncDispose]: () => parent[Symbol.asyncDispose]()
  };
}

export function editorSources(
  script: string
): Promise<TempDir> {
  return TempDir.create({
    "index.html": "<link rel=\"stylesheet\" href=\"./main.css\">" +
      "<link rel=\"stylesheet\" href=\"./src/editor.css\">" +
      "<script type=\"module\" src=\"./src/index.ts\"></script>",
    "public/main.css": EDITOR_CSS,
    "src/editor.css": EDITOR_CSS,
    "src/index.ts": script
  });
}

export function voxelMapPages(
  dist: string,
  html?: string
): EditorPageFiles {
  const page: EditorPage = html === undefined ?
    {
      kind: "built"
    } :
    {
      kind: "source",
      html
    };

  return new EditorPageFiles(
    new EditorPackages([voxelMapEditor(dist, { page })])
  );
}
