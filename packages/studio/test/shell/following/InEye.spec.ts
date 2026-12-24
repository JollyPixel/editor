// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { InEyeFixture } from "../../helpers/inEye.ts";

describe("InEye", () => {
  test("opens the editor the watched person is in and follows them there", async() => {
    using watching = new InEyeFixture();
    const { room, unsynced, inEye, presence } = watching;
    room.shows("bob", "map-1");

    assert.ok(inEye.start("bob"));
    await Promise.resolve();

    assert.equal(presence.watching, "bob");
    assert.equal(inEye.view?.peer.displayName, "Bob");
    assert.equal(inEye.view?.through, null);
    assert.equal(inEye.view?.status, null);
    unsynced.add("map-1");
    inEye.refresh();
    assert.equal(inEye.view?.status, "view not synced in this editor");
    assert.deepEqual(watching.log, ["open map-1", "follow map-1 bob"]);
  });

  test("goes to the pages they show and waits out the assets it cannot open", () => {
    using watching = new InEyeFixture();
    const { room, inEye } = watching;
    room.shows("bob", null);
    inEye.start("bob");

    for (const [focused, details, status, log] of [
      [null, { place: "studio:settings", section: "loop" }, "on Settings", ["place studio:settings loop"]],
      [null, { place: "studio:home" }, "on Home", ["place studio:home"]],
      ["secret-1", {}, "in an asset you can't open", []],
      [null, { place: "studio:debug" }, "playing", ["place studio:debug"]],
      [null, { place: "studio:elsewhere" }, "away from the editors", []]
    ] as const) {
      room.shows("bob", focused, details);

      assert.equal(inEye.view?.status, status);
      assert.equal(inEye.view?.playing, status === "playing");
      assert.deepEqual(watching.takeLog(), log);
    }
  });

  test("on stop, closes the pages it opened and keeps the one it is on", () => {
    using watching = new InEyeFixture();
    const { room, open, inEye } = watching;
    open.add("studio:docs");
    room.shows("bob", null, { place: "studio:settings" });
    inEye.start("bob");
    room.shows("bob", null, { place: "studio:docs" });
    room.shows("bob", null, { place: "studio:debug" });
    watching.takeLog();

    inEye.stop();
    inEye.stop();

    assert.deepEqual(watching.log, ["close studio:settings"]);
    assert.deepEqual([...open], ["studio:home", "studio:docs", "studio:debug"]);
  });

  test("passes through to the person they watch, and comes back when they stop", async() => {
    using watching = new InEyeFixture();
    const { room, inEye } = watching;
    room.shows("bob", "map-1", { watching: "carol" });
    room.shows("carol", "scene-1");

    inEye.start("bob");
    await Promise.resolve();
    assert.equal(inEye.view?.through?.displayName, "Carol");
    room.shows("bob", "map-1");
    await Promise.resolve();

    assert.equal(inEye.view?.peer.displayName, "Bob");
    assert.equal(inEye.view?.through, null);
    assert.deepEqual(watching.log, [
      "open scene-1",
      "follow scene-1 carol",
      "follow scene-1 null",
      "open map-1",
      "close scene-1",
      "follow map-1 bob"
    ]);
  });

  test("closes the tabs it opened as they close them, never the watcher's own", async() => {
    using watching = new InEyeFixture();
    const { room, open, inEye } = watching;
    open.add("mine-1");
    room.shows("bob", "map-1");
    inEye.start("bob");
    await Promise.resolve();

    room.shows("bob", "scene-1", { open: ["map-1", "scene-1"] });
    assert.deepEqual([...open].slice(1), ["mine-1", "map-1", "scene-1"]);
    await Promise.resolve();
    room.shows("bob", "scene-1");
    assert.deepEqual([...open].slice(1), ["mine-1", "scene-1"]);
    room.shows("bob", null, { place: "studio:home" });
    assert.deepEqual([...open].slice(1), ["mine-1"]);
  });

  test("releases each editor it leaves and, on stop, closes the other tabs it opened", async() => {
    using watching = new InEyeFixture();
    const { room, open, inEye, presence } = watching;
    open.add("mine-1");
    room.shows("bob", "map-1");
    inEye.start("bob");
    await Promise.resolve();
    room.shows("bob", "mine-1", { open: ["map-1", "mine-1"] });
    await Promise.resolve();
    room.shows("bob", "scene-1", { open: ["map-1", "scene-1"] });
    await Promise.resolve();

    assert.deepEqual(watching.takeLog().filter((line) => line.startsWith("follow")), [
      "follow map-1 bob",
      "follow map-1 null",
      "follow mine-1 bob",
      "follow mine-1 null",
      "follow scene-1 bob"
    ]);
    inEye.stop();
    assert.deepEqual(watching.log, ["follow scene-1 null", "close map-1"]);
    assert.equal(presence.watching, null);
    assert.equal(inEye.view, null);
    assert.deepEqual([...open].slice(1), ["mine-1", "scene-1"]);
  });

  test("ends when they go offline, dismiss the watcher or start watching back", () => {
    using watching = new InEyeFixture();
    const { room, inEye, titles } = watching;

    for (const [title, end] of [
      ["Bob stopped you from watching.", () => room.shows("bob", null, { dismissed: ["ada"] })],
      ["Bob is now watching you.", () => room.shows("bob", null, { watching: "ada" })],
      ["Bob went offline.", () => room.removePeer("bob")],
      ["Carol stopped you from watching.", () => {
        room.shows("carol", null);
        room.shows("bob", null, { watching: "carol" });
        room.shows("carol", null, { dismissed: ["ada"] });
      }]
    ] as const) {
      room.shows("bob", null, { place: "studio:home" });
      assert.ok(inEye.start("bob"));
      end();

      assert.equal(inEye.view, null);
      assert.deepEqual(titles.splice(0), [title]);
    }
  });

  test("refuses to watch oneself, a stranger or someone already watching", () => {
    using watching = new InEyeFixture();
    const { room, inEye, titles } = watching;
    room.shows("bob", null, { watching: "ada" });

    assert.deepEqual(
      ["ada", "nobody", "bob"].map((personId) => inEye.start(personId)),
      [false, false, false]
    );
    assert.deepEqual(titles, ["Bob is watching you."]);
  });
});
