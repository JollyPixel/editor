// Import Internal Dependencies
import {
  test,
  expect
} from "./fixtures.ts";
import { registerAccount } from "./support/account.ts";
import { MAP } from "./support/assets.ts";
import { StudioShell } from "./support/studio.ts";
import { MAP_TAB } from "./support/tabs.ts";

test("watches another person in-eye across their tabs, until Escape", async({
  studio,
  account,
  browser
}) => {
  test.slow();
  const context = await browser.newContext();
  const page = await context.newPage();
  const name = await registerAccount(page.request);
  const other = new StudioShell(page);
  await other.open();
  await studio.open();
  await expect(studio.roster.row(new RegExp(account))).toBeVisible();

  await studio.roster.choose(new RegExp(name), "In-eye");
  const pill = studio.page.getByRole("status").filter({ hasText: "Watching" });
  await expect(pill).toContainText(`Watching ${name}`);
  await expect(pill).toContainText("on Home");
  await expect(page.getByLabel("Watching you")).toBeVisible();

  await other.assets.open(MAP);
  await expect(studio.tabs.tab(MAP_TAB)).toHaveAttribute("aria-selected", "true");
  await studio.frames.expectReady(studio.frames.only());
  await expect(pill).not.toContainText("on Home");
  await expect(studio.page.locator("#editor-frames")).toHaveAttribute("inert");
  await expect(pill).not.toContainText("not synced");

  const theirCanvas = other.frames.only().locator("canvas");
  await theirCanvas.first().hover({
    position: { x: 240, y: 200 }
  });
  await expect(studio.frames.only().locator("[data-peer-pointer]")).toContainText(name);

  await other.tabs.home.click();
  await expect(studio.tabs.home).toHaveAttribute("aria-selected", "true");
  await expect(studio.page.locator("#editor-frames")).not.toHaveAttribute("inert");

  await studio.roster.choose(new RegExp(name), "Opened editors…");
  await expect(studio.roster.openedEditors.getByRole("listitem")).toHaveText(/overworld/);
  await expect(pill).toBeVisible();

  await studio.page.keyboard.press("Escape");
  await expect(pill).toBeHidden();
  await expect(studio.page.locator("#editor-frames")).not.toHaveAttribute("inert");
  await expect(studio.tabs.tab(MAP_TAB)).toBeHidden();
  await expect(page.getByLabel("Watching you")).toBeHidden();
  await context.close();
});
