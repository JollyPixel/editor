// Import Internal Dependencies
import { test, expect } from "./fixtures.ts";
import {
  BLACK,
  CLEAR
} from "./support/canvas.ts";

test("strokes and undos reach a peer and survive a reload", async({ panel, peerPanel }) => {
  await panel.modes.select("paint");
  await panel.canvas.click({ x: 10, y: 10 });
  await peerPanel.canvas.expectPixels([10, 10, BLACK]);
  await expect(peerPanel.undoButton).toBeDisabled();

  await panel.canvas.click({ x: 12, y: 10 });
  await peerPanel.canvas.expectPixels([12, 10, BLACK]);
  await panel.undoButton.click();
  await peerPanel.canvas.expectPixels([10, 10, BLACK], [12, 10, CLEAR]);

  await panel.reload();
  await panel.canvas.expectPixels([10, 10, BLACK]);
});

test("UV regions made and rotated from the toolbar converge on a peer", async({
  panel,
  peerPanel
}) => {
  await panel.modes.select("uv");
  await panel.viewOptions.apply({ all: true });
  await panel.uv.createCube.click();
  await panel.canvas.click({ x: 8, y: 8 });
  await panel.uv.rotateClockwise.click();
  await panel.uv.createRamp.click();

  const local = await panel.uv.regions();
  expect(local).toMatchObject([
    { rect: { rotation: 1 } },
    { faces: { left: { shape: "triangle" } } }
  ]);
  await expect.poll(() => peerPanel.uv.regions()).toEqual(local);
});
