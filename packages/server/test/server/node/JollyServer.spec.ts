// Import Node.js Dependencies
import { once } from "node:events";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { LAUNCH_ELEMENT_ID } from "@jolly-pixel/asset-server";
import { DEFAULT_WEBSOCKET_PATH } from "@jolly-pixel/network";

// Import Internal Dependencies
import { NO_SHELL_PREFERENCES } from "#src/preferences/PreferenceScopes.ts";
import {
  PROJECT_MANIFEST_FILE,
  ProjectManifest
} from "#src/project/ProjectManifest.ts";
import { PROJECT_URL_PATH } from "#src/project/api.ts";
import { ProjectHosting } from "#src/projects/node/ProjectHosting.ts";
import { JollyServer } from "#src/server/node/JollyServer.ts";
import {
  SHARES_URL_PATH,
  VIEW_PAGES_PREFIX,
  createdShareReplySchema
} from "#src/shares/api.ts";
import {
  EDITOR_HTML,
  HostedServer,
  MAP_EDITOR,
  SHELL_HTML
} from "../../helpers/HostedServer.ts";
import { recordingLogger } from "../../helpers/recordingLogger.ts";
import {
  assertFailure,
  requestStatus,
  requestUpgrade,
  sendJson
} from "../../helpers/requests.ts";
import { TempFolder } from "../../helpers/tempFolder.ts";

// CONSTANTS
const kPublicHost = "studio.example.com";

describe("JollyServer", () => {
  test("serves the shell, its editor pages, the manifest and the API on one port", async() => {
    await using server = await HostedServer.open({ hosting: "single" });

    const manifest = await fetch(new URL(PROJECT_MANIFEST_FILE, server.url));

    assert.equal(await (await fetch(server.url)).text(), SHELL_HTML);
    assert.equal(
      await (await fetch(new URL("editors/voxel-map/", server.url))).text(),
      EDITOR_HTML
    );
    assert.equal((await fetch(new URL("editors/unknown/", server.url))).status, 404);
    assert.deepEqual(
      ProjectManifest.parse(await manifest.json()).editors
        .map((editor) => [editor.name, editor.package, editor.kinds]),
      [["voxel-map", MAP_EDITOR, ["voxelmap"]]]
    );
    await assertFailure(await fetch(new URL("api/unknown", server.url)), 404, "not-found");
  });

  test("answers a share link with the editor page, its base and launch first, else 404", async() => {
    await using server = await HostedServer.open({ hosting: "single" });
    const alice = await server.signedIn();
    const sharesUrl = new URL(SHARES_URL_PATH, server.url);
    const created = await sendJson(alice, sharesUrl, {
      assetId: "map-overworld",
      lifetime: "1d"
    });
    const { link } = createdShareReplySchema.parse(await created.json());
    const pageUrl = new URL(VIEW_PAGES_PREFIX + link.token, server.url);

    const page = await fetch(pageUrl);

    assert.equal(page.status, 200);
    assert.equal(page.headers.get("cache-control"), "no-store");
    assert.equal(page.headers.get("referrer-policy"), "no-referrer");
    const [, launch, rest] = (await page.text()).match(new RegExp(
      "<head><base href=\"../editors/voxel-map/\">" +
      `<script type="application/json" id="${LAUNCH_ELEMENT_ID}">(.*?)</script>(.*)$`
    )) ?? assert.fail("the base and the launch come first");
    assert.deepEqual(JSON.parse(launch), {
      target: "map-overworld",
      credential: link.token,
      socket: `..${DEFAULT_WEBSOCKET_PATH}`
    });
    assert.ok(rest.includes("./assets/index.js"));

    const blockset = createdShareReplySchema.parse(await (await sendJson(alice, sharesUrl, {
      assetId: "blockset-overworld",
      lifetime: "1d"
    })).json());
    await alice.fetch(new URL(link.id, sharesUrl), { method: "DELETE" });
    for (const url of [pageUrl, new URL("unknown", pageUrl), new URL(blockset.link.token, pageUrl)]) {
      const refused = await fetch(url);

      assert.equal(refused.status, 404);
      assert.equal(refused.headers.get("cache-control"), "no-store");
    }
  });

  test("answers HTTP and WebSocket upgrades only for an allowed host, on the socket path", async() => {
    await using server = await HostedServer.open({
      hosting: "single",
      allowedHosts: [kPublicHost]
    });

    for (const [host, path, status, upgradeStatus] of [
      [kPublicHost, DEFAULT_WEBSOCKET_PATH, 200, 101],
      ["elsewhere.example.com", DEFAULT_WEBSOCKET_PATH, 403, 403],
      [kPublicHost, "/elsewhere", 200, 404]
    ] as const) {
      const response = await requestUpgrade(new URL(path, server.url), { host });
      response.socket.destroy();

      assert.equal(response.statusCode, upgradeStatus, `${host}${path}`);
      assert.equal(
        await requestStatus(server.url, { method: "GET", headers: { host }, body: "" }),
        status,
        host
      );
    }
  });

  test("closes while a WebSocket is still open", { timeout: 10_000 }, async() => {
    await using server = await HostedServer.open({ hosting: "single" });
    const { socket } = await requestUpgrade(new URL(DEFAULT_WEBSOCKET_PATH, server.url));
    const closed = once(socket, "close");

    await server.close();
    await closed;
  });

  test("refuses to open without a built shell or its manifest", async() => {
    await using folder = await TempFolder.create();
    await folder.write("unbuilt/index.html", SHELL_HTML);

    for (const shell of ["missing", "unbuilt"]) {
      await assert.rejects(JollyServer.open({
        hosting: ProjectHosting.single(folder.path),
        openProject: () => Promise.reject(new Error("no project opens")),
        shell: folder.join(shell),
        backend: {
          preferences: NO_SHELL_PREFERENCES
        }
      }), /build the studio before serving it/, shell);
    }
  });

  test("answers 503 to a project that cannot open, and logs why", async() => {
    const log = recordingLogger();
    await using server = await HostedServer.open({
      hosting: "single",
      logger: log.logger,
      files: {
        [`shell/${PROJECT_MANIFEST_FILE}`]: {
          editors: [],
          kinds: [],
          kindPackages: [],
          maxContentBytes: 1
        }
      }
    });

    const page = await fetch(server.url);
    const api = await fetch(new URL(PROJECT_URL_PATH, server.url));
    const notice = "the project \"castle\" cannot open: the server log says why";

    assert.equal(page.status, 503);
    assert.equal(await page.text(), notice);
    assert.equal(api.status, 503);
    assert.deepEqual(await api.json(), {
      code: "project-unavailable",
      message: notice
    });
    assert.equal(log.logs.length, 2);
    for (const { message, fields } of log.logs) {
      assert.equal(message, "project not opened");
      assert.equal(fields.project, "castle");
      assert.match(
        String(fields.err),
        /lacks the editors voxel-map and the kinds @jolly-pixel\/asset\.voxel-map$/
      );
    }
  });
});
