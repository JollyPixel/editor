// Import Node.js Dependencies
import { spawnSync } from "node:child_process";

// Import Internal Dependencies
import { TSRS_PATH } from "../workspace/tsrs.ts";
import { WorkspaceProject } from "../workspace/WorkspaceProject.ts";
import { planLibraryBuild } from "./planLibraryBuild.ts";

function run(
  command: string,
  args: readonly string[],
  directory?: string
): void {
  const { status } = spawnSync(command, args, {
    cwd: directory,
    shell: directory !== undefined,
    stdio: "inherit"
  });
  if (status !== 0) {
    process.exit(status ?? 1);
  }
}

for (const { directories, postBuilds } of planLibraryBuild(WorkspaceProject.all())) {
  run(process.execPath, [TSRS_PATH, "-b", ...directories]);
  for (const { command, directory } of postBuilds) {
    run(command, [], directory);
  }
}
