// Import Node.js Dependencies
import path from "node:path";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  DEFAULT_HOST,
  DEFAULT_PORT,
  DEFAULT_PROJECT_DIR,
  ServerSettings,
  type ServerSettingsData
} from "#src/server/node/ServerSettings.ts";
import { S3ProjectStorage } from "#src/storage/node/S3ProjectStorage.ts";

// CONSTANTS
const kBase = path.resolve("/studio");
const kSecret = "s".repeat(32);

describe("ServerSettings", () => {
  test("defaults to a loopback server that trusts no proxy and compresses its sockets", () => {
    const settings = ServerSettings.parse({
      PORT: "",
      JOLLY_TRUST_PROXY: " "
    });

    assert.deepEqual({ ...settings }, {
      port: DEFAULT_PORT,
      host: DEFAULT_HOST,
      allowedHosts: [],
      trustProxy: false,
      compression: true,
      masterPassword: undefined,
      trustedSignInSecret: undefined,
      s3: undefined,
      log: {
        level: "info",
        transport: undefined
      }
    });
  });

  test("reads each variable, refusing the values it cannot use", () => {
    for (const [name, value, expected] of [
      ["PORT", "8080", { port: 8080 }],
      ["HOST", "0.0.0.0", { host: "0.0.0.0" }],
      ["JOLLY_ALLOWED_HOSTS", "a.example, ,b.example", { allowedHosts: ["a.example", "b.example"] }],
      ["JOLLY_SOCKET_COMPRESSION", "false", { compression: false }],
      ["JOLLY_TRUST_PROXY", "true", { trustProxy: true }],
      ["JOLLY_TRUST_PROXY", "false", { trustProxy: false }],
      ["JOLLY_TRUST_PROXY", "loopback", { trustProxy: ["loopback"] }],
      ["JOLLY_TRUST_PROXY", "127.0.0.1, 10.0.0.0/8", { trustProxy: ["127.0.0.1", "10.0.0.0/8"] }],
      ["JOLLY_MASTER_PASSWORD", "open sesame", { masterPassword: "open sesame" }],
      ["JOLLY_TRUSTED_SIGN_IN_SECRET", kSecret, { trustedSignInSecret: kSecret }],
      ["JOLLY_LOG_LEVEL", "debug", { log: { level: "debug", transport: undefined } }],
      ["JOLLY_LOG_TRANSPORT", "./forward.ts", {
        log: {
          level: "info",
          transport: {
            target: "./forward.ts",
            options: undefined
          }
        }
      }]
    ] satisfies [string, string, Partial<ServerSettingsData>][]) {
      assert.deepEqual({ ...ServerSettings.parse({ [name]: value }) }, {
        ...ServerSettings.parse({}),
        ...expected
      }, `${name}=${value}`);
    }

    for (const [env, message] of [
      [{ PORT: "70000" }, /PORT/],
      [{ JOLLY_TRUSTED_SIGN_IN_SECRET: kSecret.slice(1) }, /JOLLY_TRUSTED_SIGN_IN_SECRET/],
      [{ JOLLY_PROJECT: "castle", JOLLY_PROJECTS: "games" }, /not both/],
      [{ JOLLY_S3_PREFIX: "games" }, /need JOLLY_S3_BUCKET/],
      [{ JOLLY_S3_PATH_STYLE: "false" }, /need JOLLY_S3_BUCKET/],
      [{ JOLLY_S3_BUCKET: "assets", JOLLY_S3_ENDPOINT: "localhost:9000" }, /JOLLY_S3_ENDPOINT/],
      [{ JOLLY_LOG_LEVEL: "verbose" }, /JOLLY_LOG_LEVEL/],
      [{ JOLLY_LOG_TRANSPORT_OPTIONS: "{}" }, /needs JOLLY_LOG_TRANSPORT/],
      [{ JOLLY_LOG_TRANSPORT: "x", JOLLY_LOG_TRANSPORT_OPTIONS: "[]" }, /JOLLY_LOG_TRANSPORT_OPTIONS/]
    ] as const) {
      assert.throws(() => ServerSettings.parse(env), message);
    }
  });

  test("gives the log transport its JSON options, left out of the error when broken", () => {
    const env = { JOLLY_LOG_TRANSPORT: "pino-loki" };
    const options = {
      host: "http://localhost:3100",
      labels: { app: "studio" }
    };

    assert.deepEqual(ServerSettings.parse({
      ...env,
      JOLLY_LOG_TRANSPORT_OPTIONS: JSON.stringify(options)
    }).log.transport?.options, options);
    assert.throws(() => ServerSettings.parse({
      ...env,
      JOLLY_LOG_TRANSPORT_OPTIONS: "{\"password\": hunter2}"
    }), (error: Error) => /not valid JSON/.test(error.message) && !/hunter2/.test(error.message));
  });

  test("keeps the assets in a bucket only once one is named", async() => {
    assert.equal(await ServerSettings.parse({}).projectStorage(), undefined);

    const settings = ServerSettings.parse({
      JOLLY_S3_BUCKET: "assets",
      JOLLY_S3_PREFIX: "games",
      JOLLY_S3_ENDPOINT: "http://localhost:9000",
      JOLLY_S3_PATH_STYLE: "true"
    });
    await using storage = await settings.projectStorage();

    assert.ok(storage instanceof S3ProjectStorage);
    assert.deepEqual(settings.s3, {
      bucket: "assets",
      prefix: "games",
      endpoint: "http://localhost:9000",
      pathStyle: true
    });
  });

  test("mounts the single project of JOLLY_PROJECT, resolved against the base, at the root", () => {
    for (const [project, root] of [
      [undefined, path.join(kBase, DEFAULT_PROJECT_DIR)],
      ["  ", path.join(kBase, DEFAULT_PROJECT_DIR)],
      ["../game", path.resolve(kBase, "../game")],
      [path.resolve("/games/demo"), path.resolve("/games/demo")]
    ] as const) {
      const settings = ServerSettings.parse({ JOLLY_PROJECT: project });
      const { mount, state } = settings.hosting(kBase);

      assert.equal(settings.hostsFolder, false);
      assert.equal(settings.projectRoot(kBase), root);
      assert.equal(state, path.join(root, ".jollypixel"));
      assert.deepEqual(mount.locate("/api/"), {
        slug: path.basename(root),
        pathname: "/api/"
      });
    }
  });

  test("hosts the projects of JOLLY_PROJECTS under their slugs, its state beside them", () => {
    const settings = ServerSettings.parse({ JOLLY_PROJECTS: "games" });
    const { mount, state } = settings.hosting(kBase);

    assert.equal(settings.hostsFolder, true);
    assert.equal(state, path.join(kBase, "games", ".jollypixel"));
    assert.deepEqual(mount.locate("/p/castle/api/"), {
      slug: "castle",
      pathname: "/api/"
    });
    assert.equal(mount.locate("/api/projects"), null);
  });
});
