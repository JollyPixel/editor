// Import Internal Dependencies
import type { BridgedMcpCommand } from "../bridge/GolemBridge.ts";

// CONSTANTS
const kRunAsNode = "ELECTRON_RUN_AS_NODE";

export interface GolemLauncherFolders {
  projectRoot?: string;
  scriptsDir?: string;
}

export function golemLauncher(
  entry: string,
  folders: GolemLauncherFolders,
  env: NodeJS.ProcessEnv
): BridgedMcpCommand {
  const args = [entry];
  if (folders.projectRoot !== undefined) {
    args.push("--project", folders.projectRoot);
  }
  if (folders.scriptsDir !== undefined) {
    args.push("--scripts", folders.scriptsDir);
  }
  const runAsNode = env[kRunAsNode];

  return {
    command: process.execPath,
    args,
    env: runAsNode === undefined ? {} : { [kRunAsNode]: runAsNode }
  };
}
