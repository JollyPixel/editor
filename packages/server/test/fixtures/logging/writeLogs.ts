// Import Internal Dependencies
import {
  ServerLog,
  type ServerLogOptions
} from "#src/logging/node/ServerLog.ts";

const options: ServerLogOptions = JSON.parse(process.argv[2]);
const log = new ServerLog(options);
const project = log.logger.child().withContext({ project: "castle" });

project.debug("detail");
project
  .withMetadata({
    token: "hunter2",
    headers: {
      cookie: "hunter2"
    }
  })
  .withError(new Error("outage"))
  .error("first");
await log[Symbol.asyncDispose]();
project.info("last");
