// Import Node.js Dependencies
import path from "node:path";

// Import Internal Dependencies
import { repositoryFiles } from "../workspace/repositoryFiles.ts";
import { ROOT_DIR } from "../workspace/root.ts";
import { WorkspaceProject } from "../workspace/WorkspaceProject.ts";
import { Changesets } from "./Changesets.ts";
import { MarkdownDashes } from "./MarkdownDashes.ts";
import { PathCase } from "./PathCase.ts";
import { TestFiles } from "./TestFiles.ts";

const tracked = repositoryFiles();
const workspaces = WorkspaceProject.all();

const problems = [
  ...new Changesets(ROOT_DIR, workspaces).problems(),
  ...new PathCase(ROOT_DIR, tracked).problems(),
  ...new MarkdownDashes(ROOT_DIR, tracked).problems(),
  ...new TestFiles(tracked, workspaces.map((project) => {
    return {
      directory: path.relative(ROOT_DIR, project.directory).split(path.sep).join("/"),
      manifest: project.manifest
    };
  })).problems()
];
if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exitCode = 1;
}
