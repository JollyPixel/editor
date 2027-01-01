// Import Node.js Dependencies
import { once } from "node:events";

// Import Third-party Dependencies
import {
  JollyServer,
  ServerSettings
} from "@jolly-pixel/server/node";

// Import Internal Dependencies
import { WORKSPACE_STUDIO } from "./workspace.ts";

// CONSTANTS
const kShutdownSignals = ["SIGINT", "SIGTERM"] as const;

const settings = ServerSettings.parse(process.env);
await using log = settings.openLog(WORKSPACE_STUDIO.root);
const { logger } = log;

try {
  const hosting = settings.hosting(WORKSPACE_STUDIO.root);
  await using projectStorage = await settings.projectStorage();
  await using server = await JollyServer.open({
    hosting,
    openProject: (root) => WORKSPACE_STUDIO.openProject(root),
    shell: WORKSPACE_STUDIO.shell,
    allowedHosts: settings.allowedHosts,
    compression: settings.compression,
    backend: {
      ...await WORKSPACE_STUDIO.backendFiles(),
      projectStorage,
      trustProxy: settings.trustProxy,
      trustedSignInSecret: settings.trustedSignInSecret,
      accounts: {
        masterPassword: settings.masterPassword
      },
      logger
    }
  });
  const url = await server.listen(settings.port, settings.host);
  logger
    .withMetadata({
      state: hosting.state,
      bucket: settings.s3?.bucket
    })
    .info(`Studio listening on ${url}`);

  const [signal] = await Promise.race(
    kShutdownSignals.map((name) => once(process, name))
  );
  logger.info(`${signal} received, closing the studio`);
}
catch (error) {
  logger.withError(error).fatal("the studio failed");
  process.exitCode = 1;
}
