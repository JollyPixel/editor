// Import Node.js Dependencies
import {
  Readable,
  Writable
} from "node:stream";

// Import Third-party Dependencies
import * as acp from "@agentclientprotocol/sdk";

// Import Internal Dependencies
import { FakeAgent } from "../helpers/FakeAgent.ts";

const agent = new FakeAgent(
  (turn) => turn.say(`Echo: ${turn.text} ${JSON.stringify(agent.mcpServers)}`)
);
agent.app.connect(acp.ndJsonStream(
  Writable.toWeb(process.stdout),
  Readable.toWeb(process.stdin) as ReadableStream<Uint8Array>
));
