// Import Node.js Dependencies
import fs from "node:fs";
import path from "node:path";

// Import Internal Dependencies
import { ROOT_DIR } from "../workspace/root.ts";
import { WorkingTree } from "../workspace/WorkingTree.ts";
import { WorkspaceProject } from "../workspace/WorkspaceProject.ts";
import { DependencyInventory } from "./DependencyInventory.ts";

const repository = new WorkingTree(ROOT_DIR, WorkspaceProject.all());
fs.writeFileSync(
  path.join(ROOT_DIR, DependencyInventory.fileName),
  new DependencyInventory(repository).toMarkdown()
);

for (const problem of new DependencyInventory(repository).problems()) {
  console.error(problem);
  process.exitCode = 1;
}
