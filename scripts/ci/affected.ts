// Import Node.js Dependencies
import { parseArgs } from "node:util";

// Import Internal Dependencies
import { WorkspaceProject } from "../workspace/WorkspaceProject.ts";
import { AffectedWorkspaces } from "./AffectedWorkspaces.ts";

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

const affected = AffectedWorkspaces.since(values.base, WorkspaceProject.all());
const testFilters = affected.projects.map((project) => `--filter=${project.manifest.name}`);

console.log(`e2e=${JSON.stringify(affected.e2eSuites(values["skip-e2e"]))}`);
console.log(`test=${testFilters.join(" ")}`);
console.log(`docs=${affected.docs}`);
