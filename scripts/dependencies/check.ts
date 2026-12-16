// Import Node.js Dependencies
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

// Import Internal Dependencies
import { ROOT_DIR } from "../workspace/root.ts";
import { WorkspaceProject } from "../workspace/WorkspaceProject.ts";
import { DependencyInventory } from "./DependencyInventory.ts";

// CONSTANTS
const kInventoryFile = path.join(ROOT_DIR, "DEPENDENCIES.md");

const { values } = parseArgs({
  options: {
    write: {
      type: "boolean",
      default: false
    }
  }
});

const workspaces = WorkspaceProject.all();
if (values.write) {
  fs.writeFileSync(
    kInventoryFile,
    new DependencyInventory(workspaces, readInventory()).toMarkdown()
  );
}

const problems = [
  ...new DependencyInventory(workspaces, readInventory()).problems()
];
if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exitCode = 1;
}

function readInventory(): string {
  return fs.existsSync(kInventoryFile) ?
    fs.readFileSync(kInventoryFile, "utf8") :
    "";
}
