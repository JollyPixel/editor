// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  agentBridgeLine,
  agentSetupLine
} from "../../src/golem/AgentSetupLine.ts";

describe("AgentSetupLine", () => {
  test("registers or bridges the launcher with the token and the studio URL", () => {
    const options = {
      launcher: "cmd /c \"C:\\golem\\jolly-golem.cmd\"",
      studioUrl: "http://localhost:5173/",
      token: "secret"
    };

    assert.equal(
      agentSetupLine(options),
      "claude mcp add jollypixel --env JOLLY_GOLEM_TOKEN=secret -- " +
      `${options.launcher} mcp --url http://localhost:5173/`
    );
    assert.equal(
      agentBridgeLine(options),
      `${options.launcher} bridge --url http://localhost:5173/ --token secret --agent claude`
    );
  });
});
