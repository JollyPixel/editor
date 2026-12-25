// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Systems } from "@jolly-pixel/ecs";
import type { Button } from "@jolly-pixel/ui/elements/button";

// Import Internal Dependencies
import "#src/panes/sound/SoundSettingsPane.ts";
import { connect } from "../../helpers/listeners.ts";

async function mountPane() {
  const { access, collaboration, document: sound, player, settings } = await connect();
  const pane = document.createElement("jolly-sound-settings");
  pane.attach(settings, player, collaboration);
  document.body.append(pane);
  await pane.updateComplete;

  return {
    pane,
    sound,
    player,
    access,
    field: (label: string) => [...pane.renderRoot.querySelectorAll("jolly-number")]
      .find((field) => field.label === label),
    toggle: (tool: string) => {
      const button = pane.renderRoot.querySelector<Button>(
        `jolly-button[slot="actions"][data-tool="${tool}"]`
      );
      assert.ok(button);

      return button;
    }
  };
}

describe("SoundSettingsPane", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  test("the folder header toggles switch the preview between settings and spatial rules", async() => {
    const { pane, player, toggle } = await mountPane();

    toggle("spatial").click();
    await pane.updateComplete;
    assert.equal(player.mode.spatial, true);
    assert.equal(toggle("apply-settings").pressed, true);

    toggle("apply-settings").click();
    await pane.updateComplete;
    assert.equal(player.mode.applySettings, false);
    assert.equal(toggle("spatial").pressed, false);
  });

  test("shows Max distance only for the linear falloff, and the loop bounds only for a loop", async() => {
    const { pane, sound, field } = await mountPane();
    const labels = ["Max distance", "Loop start", "Loop end"];
    assert.deepEqual(labels.filter(field), []);

    sound.change({
      loop: true,
      spatial: {
        ...sound.settings.spatial,
        distanceModel: "linear"
      }
    });
    await pane.updateComplete;
    assert.deepEqual(labels.filter(field), labels);
  });

  test("shows each scrub step and writes the document only on release", async() => {
    const { pane, sound, field } = await mountPane();
    const volume = field("Volume");
    assert.ok(volume);

    for (const [type, value, saved] of [
      ["jolly-input", 0.4, 1],
      ["jolly-change", 0.3, 0.3]
    ] as const) {
      volume.dispatchEvent(new CustomEvent(type, { detail: { value } }));
      await pane.updateComplete;
      assert.equal(volume.value, value);
      assert.equal(sound.settings.volume, saved);
    }
  });

  test("makes every setting read-only once the member loses \"settings\"", async() => {
    const { pane, access } = await mountPane();
    function editable(): number {
      return pane.renderRoot.querySelectorAll(
        ":is(jolly-number, jolly-select, jolly-checkbox):not([readonly])"
      ).length;
    }
    assert.ok(editable() > 0);

    access.viewOnly();
    await pane.updateComplete;
    assert.equal(editable(), 0);
  });

  test("reverting a spatial field restores the engine default", async() => {
    const { pane, sound, field } = await mountPane();
    sound.change({
      spatial: {
        ...sound.settings.spatial,
        refDistance: 3,
        rolloffFactor: 4
      }
    });
    await pane.updateComplete;
    const rolloff = field("Rolloff");
    assert.ok(rolloff);
    await rolloff.updateComplete;

    const revertButton = rolloff.renderRoot.querySelector<HTMLButtonElement>(".revert");
    assert.ok(revertButton);
    revertButton.click();

    assert.equal(
      sound.settings.spatial.rolloffFactor,
      Systems.SOUND_SPATIAL_DEFAULTS.rolloffFactor
    );
    assert.equal(sound.settings.spatial.refDistance, 3);
  });
});
