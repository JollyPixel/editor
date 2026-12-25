// Import Internal Dependencies
import { test, expect } from "./fixtures.ts";
import {
  BLACK,
  CLEAR
} from "./support/canvas.ts";

test("fills the clicked area, or every matching pixel once Global", async({ panel }) => {
  const { canvas, colors, modes } = panel;
  await modes.select("fill");
  await canvas.seed(
    { x: 4, y: 10, width: 2, color: "#123456" },
    { x: 60, y: 70, color: "#123456" }
  );

  await canvas.click({ x: 4, y: 10 });
  await canvas.expectPixels([4, 10, BLACK], [5, 10, BLACK], [6, 10, CLEAR], [60, 70, "#123456ff"]);

  await canvas.seed(
    { x: 4, y: 10, color: "#123456" },
    { x: 60, y: 70, color: "#123456" }
  );
  await modes.pick("fill", "Global");
  await colors.assign("secondary", "#ff8800");
  await canvas.click({ x: 4, y: 10 }, "right");
  await canvas.expectPixels([4, 10, "#ff8800ff"], [60, 70, "#ff8800ff"], [5, 10, CLEAR]);
});

test("Clip to UV keeps a fill inside or outside a UV region", async({ panel }) => {
  const { canvas, colors, modes } = panel;
  await modes.select("fill");
  await panel.uv.addRegion({ x: 30, y: 10, width: 4, height: 4 });

  await modes.pick("fill", "Clip to UV");
  await expect(modes.option("Clip to UV")).toHaveAttribute("aria-pressed", "true");
  await expect(modes.clipBadge).toBeVisible();

  await canvas.click({ x: 31, y: 11 });
  await canvas.expectPixels([33, 13, BLACK], [29, 11, CLEAR]);

  await colors.assign("primary", "#654321");
  await canvas.click({ x: 25, y: 5 });
  await canvas.expectPixels([25, 5, "#654321ff"], [34, 12, "#654321ff"], [31, 11, BLACK]);
});

test("a mode flyout closes once the pointer leaves, even after a click", async({ panel, page }) => {
  const { modes } = panel;
  const flyout = modes.flyouts.filter({ has: page.getByRole("button", { name: "Global" }) });

  await page.mouse.move(0, 0);
  await modes.button("fill").hover();
  await expect(flyout).toBeVisible();
  await modes.button("fill").click();
  await page.mouse.move(0, 0);

  await expect(flyout).toBeHidden();
});
