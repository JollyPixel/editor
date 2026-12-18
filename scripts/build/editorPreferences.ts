// Import Node.js Dependencies
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

// Import Internal Dependencies
import { WorkspaceProject } from "../workspace/WorkspaceProject.ts";

interface EditorPreferencesModule {
  writeEditorPreferences(root: string): Promise<void>;
}

const editors = WorkspaceProject.all().filter(
  (project) => project.manifest.jollypixel?.editor?.preferences !== undefined
);

for (const editor of editors) {
  const require = createRequire(
    path.join(editor.directory, "package.json")
  );
  const entry = require.resolve("@jolly-pixel/asset-server/node");
  const { writeEditorPreferences }: EditorPreferencesModule = await import(
    pathToFileURL(entry).href
  );
  await writeEditorPreferences(editor.directory);
}
