// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { FakeNetwork } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import "#src/panes/track/SoundTrack.ts";
import {
  connect,
  type Listener
} from "../../helpers/listeners.ts";

async function mountTrack(
  listener: Listener
) {
  const track = document.createElement("jolly-sound-track");
  track.attach(listener.player, listener.collaboration, listener.settings);
  document.body.append(track);
  await track.updateComplete;

  return {
    track,
    click: async(tool: string) => {
      const button = track.renderRoot.querySelector<HTMLElement>(`[data-tool="${tool}"]`);
      assert.ok(button, tool);
      button.click();
      await track.updateComplete;
    }
  };
}

describe("SoundTrack", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  test("shows and edits the settings volume while the settings are applied", async() => {
    const listener = await connect();
    const { player } = listener;
    const { track } = await mountTrack(listener);
    player.retune(player.mode.withApplySettings(true));
    await track.updateComplete;
    const slider = track.renderRoot.querySelector("jolly-slider");
    assert.ok(slider);
    assert.equal(slider.value, 100);

    slider.dispatchEvent(new CustomEvent("jolly-change", {
      detail: { value: 40 }
    }));
    await track.updateComplete;
    assert.equal(listener.document.settings.volume, 0.4);
    assert.equal(slider.value, 40);
    assert.equal(player.volume.toPercent(), 50);
  });

  test("the buttons play, loop, drive and listen along", async() => {
    const network = new FakeNetwork();
    const alice = await connect(network, "alice");
    const bob = await connect(network, "bob");
    const driver = await mountTrack(alice);
    const rider = await mountTrack(bob);

    await driver.click("drive");
    await driver.click("loop");
    await driver.click("play");
    await rider.track.updateComplete;
    await rider.click("listen");
    assert.deepEqual([bob.player.playing, bob.player.mode.loop], [true, true]);

    await rider.click("listen");
    await driver.click("play");
    await driver.click("drive");
    assert.deepEqual([alice.player.playing, bob.player.playing], [false, true]);
    assert.equal(bob.collaboration.session.stance.kind, "open");

    await rider.click("play");
    assert.equal(bob.player.playing, false);
  });
});
