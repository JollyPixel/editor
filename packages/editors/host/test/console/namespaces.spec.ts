// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { CommandConsole } from "@jolly-pixel/console";
import type { Tour } from "@jolly-pixel/lantern";

// Import Internal Dependencies
import { PeerInvite } from "#src/connection/PeerInvite.ts";
import { archiveConsole } from "#src/console/namespaces/archive.ts";
import { peerConsole } from "#src/console/namespaces/peer.ts";
import { runtimeConsole } from "#src/console/namespaces/runtime.ts";
import { tourConsole } from "#src/console/namespaces/tour.ts";
import { RuntimeWidgets } from "#src/runtime/RuntimeWidgets.ts";
import { submit } from "../helpers/console/submit.ts";
import { createWidgetHost } from "../helpers/runtime/widgetHost.ts";
import {
  createLantern,
  tour,
  welcome
} from "../helpers/ui/lantern.ts";

function registerTours(
  ...tours: Tour[]
) {
  const commands = new CommandConsole();
  const created = createLantern(...tours);
  tourConsole(commands, created);

  return {
    commands,
    ...created
  };
}

describe("archive console", () => {
  test("each command runs its archive flow, and disabled imports or resets are absent", async() => {
    for (const [enabled, expected] of [
      [true, ["download", "pickAndImport", "reset"]],
      [false, ["download"]]
    ] as const) {
      const commands = new CommandConsole();
      const runs: string[] = [];
      archiveConsole(commands, {
        archives: {
          canImport: enabled,
          canReset: enabled,
          download: async() => void runs.push("download"),
          pickAndImport: async() => void runs.push("pickAndImport"),
          reset: async() => void runs.push("reset")
        }
      });

      await commands.submit("/archive.export");
      for (const name of ["/archive.import", "/archive.reset"]) {
        assert.equal((await submit(commands, name)).includes(`Unknown command "${name}"`), !enabled);
      }

      assert.deepEqual(runs, expected);
    }
  });
});

describe("peer console", () => {
  test("invite prints a link that opens a guest on this page, and stop disconnects the guests", async() => {
    const commands = new CommandConsole();
    const invite = new PeerInvite("host-id", "token");
    const peers = {
      guests: 2,
      invite: () => invite,
      stop: () => {
        peers.guests = 0;
      }
    };
    peerConsole(commands, { peers });

    const [entry] = await commands.submit("/peer.invite");
    const link = new URL(entry.text);
    assert.equal(link.origin + link.pathname, location.origin + location.pathname);
    assert.deepEqual(PeerInvite.fromHash(link.hash), invite);

    assert.match(await submit(commands, "/peer.stop"), /Disconnected 2 guest/);
    assert.equal(peers.guests, 0);
  });

  test("offers no peer commands when offline mode cannot share", async() => {
    const commands = new CommandConsole();
    peerConsole(commands, {});

    assert.match(await submit(commands, "/peer.invite"), /Unknown command "\/peer\.invite"/);
  });
});

describe("runtime console", () => {
  test("shows and hides the mounted widgets, leaving out the missing ones", async() => {
    for (const mounted of [true, false]) {
      const runtime = createWidgetHost(mounted ? {} : {
        viewHelper: null,
        metrics: { hud: null }
      });
      const commands = new CommandConsole();
      runtimeConsole(commands, { runtime: { widgets: new RuntimeWidgets(runtime) } });

      for (const name of ["stats", "viewHelper"]) {
        assert.match(
          await submit(commands, `runtime.${name} off`),
          mounted ? /^info: false/ : /^error: .* is not a variable/
        );
      }
      assert.equal(runtime.metrics.hud?.hidden, mounted || undefined);
      assert.equal(runtime.viewHelper?.hidden, mounted || undefined);

      assert.equal(await submit(commands, "runtime.profiler on"), "info: true");
      assert.equal(runtime.profiler.hidden, false);
      await commands.submit("runtime.profiler off");
      assert.equal(runtime.profiler.hidden, true);
    }
  });
});

describe("tour console", () => {
  test("start runs a registered tour and closes the console, and refuses an unknown id", async() => {
    const basics = tour("editor.basics");
    const { commands, lantern } = registerTours(basics);
    let closed = 0;
    commands.on("close-requested", () => closed++);

    assert.match(
      await submit(commands, "/tour.start editor.missing"),
      /No tour "editor\.missing" is registered/
    );
    assert.deepEqual([lantern.current, closed], [null, 0]);
    await commands.submit("/tour.start editor.basics");

    assert.equal(lantern.current?.tour, basics);
    assert.equal(closed, 1);
  });

  test("list marks the tours already taken, until reset forgets one or all of them", async() => {
    const [basics, brushes] = [tour("editor.basics"), tour("editor.brushes")];
    const { commands, lantern } = registerTours(basics, brushes);
    lantern.seen.record(basics);
    assert.equal(
      await submit(commands, "/tour.list"),
      "info: editor.basics  Tour editor.basics (seen)\ninfo: editor.brushes  Tour editor.brushes"
    );
    lantern.seen.record(brushes);
    lantern.seen.mute();

    for (const [line, seen] of [
      ["/tour.reset editor.basics", [false, true, true]],
      ["/tour.reset", [false, false, false]]
    ] as const) {
      await commands.submit(line);
      assert.deepEqual(
        [lantern.seen.has(basics), lantern.seen.has(brushes), lantern.seen.muted],
        seen,
        line
      );
    }
  });

  test("welcome shows the welcome of the editor, and reset forgets the chosen path", async() => {
    const { commands, lantern, shown } = registerTours();
    assert.equal(await submit(commands, "/tour.list"), "info: No tour is registered");
    assert.equal(await submit(commands, "/tour.welcome"), "info: This editor has no welcome");

    const greeting = welcome();
    lantern.greet(greeting);
    lantern.seen.choose(greeting, greeting.recommended);
    await commands.submit("/tour.welcome");
    assert.deepEqual(shown, ["editor.welcome"]);

    assert.notEqual(lantern.seen.path(greeting), null);
    await commands.submit("/tour.reset");
    assert.equal(lantern.seen.path(greeting), null);
  });
});
