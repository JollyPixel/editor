// Import Node.js Dependencies
import process from "node:process";

// Import Third-party Dependencies
import { errorMessage } from "@jolly-pixel/utils";

// Import Internal Dependencies
import { openStudioServer } from "./openStudioServer.ts";
import type {
  CallCommand,
  ServerCall,
  ServerCallResult,
  ServerCommand,
  ServerOptions,
  ServerReport
} from "./protocol.ts";

const options: ServerOptions = JSON.parse(process.argv[2]);
const opened = openStudioServer(
  options,
  () => report({
    type: "projects-changed"
  })
);

opened.then(
  ({ url, owner }) => report({
    type: "ready",
    url: url.href,
    sessionCookie: owner.sessionCookie()
  }),
  (error: unknown) => {
    console.error(error);
    report({
      type: "failed",
      message: errorMessage(error)
    });
  }
);

process.parentPort.on("message", (event) => {
  const command: ServerCommand = event.data;
  switch (command.type) {
    case "stop":
      void stop();
      break;
    case "call":
      void answer(command);
      break;
    default:
      command satisfies never;
  }
});

async function answer(
  command: CallCommand
): Promise<void> {
  try {
    report({
      type: "reply",
      id: command.id,
      ok: true,
      value: await respond(command.call)
    });
  }
  catch (error) {
    report({
      type: "reply",
      id: command.id,
      ok: false,
      message: errorMessage(error)
    });
  }
}

async function respond(
  call: ServerCall
): Promise<ServerCallResult<ServerCall>> {
  const { projects, owner } = await opened;

  return call.name === "create-owner" ?
    owner.create(call.username, call.password) :
    projects.answer(call);
}

async function stop(): Promise<void> {
  try {
    const { server } = await opened;
    await server[Symbol.asyncDispose]();
  }
  finally {
    process.exit(0);
  }
}

function report(
  message: ServerReport
): void {
  process.parentPort.postMessage(message);
}
