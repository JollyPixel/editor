// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { definePreferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { PREFERENCES_URL_PATH } from "#src/preferences/api.ts";
import { PreferenceScopes } from "#src/preferences/PreferenceScopes.ts";
import {
  assertFailure,
  sendJson
} from "../../helpers/requests.ts";
import { serveBackend } from "../../helpers/serverBackend.ts";

// CONSTANTS
const [kStudio, kOther, kGrid] = ["studio", "studio", "grid"].map((name, index) => definePreferences({
  name,
  label: "Appearance",
  fields: {
    animated: {
      type: "boolean",
      label: "Animated",
      default: index === 0
    }
  }
}));

describe("PreferenceScopes", () => {
  test("prunes stored scopes and fields the descriptors no longer declare", () => {
    const scopes = new PreferenceScopes({
      scopes: [kStudio],
      common: []
    }, []);

    const overrides = scopes.prune([
      ["studio", { animated: false, retired: true }],
      ["retired", { speed: 2 }]
    ]);

    assert.deepEqual(overrides, new Map([
      ["studio", { animated: false }]
    ]));
  });

  test("tells the scopes an editor reads, and refuses two descriptors of one scope", () => {
    const shell = {
      scopes: [],
      common: [kStudio]
    };
    const scopes = new PreferenceScopes(shell, [
      { name: "voxel-map", scopes: [kGrid], shared: [kStudio] }
    ]);

    assert.deepEqual([...scopes], [kStudio, kGrid]);
    assert.deepEqual(scopes.readBy("voxel-map"), new Set(["studio", "grid"]));
    assert.deepEqual(scopes.readBy("unknown"), new Set(["studio"]));
    assert.throws(
      () => new PreferenceScopes(shell, [
        { name: "voxel-map", scopes: [], shared: [kOther] }
      ]),
      /Two different "studio" preference scopes/
    );
  });
});

describe("preferences routes", () => {
  test("store the overrides of a declared scope for the signed-in account only", async() => {
    await using server = await serveBackend({
      preferences: {
        scopes: [kStudio],
        common: []
      }
    });
    const alice = await server.signedIn("Alice");
    const bob = await server.signedIn("Bob");
    const url = new URL(PREFERENCES_URL_PATH, server.url);
    const put = {
      method: "PUT"
    };

    const stored = await sendJson(alice, new URL("studio", url), { animated: false }, put);

    assert.deepEqual(await stored.json(), { overrides: { animated: false } });
    assert.deepEqual(await (await alice.fetch(url)).json(), {
      scopes: {
        studio: { animated: false }
      }
    });
    assert.deepEqual(await (await bob.fetch(url)).json(), { scopes: {} });
    for (const [scope, status, code] of [
      ["unknown", 404, "not-found"],
      ["studio", 400, "invalid-request"]
    ] as const) {
      await assertFailure(
        await sendJson(alice, new URL(scope, url), { animated: "slow" }, put),
        status,
        code
      );
    }
  });
});
