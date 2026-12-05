// Import Node.js Dependencies
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

// Import Internal Dependencies
import { WorkspaceProject } from "../workspace/WorkspaceProject.ts";

interface EditorPreferencesModule {
  writeEditorPreferences(root: string): Promise<void>;
}

async function loadWriter(
  project: WorkspaceProject
): Promise<EditorPreferencesModule> {
  const require = createRequire(path.join(project.directory, "package.json"));
  const entry = require.resolve("@jolly-pixel/asset-server/node");

  return import(pathToFileURL(entry).href);
}

const editors = WorkspaceProject.all().filter(
  (project) => project.manifest.jollypixel?.editor?.preferences !== undefined
);

for (const editor of editors) {
  const { writeEditorPreferences } = await loadWriter(editor);
  await writeEditorPreferences(editor.directory);
}
