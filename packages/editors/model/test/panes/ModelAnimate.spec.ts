// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import "#src/panes/ModelAnimate.ts";
import {
  watchParty,
  type Viewer
} from "../helpers/viewers.ts";

async function mountAnimate(
  viewer: Viewer
) {
  const pane = document.createElement("jolly-model-animate");
  pane.attach(viewer.player, viewer.collaboration);
  document.body.append(pane);
  await pane.updateComplete;
  function tool(
    name: string
  ) {
    return pane.renderRoot.querySelector<HTMLElement>(`[data-tool=${name}]`);
  }

  return {
    pane,
    tool,
    click: async(name: string) => {
      tool(name)?.click();
      await pane.updateComplete;
    }
  };
}

describe("ModelAnimate", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  test("lists the clips and drives the player from its controls", async(t) => {
    const { alice } = watchParty(t);
    const { player } = alice;
    const { pane, tool, click } = await mountAnimate(alice);
    const select = pane.renderRoot.querySelector("jolly-select");
    assert.deepEqual(
      select?.options.map((option) => option.label),
      ["spin (1.00 s)", "lift (2.00 s)"]
    );

    for (const [name, value] of [["clip", "lift"], ["speed", 2], ["seek", 1.5]] as const) {
      tool(name)?.dispatchEvent(new CustomEvent("jolly-change", {
        detail: { value }
      }));
    }
    await click("loop");
    assert.deepEqual(
      [player.selected, player.speed, player.time, player.loop],
      ["lift", 2, 1.5, false]
    );

    await click("play");
    assert.equal(player.state, "playing");
    assert.equal(tool("play")?.title, "Pause");
    await click("stop");
    assert.equal(player.state, "stopped");

    player.unload();
    await pane.updateComplete;
    assert.match(pane.renderRoot.textContent, /no animation/);
  });

  test("names the driver and watches along once asked", async(t) => {
    const { alice, bob } = watchParty(t);
    const driver = await mountAnimate(alice);
    const watcher = await mountAnimate(bob);
    await driver.click("drive");
    await driver.click("play");
    await watcher.pane.updateComplete;
    assert.match(watcher.pane.renderRoot.textContent, /alice\s+is driving/);
    assert.equal(watcher.tool("drive"), null);
    assert.equal(bob.player.playing, false);

    await watcher.click("watch");
    assert.equal(bob.player.playing, true);

    await watcher.click("watch");
    await driver.click("play");
    assert.equal(bob.player.playing, true);

    await driver.click("drive");
    assert.equal(bob.collaboration.session.stance.kind, "open");
  });
});
