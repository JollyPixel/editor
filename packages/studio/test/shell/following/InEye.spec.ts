// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { OPEN_ASSETS_KEY } from "@jolly-pixel/server";

// Import Internal Dependencies
import {
  bob,
  inEyeFixture
} from "../../helpers/inEye.ts";

describe("InEye", () => {
  test("opens the editor the watched person is in and follows them there", async() => {
    using watching = inEyeFixture();
    const { harness, studio, inEye, presence } = watching;
    harness.addPeer("bob-1", { username: "Bob", peerId: "bob" }, {
      [OPEN_ASSETS_KEY]: { open: ["map-1"], focused: "map-1" }
    });

    const started = inEye.start("bob");
    await Promise.resolve();

    assert.ok(started);
    assert.equal(presence.watching, "bob");
    assert.deepEqual(studio.log, ["open map-1", "follow map-1 bob"]);
    assert.equal(inEye.view?.peer.displayName, "Bob");
    assert.equal(inEye.view?.through, null);
    assert.equal(inEye.view?.status, null);
  });

  test("goes to the pages they show and waits out the assets it cannot open", async() => {
    using watching = inEyeFixture();
    const { harness, studio, inEye } = watching;
    studio.refused.add("secret-1");
    harness.addPeer("bob-1", { username: "Bob", peerId: "bob" }, {
      [OPEN_ASSETS_KEY]: { open: [], focused: null, place: "studio:settings" }
    });

    inEye.start("bob");
    const settings = inEye.view?.status;
    bob(harness, { open: [], focused: null, place: "studio:home" });
    const home = inEye.view?.status;
    bob(harness, { open: ["secret-1"], focused: "secret-1" });
    const secret = inEye.view?.status;
    bob(harness, { open: [], focused: null, place: "studio:debug" });
    const debug = inEye.view?.status;
    const playing = inEye.view?.playing;
    bob(harness, { open: [], focused: null, place: "studio:elsewhere" });
    const elsewhere = inEye.view?.status;

    assert.equal(settings, "on Settings");
    assert.equal(home, "on Home");
    assert.equal(secret, "in an asset you can't open");
    assert.equal(debug, "playing");
    assert.equal(playing, true);
    assert.equal(elsewhere, "away from the editors");
    assert.equal(inEye.view?.playing, false);
    assert.deepEqual(studio.log, [
      "place studio:settings",
      "place studio:home",
      "place studio:debug"
    ]);
  });

  test("on stop, closes the pages it opened and keeps the one it is on", () => {
    using watching = inEyeFixture();
    const { harness, studio, inEye } = watching;
    studio.tabs.pages.add("studio:docs");
    harness.addPeer("bob-1", { username: "Bob", peerId: "bob" }, {
      [OPEN_ASSETS_KEY]: { open: [], focused: null, place: "studio:settings" }
    });
    inEye.start("bob");
    bob(harness, { open: [], focused: null, place: "studio:docs" });
    bob(harness, { open: [], focused: null, place: "studio:debug" });
    studio.log.length = 0;

    inEye.stop();

    assert.deepEqual(studio.log, ["close studio:settings"]);
    assert.deepEqual([...studio.tabs.pages], ["studio:docs", "studio:debug"]);
  });

  test("passes through to the person they watch, and comes back when they stop", async() => {
    using watching = inEyeFixture();
    const { harness, studio, inEye } = watching;
    harness.addPeer("bob-1", { username: "Bob", peerId: "bob" }, {
      [OPEN_ASSETS_KEY]: { open: ["map-1"], focused: "map-1", watching: "carol" }
    });
    harness.addPeer("carol-1", { username: "Carol", peerId: "carol" }, {
      [OPEN_ASSETS_KEY]: { open: ["scene-1"], focused: "scene-1" }
    });

    inEye.start("bob");
    await Promise.resolve();
    const through = inEye.view?.through?.displayName;
    bob(harness, { open: ["map-1"], focused: "map-1" });
    await Promise.resolve();

    assert.equal(through, "Carol");
    assert.equal(inEye.view?.peer.displayName, "Bob");
    assert.equal(inEye.view?.through, null);
    assert.deepEqual(studio.log, [
      "open scene-1",
      "follow scene-1 carol",
      "follow scene-1 null",
      "open map-1",
      "close scene-1",
      "follow map-1 bob"
    ]);
  });

  test("names the person further down the chain who stopped the watcher", () => {
    using watching = inEyeFixture();
    const { harness, inEye, notifications } = watching;
    const titles: string[] = [];
    notifications.subscribe((entries) => {
      titles.push(...entries.map((entry) => entry.title));
    });
    harness.addPeer("bob-1", { username: "Bob", peerId: "bob" }, {
      [OPEN_ASSETS_KEY]: { open: [], focused: null, watching: "carol" }
    });
    harness.addPeer("carol-1", { username: "Carol", peerId: "carol" }, {
      [OPEN_ASSETS_KEY]: { open: [], focused: null, place: "studio:home" }
    });

    inEye.start("bob");
    harness.patchPresence("carol-1", {
      [OPEN_ASSETS_KEY]: { open: [], focused: null, dismissed: ["ada"] }
    });

    assert.equal(inEye.view, null);
    assert.deepEqual(titles, ["Carol stopped you from watching."]);
  });

  test("closes the tabs it opened as they close them, never the watcher's own", async() => {
    using watching = inEyeFixture();
    const { harness, studio, inEye } = watching;
    studio.open.add("mine-1");
    harness.addPeer("bob-1", { username: "Bob", peerId: "bob" }, {
      [OPEN_ASSETS_KEY]: { open: ["map-1"], focused: "map-1" }
    });
    inEye.start("bob");
    await Promise.resolve();
    bob(harness, { open: ["map-1", "scene-1"], focused: "scene-1" });
    await Promise.resolve();
    const kept = [...studio.open];
    bob(harness, { open: ["scene-1"], focused: "scene-1" });
    const closed = [...studio.open];
    bob(harness, { open: [], focused: null, place: "studio:home" });
    bob(harness, { open: [], focused: null, place: "studio:settings" });

    assert.deepEqual(kept, ["mine-1", "map-1", "scene-1"]);
    assert.deepEqual(closed, ["mine-1", "scene-1"]);
    assert.deepEqual([...studio.open], ["mine-1"]);
  });

  test("releases each editor it leaves and, on stop, closes the other tabs it opened", async() => {
    using watching = inEyeFixture();
    const { harness, studio, inEye, presence } = watching;
    studio.open.add("mine-1");
    harness.addPeer("bob-1", { username: "Bob", peerId: "bob" }, {
      [OPEN_ASSETS_KEY]: { open: ["map-1"], focused: "map-1" }
    });
    inEye.start("bob");
    await Promise.resolve();
    bob(harness, { open: ["map-1", "mine-1"], focused: "mine-1" });
    await Promise.resolve();
    bob(harness, { open: ["map-1", "scene-1"], focused: "scene-1" });
    await Promise.resolve();
    const followed = studio.log.filter((entry) => entry.startsWith("follow"));
    studio.log.length = 0;

    inEye.stop();

    assert.deepEqual(followed, [
      "follow map-1 bob",
      "follow map-1 null",
      "follow mine-1 bob",
      "follow mine-1 null",
      "follow scene-1 bob"
    ]);
    assert.deepEqual(studio.log, [
      "follow scene-1 null",
      "close map-1"
    ]);
    assert.equal(presence.watching, null);
    assert.equal(inEye.view, null);
    assert.ok(studio.open.has("mine-1"));
    assert.ok(studio.open.has("scene-1"));
  });

  test("ends when they go offline, dismiss the watcher or start watching back", async() => {
    using watching = inEyeFixture();
    const { harness, inEye, notifications } = watching;
    const titles: string[] = [];
    notifications.subscribe((entries) => {
      for (const entry of entries) {
        if (!titles.includes(entry.title)) {
          titles.push(entry.title);
        }
      }
    });
    harness.addPeer("bob-1", { username: "Bob", peerId: "bob" }, {
      [OPEN_ASSETS_KEY]: { open: [], focused: null, place: "studio:home" }
    });

    inEye.start("bob");
    bob(harness, { open: [], focused: null, dismissed: ["ada"] });
    const dismissed = inEye.view;
    bob(harness, { open: [], focused: null, place: "studio:home" });
    inEye.start("bob");
    bob(harness, { open: [], focused: null, watching: "ada" });
    const watchedBack = inEye.view;
    const refused = inEye.start("bob");
    bob(harness, { open: [], focused: null, place: "studio:home" });
    inEye.start("bob");
    harness.removePeer("bob-1");

    assert.equal(dismissed, null);
    assert.equal(watchedBack, null);
    assert.ok(!refused);
    assert.equal(inEye.view, null);
    assert.deepEqual(titles, [
      "Bob stopped you from watching.",
      "Bob is now watching you.",
      "Bob is watching you.",
      "Bob went offline."
    ]);
    assert.ok(!inEye.start("ada"));
    assert.ok(!inEye.start("nobody"));
  });
});
