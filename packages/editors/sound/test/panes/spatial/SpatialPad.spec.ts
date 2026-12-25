// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import "#src/panes/spatial/SpatialPad.ts";
import { connect } from "../../helpers/listeners.ts";

async function mountPad() {
  const listener = await connect();
  const { player, collaboration, settings } = listener;
  const pad = document.createElement("jolly-sound-spatial");
  pad.attach(player, collaboration, settings);
  document.body.append(pad);
  await pad.updateComplete;
  const svg = pad.renderRoot.querySelector("svg");
  assert.ok(svg);
  Object.assign(svg, {
    getBoundingClientRect: () => {
      return { left: 0, top: 0, width: 200, height: 200 };
    },
    setPointerCapture: () => undefined,
    hasPointerCapture: () => true
  });

  return {
    ...listener,
    pad,
    svg,
    point: (
      type: string,
      clientX: number,
      target: Element = svg
    ) => target.dispatchEvent(new PointerEvent(type, {
      bubbles: true,
      clientX,
      clientY: 100
    }))
  };
}

describe("SpatialPad", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  test("moves the sound with the arrow keys", async() => {
    const { svg, player } = await mountPad();

    svg.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }));

    const { placement } = player.mode;
    assert.ok(placement.x > 0);
    assert.equal(placement.z, -2);
  });

  test("sets the motion picked in the Motion menu", async() => {
    const { pad, player } = await mountPad();

    pad.renderRoot.querySelector("jolly-select")?.dispatchEvent(
      new CustomEvent("jolly-change", {
        detail: { value: "orbit" }
      })
    );

    assert.equal(player.mode.placement.motion, "orbit");
  });

  test("drags the sound, or the Ref distance from its ring with \"settings\"", async() => {
    const { access, document: sound, pad, player, point, settings } = await mountPad();
    const ring = pad.renderRoot.querySelector(".ring-grab");
    assert.ok(ring);

    point("pointerdown", 150, ring);
    point("pointermove", 180);
    const dragged = settings.current.spatial.refDistance;
    assert.ok(dragged > 1);
    assert.equal(sound.settings.spatial.refDistance, 1);
    point("lostpointercapture", 180);
    assert.equal(sound.settings.spatial.refDistance, dragged);
    assert.equal(player.mode.placement.x, 0);

    access.viewOnly();
    point("pointerdown", 0, ring);
    assert.ok(player.mode.placement.x < -dragged);
    assert.equal(settings.current.spatial.refDistance, dragged);
  });
});
