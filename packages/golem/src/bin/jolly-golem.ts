// Import Node.js Dependencies
import { once } from "node:events";
import path from "node:path";
import { parseArgs } from "node:util";

// Import Internal Dependencies
import { GOLEM_CHAT_MODES } from "../mcp/chatModes.ts";
import { golemLauncher } from "./golemLauncher.ts";

// CONSTANTS
const kUsage = [
  "Usage: jolly-golem <command> [--url <studio url>] [--token <agent token>]",
  "                   [--project <folder>] [--scripts <folder>]",
  "",
  "Commands:",
  "  mcp [--chat <mode>]             run the MCP server on stdio",
  "  bridge [--agent <agent>] [--cwd <folder>]",
  "                                  run an ACP agent for the token's owner",
  "  status                          connect once and print the studio status",
  "",
  "--url defaults to JOLLY_STUDIO_URL, --token to JOLLY_GOLEM_TOKEN.",
  "--project, where the project's kind packages resolve from, defaults to",
  "JOLLY_PROJECT, then the current folder.",
  "--scripts, the folder script_run runs scripts from, defaults to the",
  "package's local/ folder.",
  "--agent is claude (default), codex, or a command that speaks ACP on stdio.",
  "--chat is standalone (default), channel, which also pushes the owner's",
  "chat messages to Claude Code as channel events, or bridged, for the bridge."
].join("\n");
const kCommands = new Set(["mcp", "bridge", "status"]);

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    url: {
      type: "string"
    },
    token: {
      type: "string"
    },
    project: {
      type: "string"
    },
    scripts: {
      type: "string"
    },
    chat: {
      type: "string",
      default: "standalone"
    },
    agent: {
      type: "string"
    },
    cwd: {
      type: "string"
    },
    help: {
      type: "boolean",
      short: "h"
    }
  }
});
const [command] = positionals;
const folders = {
  projectRoot: resolved(values.project),
  scriptsDir: resolved(values.scripts)
};
const options = {
  url: values.url,
  token: values.token,
  projectRoot: folders.projectRoot
};

if (values.help || !kCommands.has(command)) {
  console.error(kUsage);
  process.exitCode = values.help ? 0 : 1;
}
else {
  try {
    if (command === "mcp") {
      const chat = GOLEM_CHAT_MODES.find((mode) => mode === values.chat);
      if (chat === undefined) {
        throw new TypeError(`Unknown chat mode: ${values.chat}`);
      }
      const [{ StdioServerTransport }, { GolemMcpServer }] = await Promise.all([
        import("@modelcontextprotocol/server/stdio"),
        import("../mcp/GolemMcpServer.ts")
      ]);
      const server = new GolemMcpServer({
        ...options,
        chat,
        scriptsDir: folders.scriptsDir
      });
      await server.connect(new StdioServerTransport());
    }
    else if (command === "bridge") {
      const [{ AgentProcess }, { GolemBridge }] = await Promise.all([
        import("../bridge/AgentProcess.ts"),
        import("../bridge/GolemBridge.ts")
      ]);
      const agentName = values.agent ?? "claude";
      const cwd = values.cwd ?? process.cwd();
      const launcher = golemLauncher(import.meta.filename, folders, process.env);
      await using agent = AgentProcess.spawn(agentName, cwd);
      await using bridge = await GolemBridge.open({
        url: options.url,
        token: options.token,
        agent: agent.stream,
        cwd,
        mcp: {
          ...launcher,
          args: [...launcher.args, "mcp", "--chat", "bridged"]
        }
      });
      console.error(
        `The bridge runs ${agentName} for its owner: ` +
        "write in the studio's golem chat. Ctrl+C stops it."
      );

      const interrupted = new AbortController();
      await Promise.race([
        bridge.closed,
        agent.exited,
        once(process, "SIGINT", { signal: interrupted.signal })
      ]).finally(() => interrupted.abort());
    }
    else {
      const { Golem } = await import("../peer/Golem.ts");
      using golem = await Golem.connect(options);
      console.log(JSON.stringify(golem.status(), null, 2));
    }
  }
  catch (error) {
    console.error(String(error));
    process.exitCode = 1;
  }
}

function resolved(
  folder: string | undefined
): string | undefined {
  return folder === undefined ? undefined : path.resolve(folder);
}
