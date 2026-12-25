// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ANY_SHELL_ORIGIN,
  HostMessageLaunchSource,
  type HostMessageLaunchSourceOptions
} from "#src/launch/sources/HostMessageLaunchSource.ts";
import { ShellCatalog } from "#src/shell/catalog/ShellCatalog.ts";
import { EDITOR_WINDOW_NAME_PREFIX } from "#src/shell/windowName.ts";
import { captureLogs } from "../helpers/logs.ts";
import {
  SHELL_ORIGIN,
  fakeParent
} from "../helpers/shell.ts";
import { stubProperty } from "../helpers/stub.ts";

function framed(
  context: TestContext,
  options?: HostMessageLaunchSourceOptions
) {
  const parent = fakeParent();
  context.after(stubProperty(window, "parent", parent.port));

  return {
    ...parent,
    read: () => new HostMessageLaunchSource(options ?? { origins: [SHELL_ORIGIN] }).read(),
    launch: (fields: object = {}, overrides?: MessageEventInit) => parent.push({
      type: "jolly-launch",
      target: "from-host",
      ...fields
    }, overrides)
  };
}

function visibility(): string {
  return document.documentElement.style.visibility;
}

describe("HostMessageLaunchSource", () => {
  afterEach(() => document.body.replaceChildren());

  test("resolves nothing at once outside a frame", async() => {
    assert.equal(await new HostMessageLaunchSource({ timeout: 10_000 }).read(), undefined);
  });

  test("posts ready and takes the first valid launch of its parent, which its channel answers", async(t) => {
    const { read, launch, push, posted, origins } = framed(t);

    const pending = read();
    assert.deepEqual([posted, origins], [[{ type: "jolly-ready" }], [SHELL_ORIGIN]]);
    launch({ target: "ignored" }, { source: window });
    push({ type: "other", target: "ignored" });
    launch({ target: 1 });
    launch({ target: " " });
    launch();
    const { target, shell, tag } = await pending ?? {};

    assert.equal(target?.value, "from-host");
    assert.equal(tag, null);
    assert.deepEqual([shell?.origin, shell?.framed, shell?.identity], [SHELL_ORIGIN, true, null]);
    shell?.toggleConsole();
    assert.deepEqual(posted.at(-1), { type: "jolly-toggle-console" });
    assert.equal(origins.at(-1), SHELL_ORIGIN);
  });

  test("hands the launch tag and identity over", async(t) => {
    const { read, launch } = framed(t);

    const pending = read();
    launch({
      tag: "history/12",
      identity: { username: "alice", peerId: "peer-alice" }
    });
    const { tag, shell } = await pending ?? {};

    assert.equal(tag, "history/12");
    assert.equal(shell?.identity?.peerId, "peer-alice");
  });

  test("gives the shell channel the ports the launch carries", async(t) => {
    const { read, launch } = framed(t);
    const { port1: catalog, port2: console } = new MessageChannel();
    t.after(() => catalog.close());

    for (const ports of [{ catalog }, { catalog, console }, { console }, undefined]) {
      const pending = read();
      launch({ ports });
      const { shell } = await pending ?? {};

      assert.equal(shell?.catalog instanceof ShellCatalog, ports !== undefined && "catalog" in ports);
      assert.equal(shell?.console, ports !== undefined && "console" in ports ? console : null);
    }
  });

  test("hides the page until the launch shows it in the launch appearance", async(t) => {
    const { read, launch } = framed(t);
    const scope = document.createElement("jolly-scope");
    scope.setAttribute("theme", "dark");
    document.body.append(scope);

    const pending = read();
    assert.equal(visibility(), "hidden");
    launch({ appearance: { theme: "light", density: "compact" } });
    await pending;

    assert.equal(visibility(), "");
    assert.equal(scope.getAttribute("theme"), "light");
    assert.equal(scope.getAttribute("density"), "compact");
  });

  test("takes the launch of the window that opened the page as an editor window only", async(t) => {
    const opener = fakeParent();
    t.after(stubProperty(window, "opener", opener.port));

    for (const [name, target] of [
      [`${EDITOR_WINDOW_NAME_PREFIX}test`, "from-opener"],
      ["play", undefined]
    ]) {
      const restore = stubProperty(window, "name", name);
      const pending = new HostMessageLaunchSource({ origins: [SHELL_ORIGIN] }).read();
      opener.push({ type: "jolly-launch", target });
      const launch = await pending;
      restore();

      assert.equal(launch?.target.value, target);
      assert.equal(launch?.shell?.framed, target && false);
    }
    assert.deepEqual(opener.posted, [{ type: "jolly-ready" }]);
  });

  test("ignores a launch from an origin outside the allow-list", async(t) => {
    const { logger, lines } = captureLogs();
    const { read, launch } = framed(t, { origins: [SHELL_ORIGIN], logger });

    const pending = read();
    launch({ target: "hijacked" }, { origin: "http://evil.test" });
    launch();

    assert.equal((await pending)?.target.value, "from-host");
    assert.deepEqual(lines, [
      "[DEBUG] [root] ready posted",
      "[WARN] [root] launch rejected",
      "[DEBUG] [root] launch accepted"
    ]);
  });

  test("accepts any origin once ANY_SHELL_ORIGIN is allowed", async(t) => {
    const { read, launch, origins } = framed(t, { origins: [ANY_SHELL_ORIGIN] });

    const pending = read();
    launch({}, { origin: "http://anywhere.test" });

    assert.equal((await pending)?.shell?.origin, "http://anywhere.test");
    assert.deepEqual(origins, [ANY_SHELL_ORIGIN]);
  });

  test("posts ready once per allowed origin, then shows the page after the timeout", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });

    for (const [allowed, expected] of [
      [undefined, [location.origin]],
      [[SHELL_ORIGIN, "http://other.test", SHELL_ORIGIN], [SHELL_ORIGIN, "http://other.test"]]
    ]) {
      const { read, origins } = framed(t, { timeout: 50, origins: allowed });
      const pending = read();
      assert.equal(visibility(), "hidden");
      t.mock.timers.tick(50);

      assert.equal(await pending, undefined);
      assert.equal(visibility(), "");
      assert.deepEqual(origins, expected);
    }
  });
});
