// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  html,
  render
} from "lit";
import {
  DEFAULT_UV_SLOTS,
  type MirrorAxis
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { UvToolbarController } from "../../src/uv/UvToolbarController.ts";
import { UvNetController } from "../../src/uv/nets/UvNetController.ts";
import type { UvNetDialog } from "../../src/uv/nets/UvNetDialog.ts";
import { FakeCanvas } from "../fixtures/canvas.ts";
import { createHost } from "../fixtures/host.ts";

function open() {
  const mirrored: MirrorAxis[] = [];
  const canvas = Object.assign(new FakeCanvas({ x: 64, y: 64 }), {
    tools: {
      uv: {
        mirrorable: true,
        mirror: (axis: MirrorAxis) => mirrored.push(axis)
      }
    }
  });
  const opened: Parameters<UvNetDialog["open"]>[0][] = [];
  const host = createHost();
  const nets = new UvNetController(host, {
    canvas: () => canvas.asCanvas(),
    async dialog() {
      return {
        open: async(request: typeof opened[number]) => opened.push(request)
      } as unknown as UvNetDialog;
    },
    adopt: () => undefined
  });
  nets.followActiveTexture();
  const controller = new UvToolbarController(host, () => canvas.asCanvas(), nets);

  function toolbar(
    allowCreateDelete = false
  ): Element | null {
    const container = document.createElement("div");
    render(controller.render(true, allowCreateDelete), container);

    return container.querySelector("[part=uv-toolbar]");
  }

  return {
    uv: canvas.uv,
    canvas,
    mirrored,
    opened,
    nets,
    controller,
    toolbar,
    button(selector: string): HTMLButtonElement {
      const button = toolbar(true)?.querySelector<HTMLButtonElement>(selector);
      assert.ok(button, selector);

      return button;
    }
  };
}

describe("UvToolbarController", () => {
  test("renders only for an editable selected region or an extra action", () => {
    const { uv, controller, toolbar } = open();
    assert.equal(toolbar(), null);
    const container = document.createElement("div");
    render(controller.render(true, false, html`<button part="extra"></button>`), container);
    assert.ok(container.querySelector("[part=uv-toolbar] [part=extra]"));

    uv.create({ id: "block", width: 16, height: 16 });
    uv.select("block");
    assert.ok(toolbar()?.querySelector("[part=uv-state-button]"));
    uv.lockedIds = new Set(["block"]);
    assert.equal(toolbar(), null);
  });

  test("creates cubes and ramps, and deletes only an editable selected region", () => {
    const { uv, button } = open();
    assert.equal(button("[part=uv-delete-button]").disabled, true);

    button("[part=uv-create-button]").click();
    button("[part=uv-create-ramp-button]").click();
    const [cube, ramp] = [...uv.regions];
    assert.deepEqual([cube.name, ramp.name], ["cube-1", "ramp-2"]);
    assert.deepEqual(ramp.activeSlots, ["back", "left", "right", "top", "bottom"]);
    assert.equal(ramp.state, "stacked");
    uv.applyState(ramp.id, "free");
    const rect = { x: 16, y: 0, width: 16, height: 16 };
    const side = { shape: "triangle", corner: "bottom-right", rect };
    assert.deepEqual(
      ["left", "right", "top"].map((slot) => uv.get(ramp.id)?.slotGeometry(slot)),
      [side, side, { ...rect, height: 23 }]
    );

    uv.select(cube.id);
    uv.lockedIds = new Set([cube.id]);
    assert.equal(button("[part=uv-delete-button]").disabled, true);
    uv.lockedIds = new Set();
    button("[part=uv-delete-button]").click();
    assert.deepEqual([...uv.regions].map(({ id }) => id), [ramp.id]);
  });

  test("changes the state and orientation of the selected region", () => {
    const { uv, canvas, mirrored, button, toolbar } = open();
    uv.create({ id: "block", width: 16, height: 8 });
    uv.select("block");
    const turns: unknown[] = [];
    uv.on("region-reoriented", (event) => turns.push(event));

    for (const state of ["free", "unfolded", "stacked"]) {
      button(`[part=uv-${state}-button]`).click();
      assert.equal(uv.get("block")?.state, state);
      assert.equal(toolbar()?.querySelector(`[part=uv-${state}-button]`), null);
    }
    button("[part=uv-rotate-cw-button]").click();
    button("[part=uv-rotate-ccw-button]").click();
    button("[part=uv-mirror-horizontal-button]").click();
    button("[part=uv-mirror-vertical-button]").click();
    assert.equal(turns.length, 2);
    assert.deepEqual(mirrored, ["horizontal", "vertical"]);

    canvas.tools.uv.mirrorable = false;
    assert.equal(toolbar()?.querySelector("[part^=uv-mirror]"), null);
  });

  test("turns only the selected slot of a free region, and stacks the others on it", () => {
    const { uv, button } = open();
    uv.create({ id: "block", width: 16, height: 16 });
    uv.applyState("block", "free");
    uv.move("block", { x: 32, y: 0, width: 16, height: 16 }, "back");
    uv.select("block", "back");

    const clockwise = button("[part=uv-rotate-cw-button]");
    assert.equal(clockwise.getAttribute("aria-label"), "Rotate slot \"back\" clockwise");
    clockwise.click();
    const region = uv.get("block");
    assert.deepEqual(
      ["front", "back"].map((slot) => region?.slotGeometry(slot).rotation ?? 0),
      [0, 1]
    );

    button("[part=uv-stacked-button]").click();
    assert.equal(uv.get("block")?.bounds.x, 32);
  });

  test("unfolds the selected region with a fitting net and greys out nets missing its slots", () => {
    const { uv, nets, button } = open();
    uv.create({
      id: "block",
      width: 8,
      height: 8,
      activeSlots: [...DEFAULT_UV_SLOTS, "top.1"]
    });
    uv.select("block");
    const caps = nets.library.create("Caps", [[["top", "top.1"]]]);
    function option(id = ""): HTMLButtonElement {
      return button(`[part=uv-net-option][data-net="${id}"]`);
    }

    option("cross").click();
    option(caps?.id).click();
    assert.equal(uv.get("block")?.state, "free");
    assert.equal(option("cross").title, "Missing slots: top.1");
    assert.equal(option("cross").getAttribute("aria-disabled"), "true");
    assert.match(option(caps?.id).title, /^Missing slots: (?!.*top).*front/);

    option("packed").click();
    assert.equal(uv.get("block")?.state, "unfolded");
  });

  test("opens the net editor on the selected region and applies the net it returns", async() => {
    const { uv, nets, opened } = open();
    await nets.openDialog();
    uv.create({ id: "block", width: 8, height: 8 });
    uv.select("block");
    await nets.openDialog();

    assert.deepEqual(opened.map(({ region }) => region), [null, uv.get("block")]);
    const cross = nets.library.get("cross");
    assert.ok(cross);
    opened[0].apply(cross);
    assert.equal(uv.get("block")?.state, "stacked");
    opened[1].apply(cross);
    assert.equal(uv.get("block")?.state, "unfolded");
  });
});
