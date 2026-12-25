// Import Internal Dependencies
import { test, expect } from "./fixtures.ts";

test("a role change applies live: view only for a spectator, editing again once promoted", async({
  panel,
  access
}) => {
  const { modes, colors } = panel;
  await modes.select("fill");
  await expect(panel.accessBadge).toHaveCount(0);

  await access.become("spectator");
  await expect(panel.accessBadge).toHaveText("View only");
  for (const button of [
    modes.button("paint"),
    modes.button("erase"),
    modes.button("fill"),
    panel.importButton,
    panel.clearButton
  ]) {
    await expect(button).toBeDisabled();
  }
  await expect(modes.button("uv")).toHaveCount(0);
  expect(await modes.active()).toBe("move");

  await colors.dockToggle.click();
  await colors.slot(1).dblclick();
  await expect(colors.slot(1)).not.toHaveAttribute("aria-haspopup");
  await expect(colors.slotDialog).toHaveCount(0);

  await access.become("member");
  await expect(panel.accessBadge).toHaveCount(0);
  await expect(modes.button("paint")).toBeEnabled();
  await expect(modes.button("uv")).toBeVisible();
  await expect.poll(() => modes.active()).toBe("fill");
});

test("the UV access of the host removes UV controls live, and leaves UV mode", async({ panel }) => {
  const { modes, uv, viewOptions } = panel;
  await modes.pick("fill", "Clip to UV");
  await expect(modes.clipBadge).toBeVisible();
  await modes.select("uv");
  await expect(uv.root).toBeVisible();

  await panel.root.evaluate((element) => element.setAttribute("uv-access", "view"));
  await expect(modes.button("uv")).toHaveCount(0);
  await expect(uv.root).toHaveCount(0);
  await expect(modes.button("paint")).toHaveAttribute("aria-pressed", "true");
  await expect(modes.clipBadge).toBeVisible();
  await viewOptions.apply({ all: true });
  await viewOptions.expectState({ all: true });

  await panel.root.evaluate((element) => element.setAttribute("uv-access", "none"));
  await expect(modes.clipBadge).toHaveCount(0);
  await expect(modes.option("Clip to UV")).toHaveCount(0);
  await expect(viewOptions.trigger).toBeVisible();
  await expect(viewOptions.all).toHaveCount(0);

  await panel.root.evaluate((element) => element.removeAttribute("uv-access"));
  await expect(modes.button("uv")).toBeVisible();
});
