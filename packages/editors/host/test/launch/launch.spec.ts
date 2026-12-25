// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { AssetId } from "@jolly-pixel/asset";
import { launchElement } from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import { EditorLaunch } from "#src/launch/EditorLaunch.ts";
import { PageHistory } from "#src/launch/LaunchHistory.ts";
import type { LaunchSource } from "#src/launch/sources/LaunchSource.ts";
import { InjectedLaunchSource } from "#src/launch/sources/InjectedLaunchSource.ts";
import { LastOpenedLaunchSource } from "#src/launch/sources/LastOpenedLaunchSource.ts";
import { QueryLaunchSource } from "#src/launch/sources/QueryLaunchSource.ts";
import { LaunchNotFoundError } from "#src/launch/errors/LaunchNotFoundError.ts";
import { captureLogs } from "../helpers/logs.ts";
import { stubProperty } from "../helpers/stub.ts";

function sourceNaming(
  target: string | null
): LaunchSource {
  return {
    read: () => Promise.resolve(EditorLaunch.fromTarget(target))
  };
}

describe("EditorLaunch", () => {
  afterEach(() => {
    document.head.replaceChildren();
    window.history.replaceState(null, "", "/");
  });

  test("reads the first source that names a target, logging each one read", async() => {
    const { logger, metas } = captureLogs();

    const launch = await EditorLaunch.read(
      [sourceNaming(null), sourceNaming("a"), sourceNaming("b")],
      logger
    );

    assert.equal(launch.target.value, "a");
    assert.deepEqual(
      metas.map((meta) => [meta?.index, meta?.target]),
      [[0, null], [1, "a"]]
    );
    await assert.rejects(EditorLaunch.read([sourceNaming(null)]), LaunchNotFoundError);
  });

  test("parses a non-empty string target only", () => {
    for (const [value, target] of [
      [{ target: "x" }, "x"],
      [{ target: " x " }, " x "],
      [{ target: "x", extra: true }, "x"],
      [{ target: " " }, undefined],
      [{ target: 1 }, undefined],
      [{ target: "x", credential: "" }, undefined],
      [null, undefined]
    ]) {
      assert.equal(EditorLaunch.parse(value)?.target.value, target, JSON.stringify(value));
    }
    assert.equal(EditorLaunch.fromTarget(" "), undefined);
  });

  test("its URL keeps the other page parameters, such as offline", () => {
    const href = "http://editor.test/map/?offline&target=old&tag=v1";
    const launch = new EditorLaunch(new AssetId("new"));

    assert.deepEqual([launch, launch.viewing("v2")].map((view) => String(view.toUrl(href))), [
      "http://editor.test/map/?offline=&target=new",
      "http://editor.test/map/?offline=&target=new&tag=v2"
    ]);
  });

  test("a page history adds or replaces an entry, or loads the launch", (t) => {
    const launch = new EditorLaunch(new AssetId("map"));
    const assign = t.mock.method(location, "assign", () => undefined);
    const writes = (["pushState", "replaceState"] as const)
      .map((name) => t.mock.method(window.history, name));

    for (const [write, calls] of [["replace", [0, 1]], ["push", [1, 1]]] as const) {
      new PageHistory(write).record(launch);
      assert.deepEqual(writes.map(({ mock }) => mock.callCount()), calls);
      assert.equal(location.search, "?target=map");
    }
    new PageHistory("push").reload(launch.viewing("v1"));

    assert.match(String(assign.mock.calls[0].arguments[0]), /\?target=map&tag=v1$/);
  });
});

describe("launch sources", () => {
  afterEach(() => {
    document.head.replaceChildren();
    window.history.replaceState(null, "", "/");
  });

  test("InjectedLaunchSource reads the target and credential of its launch element", async() => {
    assert.equal(await new InjectedLaunchSource().read(), undefined);
    document.head.innerHTML = launchElement({
      target: "map-1",
      credential: "</script>token",
      socket: "../../ws-sync"
    });
    for (const [id, text] of [["bare", "{\"target\":\"map-2\"}"], ["broken", "{not json"]]) {
      const element = document.createElement("script");
      element.type = "application/json";
      element.id = id;
      element.textContent = text;
      document.head.append(element);
    }

    const shared = await new InjectedLaunchSource().read();
    const bare = await new InjectedLaunchSource("bare").read();

    assert.equal(shared?.target.value, "map-1");
    assert.deepEqual(shared?.credential, {
      token: "</script>token",
      socket: "../../ws-sync"
    });
    assert.deepEqual([bare?.target.value, bare?.credential], ["map-2", null]);
    assert.equal(await new InjectedLaunchSource("broken").read(), undefined);
  });

  test("QueryLaunchSource reads ?target= or a custom parameter with the viewed tag", async() => {
    for (const [search, param, target, tag] of [
      ["?target=abc&world=def", undefined, "abc", null],
      ["?target=abc&world=def", "world", "def", null],
      ["?target=abc", "asset", undefined, undefined],
      ["?target=abc&tag=v1", undefined, "abc", "v1"],
      ["?target=abc&tag=", undefined, "abc", null]
    ]) {
      window.history.replaceState(null, "", `/${search}`);
      const launch = await new QueryLaunchSource(param ?? undefined).read();

      assert.equal(launch?.target.value, target, `${search} ${param}`);
      assert.equal(launch?.tag, tag, `${search} ${param}`);
    }
  });

  test("LastOpenedLaunchSource reads a remembered target while known, even if storage fails", async(t) => {
    t.after(() => localStorage.clear());
    const known = new Set(["map"]);
    const source = new LastOpenedLaunchSource({
      accepts: "voxelmap",
      isKnown: (assetId) => known.has(assetId)
    });
    assert.equal(await source.read(), undefined);

    assert.equal(LastOpenedLaunchSource.remember("pixelart", "other"), true);
    assert.equal(LastOpenedLaunchSource.remember("voxelmap", "map"), true);
    assert.equal((await source.read())?.target.value, "map");
    known.clear();
    assert.equal(await source.read(), undefined);

    known.add("map");
    function deny(): never {
      throw new Error("denied");
    }
    const restore = stubProperty(globalThis, "localStorage", { getItem: deny, setItem: deny });
    const denied = [LastOpenedLaunchSource.remember("voxelmap", "map"), await source.read()];
    restore();

    assert.deepEqual(denied, [false, undefined]);
  });
});
