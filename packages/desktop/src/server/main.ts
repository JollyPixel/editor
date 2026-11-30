// Import Node.js Dependencies
import process from "node:process";

// Import Third-party Dependencies
import { errorMessage } from "@jolly-pixel/utils";

// Import Internal Dependencies
import type {
  CallCommand,
  ServerCommand,
  ServerOptions,
  ServerReport
} from "../ipc/server.ts";
import { openStudioServer } from "./LocalStudio.ts";

process.env.ELECTRON_RUN_AS_NODE = "1";

const options: ServerOptions = JSON.parse(process.argv[2]);
const opened = openStudioServer(
  options,
  () => report({
    type: "projects-changed"
  })
);

opened.then(
  ({ url, studio }) => report({
    type: "ready",
    url: url.href,
    sessionCookie: studio.sessionCookie()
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
    const { studio } = await opened;
    report({
      type: "reply",
      id: command.id,
      ok: true,
      value: await studio.answer(command.call)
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
