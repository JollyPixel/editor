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

// CONSTANTS
const kLauncher = "cmd /c \"C:\\Users\\me\\AppData\\Roaming\\JollyPixel\\golem\\jolly-golem.cmd\"";

describe("agentSetupLine", () => {
  test("registers the launcher with the token and the studio URL", () => {
    assert.equal(
      agentSetupLine({
        launcher: kLauncher,
        studioUrl: "http://localhost:5173/",
        token: "secret"
      }),
      "claude mcp add jollypixel --env JOLLY_GOLEM_TOKEN=secret -- " +
      `${kLauncher} mcp --url http://localhost:5173/`
    );
  });
});

describe("agentBridgeLine", () => {
  test("runs the launcher's bridge with the studio URL and the token", () => {
    assert.equal(
      agentBridgeLine({
        launcher: kLauncher,
        studioUrl: "http://localhost:5173/",
        token: "secret"
      }),
      `${kLauncher} bridge --url http://localhost:5173/ --token secret --agent claude`
    );
  });
});
