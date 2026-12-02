export interface AgentSetupLineOptions {
  /**
   * The command line that runs `jolly-golem` on the agent's machine.
   */
  launcher: string;
  /**
   * The studio the agent connects to.
   */
  studioUrl: string;
  token: string;
}

export function agentSetupLine(
  options: AgentSetupLineOptions
): string {
  return [
    "claude mcp add jollypixel",
    `--env JOLLY_GOLEM_TOKEN=${options.token}`,
    `-- ${options.launcher} mcp`,
    `--url ${options.studioUrl}`
  ].join(" ");
}

export function agentBridgeLine(
  options: AgentSetupLineOptions
): string {
  return [
    `${options.launcher} bridge`,
    `--url ${options.studioUrl}`,
    `--token ${options.token}`,
    "--agent claude"
  ].join(" ");
}
