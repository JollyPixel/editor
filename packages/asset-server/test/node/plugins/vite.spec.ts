// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";

// Import Third-party Dependencies
import { MemoryAssetSource } from "@jolly-pixel/asset-source";
import {
  ASSET_URL_PREFIX,
  CATALOG_URL_PATH
} from "@jolly-pixel/asset";
import {
  DEFAULT_WEBSOCKET_PATH,
  WEBSOCKET_PROTOCOL
} from "@jolly-pixel/network";
import { createServer } from "vite";

// Import Internal Dependencies
import {
  createAssetServerPlugin,
  type AssetLaunchRequest,
  type AssetServerPluginOptions
} from "#src/node/plugins/vite.ts";
import { LAUNCH_ELEMENT_ID } from "#src/launch.ts";

async function devServer(
  options: Partial<AssetServerPluginOptions> = {}
) {
  const source = new MemoryAssetSource();
  await source.write("maps/a.png", new Uint8Array([1]));
  const vite = await createServer({
    configFile: false,
    logLevel: "silent",
    appType: "custom",
    optimizeDeps: {
      noDiscovery: true
    },
    server: {
      host: "127.0.0.1",
      port: 0,
      watch: null
    },
    plugins: [
      createAssetServerPlugin({
        root: "unused",
        source,
        inMemory: true,
        ...options
      })
    ]
  });
  await vite.listen();
  const address = vite.httpServer?.address();
  assert.ok(address && typeof address === "object");
  const { port } = address;

  return {
    async status(path: string): Promise<number> {
      return (await fetch(`http://127.0.0.1:${port}${path}`)).status;
    },
    async negotiatedExtensions(): Promise<string> {
      const socket = new WebSocket(
        `ws://127.0.0.1:${port}${DEFAULT_WEBSOCKET_PATH}`,
        WEBSOCKET_PROTOCOL
      );
      await once(socket, "open");
      const { extensions } = socket;
      socket.close();

      return extensions;
    },
    async launched(url = "/"): Promise<string | undefined> {
      const page = await vite.transformIndexHtml("/", "<html><head></head></html>", url);
      const element = new RegExp(
        `<head>.*<script type="application/json" id="${LAUNCH_ELEMENT_ID}">(.*?)</script>.*</head>`,
        "s"
      );

      return element.exec(page)?.[1];
    },
    [Symbol.asyncDispose]: () => vite.close()
  };
}

describe("createAssetServerPlugin — launch", () => {
  test("injects the launch target of the requested page, if any", async() => {
    const requests: AssetLaunchRequest[] = [];
    await using server = await devServer({
      launch: (request) => {
        requests.push(request);

        return request.url.searchParams.get("open") ?? undefined;
      }
    });

    assert.strictEqual(await server.launched("/?open=map-1"), "{\"target\":\"map-1\"}");
    assert.strictEqual(await server.launched("/"), undefined);
    assert.strictEqual(requests[0].url.pathname, "/");
    assert.strictEqual(requests[0].catalog.size, 1);
  });

  test("escapes markup in the target", async() => {
    const target = "</script><script>";
    await using server = await devServer({ launch: () => target });

    const launched = await server.launched();

    assert.ok(launched);
    assert.doesNotMatch(launched, /</);
    assert.deepEqual(JSON.parse(launched), { target });
  });
});

describe("createAssetServerPlugin — server", () => {
  test("serves its HTTP routes by default, without compression or launch", async() => {
    await using server = await devServer();

    assert.strictEqual(await server.status(CATALOG_URL_PATH), 200);
    assert.strictEqual(await server.status(`${ASSET_URL_PREFIX}maps/a.png`), 200);
    assert.strictEqual(await server.negotiatedExtensions(), "");
    assert.strictEqual(await server.launched(), undefined);
  });

  test("serves neither HTTP route with http: false, and forwards compression", async() => {
    await using server = await devServer({ http: false, compression: true });

    assert.strictEqual(await server.status(CATALOG_URL_PATH), 404);
    assert.strictEqual(await server.status(`${ASSET_URL_PREFIX}maps/a.png`), 404);
    assert.match(await server.negotiatedExtensions(), /^permessage-deflate/);
  });

  test("closes its asset server once with the dev server", async(t) => {
    let closes = 0;
    const server = await devServer({
      onReady: (assetServer) => {
        const close = assetServer.close.bind(assetServer);
        t.mock.method(assetServer, "close", () => {
          closes++;

          return close();
        });
      }
    });
    assert.strictEqual(closes, 0);

    await server[Symbol.asyncDispose]();
    assert.strictEqual(closes, 1);
  });
});
