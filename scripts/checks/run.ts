// Import Internal Dependencies
import { DependencyInventory } from "../dependencies/DependencyInventory.ts";
import { ROOT_DIR } from "../workspace/root.ts";
import { WorkingTree } from "../workspace/WorkingTree.ts";
import { WorkspaceProject } from "../workspace/WorkspaceProject.ts";
import { Changesets } from "./Changesets.ts";
import { ExportsManifest } from "./ExportsManifest.ts";
import { MarkdownDashes } from "./MarkdownDashes.ts";
import { PathCase } from "./PathCase.ts";
import { TestFiles } from "./TestFiles.ts";
import { WorkspaceDescriptions } from "./WorkspaceDescriptions.ts";

const repository = new WorkingTree(ROOT_DIR, WorkspaceProject.all());
const checks = [
  new ExportsManifest(repository),
  new WorkspaceDescriptions(repository),
  new Changesets(repository),
  new PathCase(repository),
  new MarkdownDashes(repository),
  new TestFiles(repository),
  new DependencyInventory(repository)
];
for (const check of checks) {
  for (const problem of check.problems()) {
    console.error(problem);
    process.exitCode = 1;
  }
}
