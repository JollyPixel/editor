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
const hosting = settings.hosting(WORKSPACE_STUDIO.root);
const projectStorage = await settings.projectStorage();
const server = await JollyServer.open({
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
      masterPassword: settings.masterPassword,
      logger: console
    }
  }
});
const url = await server.listen(settings.port, settings.host);
console.info(`Studio listening on ${url}, its state in "${hosting.state}"`);
if (settings.s3 !== undefined) {
  console.info(`Projects are kept in the bucket "${settings.s3.bucket}"`);
}

for (const signal of kShutdownSignals) {
  process.once(signal, () => {
    console.info(`${signal} received, closing the studio.`);
    server[Symbol.asyncDispose]()
      .finally(() => projectStorage?.[Symbol.asyncDispose]())
      .catch((error: unknown) => {
        console.error(error);
        process.exitCode = 1;
      });
  });
}
