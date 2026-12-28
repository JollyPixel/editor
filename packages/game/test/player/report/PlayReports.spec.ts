// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import {
  AssetCatalog,
  AssetRecord
} from "@jolly-pixel/asset";

// Import Internal Dependencies
import { PlayReports } from "#src/player/report/PlayReports.ts";
import { PlayLaunch } from "#src/window/PlayLaunch.ts";
import {
  parsePlayMessage,
  type PlayLogEntry
} from "#src/window/protocol.ts";

// CONSTANTS
const kGame = new URL("http://localhost/api/game/");
const kScriptUrl = `${kGame}modules/Player.ts.js`;

function scriptError(): Error {
  const error = new Error("boom");
  error.stack = `Error: boom\n    at update (${kScriptUrl}:4:2)`;

  return error;
}

function playReports(
  context: TestContext,
  opened = true
) {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const written: unknown[][] = [];
  function write(
    ...values: unknown[]
  ): void {
    written.push(values);
  }
  const target = {
    debug: write,
    log: write,
    info: write,
    warn: write,
    error: write
  };
  const started: string[] = [];
  const entries: PlayLogEntry[] = [];
  const fetched: string[] = [];
  const reports = new PlayReports({
    launch: new PlayLaunch({ start: "arena" }),
    studio: opened ?
      {
        postMessage(data, targetOrigin) {
          const message = parsePlayMessage(data);
          assert.equal(targetOrigin, location.origin);
          if (message?.type === "jolly-play-start") {
            started.push(message.scene);
          }
          else if (message?.type === "jolly-play-logs") {
            entries.push(...message.entries);
          }
        }
      } :
      null,
    console: target,
    game: kGame,
    fetch: async(url) => {
      fetched.push(url);

      return new Response("", { status: 404 });
    }
  });

  return {
    reports,
    target,
    write,
    written,
    started,
    fetched,
    async posted(): Promise<PlayLogEntry[]> {
      context.mock.timers.tick(100);
      await setImmediate();

      return entries;
    }
  };
}

describe("PlayReports", () => {
  test("announces the scene, then posts console calls, logs and failures once each", async(t) => {
    const { reports, target, written, started, posted } = playReports(t);

    target.log("hp", 3);
    reports.logger.child({ namespace: "ecs" }).warn("Low memory");
    reports.failed("no scene");
    const entries = await posted();

    assert.deepEqual(started, ["arena"]);
    assert.deepEqual(
      entries.map(({ level, source, namespace, message }) => [level, source, namespace, message]),
      [
        ["log", "console", "", "hp 3"],
        ["warn", "logger", "ecs", "Low memory"],
        ["error", "uncaught", "", "no scene"]
      ]
    );
    assert.equal(written.length, 3);
  });

  test("reports an error the logger already wrote only once", async(t) => {
    const { reports, posted } = playReports(t);
    const error = scriptError();

    await assert.rejects(reports.logger.step("scene", () => Promise.reject(error)), error);
    reports.failed(error);

    assert.deepEqual((await posted()).map(({ source }) => source), ["logger"]);
  });

  test("names the project script of a frame once the catalog is known", async(t) => {
    const { reports, posted } = playReports(t);

    reports.failed(scriptError());
    reports.loaded(new AssetCatalog([
      new AssetRecord({
        id: "player-1",
        kind: "script",
        path: "Player.ts"
      })
    ]));
    const [entry] = await posted();

    assert.deepEqual(entry.frames, [
      {
        call: "update",
        file: "Player.ts",
        line: 4,
        column: 2,
        script: "player-1"
      }
    ]);
  });

  test("leaves the console alone and fetches nothing when no studio opened the game", async(t) => {
    const { reports, target, write, written, fetched, posted } = playReports(t, false);
    const error = scriptError();
    reports.loaded(new AssetCatalog([
      new AssetRecord({
        id: "player-1",
        kind: "script",
        path: "Player.ts"
      })
    ]));

    assert.equal(target.log, write);
    reports.failed(error);
    await posted();

    assert.deepEqual(written, [["[play]", error]]);
    assert.deepEqual(fetched, []);
  });
});
