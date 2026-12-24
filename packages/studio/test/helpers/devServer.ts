// Import Third-party Dependencies
import { listen } from "@jolly-pixel/server/testing";
import {
  createServer,
  type Plugin
} from "vite";

export async function devServer(
  root: string,
  plugins: Plugin[] = []
) {
  const vite = await createServer({
    root,
    configFile: false,
    logLevel: "silent",
    appType: "custom",
    server: {
      middlewareMode: true
    },
    plugins
  });
  const server = await listen(vite.middlewares);

  return {
    vite,
    fetch: server.fetch,
    async [Symbol.asyncDispose]() {
      await server[Symbol.asyncDispose]();
      await vite.close();
    }
  };
}
