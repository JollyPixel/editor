// Import Node.js Dependencies
import { parseArgs } from "node:util";

// Import Internal Dependencies
import { WorkspaceProject } from "../workspace/WorkspaceProject.ts";
import { ChangeSet } from "./ChangeSet.ts";
import { E2ESuite } from "./E2ESuite.ts";
import { WorkspaceGraph } from "./WorkspaceGraph.ts";

function pnpmFilters(
  projects: WorkspaceProject[]
): string {
  return projects
    .map((project) => `--filter=${project.manifest.name}`)
    .join(" ");
}

const { values } = parseArgs({
  options: {
    base: {
      type: "string"
    },
    "skip-e2e": {
      type: "string",
      multiple: true,
      default: []
    }
  }
});

const skipped = new Set(values["skip-e2e"]);
const changes = ChangeSet.since(values.base);
const selectors = changes?.selectors() ?? null;
const workspace = WorkspaceProject.all();
const projects = selectors === null ?
  workspace :
  WorkspaceProject.selected(selectors, ChangeSet.workspaceLocalPatterns);
const tested = new WorkspaceGraph(workspace).mostDependentFirst(projects);
const suites = projects
  .filter((project) => !skipped.has(project.manifest.name))
  .map((project) => E2ESuite.read(project))
  .filter((suite) => suite !== null);

console.log(`e2e=${JSON.stringify(suites)}`);
console.log(`test=${pnpmFilters(tested)}`);
console.log(`docs=${changes?.touchesDocs() ?? true}`);
