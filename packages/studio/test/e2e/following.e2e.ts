// Import Third-party Dependencies
import { measureBox } from "@jolly-pixel/e2e";
import type { Browser } from "@playwright/test";

// Import Internal Dependencies
import {
  test,
  expect
} from "./fixtures.ts";
import { registerAccount } from "./support/account.ts";
import {
  MAP,
  README,
  TEXTURE
} from "./support/assets.ts";
import { StudioShell } from "./support/studio.ts";
import {
  MAP_TAB,
  README_TAB,
  TEXTURE_TAB
} from "./support/tabs.ts";

// CONSTANTS
const kShortViewport = {
  width: 1280,
  height: 420
};

interface FramedPanel extends HTMLElement {
  canvasManager?: {
    framing: {
      zoom: number;
    };
  } | null;
}

function shownZoom(
  studio: StudioShell
): Promise<number> {
  return studio.frames.only().locator("pixel-draw-panel").evaluate(
    (panel: FramedPanel) => panel.canvasManager?.framing.zoom ?? 0
  );
}

interface ReadArticle extends HTMLElement {
  articleScroll: {
    block: number;
    offset: number;
  };
}

function readingBlock(
  studio: StudioShell
): Promise<number> {
  return studio.frames.only().locator("jolly-markdown").evaluate(
    (view: ReadArticle) => view.articleScroll.block
  );
}

interface OtherPerson extends AsyncDisposable {
  name: string;
  studio: StudioShell;
}

async function otherPerson(
  browser: Browser
): Promise<OtherPerson> {
  const context = await browser.newContext();
  const page = await context.newPage();
  const name = await registerAccount(page.request);
  const studio = new StudioShell(page);
  await studio.open();

  return {
    name,
    studio,
    [Symbol.asyncDispose]: () => context.close()
  };
}

test.describe.configure({ mode: "default" });

test("lists the editors another person has open, then joins the one they are in", async({
  studio,
  account,
  browser
}) => {
  test.slow();
  await using other = await otherPerson(browser);
  await other.studio.assets.open(MAP);
  await other.studio.frames.expectReady(other.studio.frames.only());

  await studio.open();
  await expect(studio.roster.row(new RegExp(account))).toBeVisible();
  await studio.roster.choose(new RegExp(other.name), "Opened editors…");
  const editor = studio.roster.openedEditors.getByRole("listitem");
  await expect(editor).toHaveText(/overworld\s*Editing/);
  const popover = await measureBox(studio.roster.openedEditors);
  const row = await measureBox(studio.roster.row(new RegExp(other.name)));
  expect(popover.x + popover.width).toBeLessThanOrEqual(row.x);
  expect(popover.y).toBeCloseTo(row.y, 0);

  await editor.hover();
  await editor.getByRole("button", { name: "Join" }).click();

  await expect(studio.tabs.tab(MAP_TAB)).toHaveAttribute("aria-selected", "true");
  await studio.frames.expectReady(studio.frames.only());
});

test("watches another person in-eye across their tabs, until Escape", async({
  studio,
  account,
  browser
}) => {
  test.slow();
  await using other = await otherPerson(browser);
  await studio.open();
  await expect(studio.roster.row(new RegExp(account))).toBeVisible();

  await studio.roster.choose(new RegExp(other.name), "In-eye");
  const pill = studio.page.getByRole("status").filter({ hasText: "Watching" });
  await expect(pill).toContainText(`Watching ${other.name}`);
  await expect(pill).toContainText("on Home");
  await expect(other.studio.page.getByLabel("Watching you")).toBeVisible();

  await other.studio.assets.open(MAP);
  await expect(studio.tabs.tab(MAP_TAB)).toHaveAttribute("aria-selected", "true");
  await studio.frames.expectReady(studio.frames.only());
  await expect(pill).not.toContainText("on Home");
  await expect(studio.page.locator("#editor-frames")).toHaveAttribute("inert");
  await expect(pill).not.toContainText("not synced");

  const theirCanvas = other.studio.frames.only().locator("canvas");
  await theirCanvas.first().hover({
    position: { x: 240, y: 200 }
  });
  await expect(studio.frames.only().locator("[data-peer-pointer]")).toContainText(other.name);

  await other.studio.tabs.home.click();
  await expect(studio.tabs.home).toHaveAttribute("aria-selected", "true");
  await expect(studio.page.locator("#editor-frames")).not.toHaveAttribute("inert");

  await studio.roster.choose(new RegExp(other.name), "Opened editors…");
  await expect(studio.roster.openedEditors.getByRole("listitem")).toHaveText(/overworld/);
  await expect(pill).toBeVisible();

  await studio.page.keyboard.press("Escape");
  await expect(pill).toBeHidden();
  await expect(studio.page.locator("#editor-frames")).not.toHaveAttribute("inert");
  await expect(studio.tabs.tab(MAP_TAB)).toBeHidden();
  await expect(other.studio.page.getByLabel("Watching you")).toBeHidden();
});

test("starts in-eye from a person's avatar in an editor", async({
  studio,
  account,
  browser
}) => {
  test.slow();
  await using other = await otherPerson(browser);
  await other.studio.assets.open(MAP);
  await other.studio.frames.expectReady(other.studio.frames.only());

  await studio.open();
  await expect(studio.roster.row(new RegExp(account))).toBeVisible();
  await studio.assets.open(MAP);
  const frame = studio.frames.only();
  await studio.frames.expectReady(frame);

  await frame.getByRole("button", { name: `Select ${other.name}` }).click({
    button: "right"
  });
  await frame.getByRole("menuitem", { name: "In-eye" }).click();

  const pill = studio.page.getByRole("status").filter({ hasText: "Watching" });
  await expect(pill).toContainText(`Watching ${other.name}`);
  await expect(frame.locator("html")).toHaveAttribute("data-following");
});

test("in-eye keeps the zoom of the person watched in the pixel-art editor", async({
  studio,
  account,
  browser
}) => {
  test.slow();
  await using other = await otherPerson(browser);
  await other.studio.assets.open(TEXTURE);
  await other.studio.frames.expectReady(other.studio.frames.only());

  await studio.open();
  await expect(studio.roster.row(new RegExp(account))).toBeVisible();
  await studio.roster.choose(new RegExp(other.name), "In-eye");
  await expect(studio.tabs.tab(TEXTURE_TAB)).toHaveAttribute("aria-selected", "true");
  await studio.frames.expectReady(studio.frames.only());
  const pill = studio.page.getByRole("status").filter({ hasText: "Watching" });
  await expect(pill).not.toContainText("not synced");
  const fitted = await shownZoom(other.studio);

  const theirCanvas = other.studio.frames.only().locator("pixel-draw-panel canvas");
  await theirCanvas.first().hover();
  await other.studio.page.mouse.wheel(0, 300);
  await expect.poll(() => shownZoom(other.studio)).not.toBe(fitted);
  const theirs = await shownZoom(other.studio);

  await expect.poll(() => shownZoom(studio)).toBe(theirs);
});

test("watches through a person who watches someone else, until that someone stops it", async({
  studio,
  account,
  browser
}) => {
  test.slow();
  await using driver = await otherPerson(browser);
  await using relay = await otherPerson(browser);
  await studio.open();
  await expect(studio.roster.row(new RegExp(account))).toBeVisible();
  await driver.studio.assets.open(MAP);
  await driver.studio.frames.expectReady(driver.studio.frames.only());

  await relay.studio.roster.choose(new RegExp(driver.name), "In-eye");
  await expect(relay.studio.tabs.tab(MAP_TAB)).toHaveAttribute("aria-selected", "true");
  await studio.roster.choose(new RegExp(relay.name), "In-eye");
  const pill = studio.page.getByRole("status").filter({
    hasText: `Watching ${relay.name}`
  });
  await expect(pill).toContainText(`Watching ${relay.name} → ${driver.name}`);
  await expect(studio.tabs.tab(MAP_TAB)).toHaveAttribute("aria-selected", "true");

  const watchers = driver.studio.page.getByLabel("Watching you");
  await expect(watchers.getByRole("button")).toHaveCount(2);
  await watchers.getByRole("button", { name: `Select ${account}` }).click();
  await driver.studio.page.getByRole("menuitem", {
    name: `Stop ${account} from watching`
  }).click();

  await expect(pill).toBeHidden();
  await expect(
    studio.page.getByRole("status").filter({ hasText: "stopped you from watching" })
  ).toContainText(driver.name);
  await expect(studio.page.locator("#editor-frames")).not.toHaveAttribute("inert");
  await expect(watchers.getByRole("button")).toHaveCount(1);
  await expect(relay.studio.page.getByRole("status").filter({ hasText: "Watching" })).toBeVisible();
});

test("in-eye follows the view and the scroll of a Markdown file", async({
  studio,
  account,
  browser
}) => {
  test.slow();
  await using other = await otherPerson(browser);
  await other.studio.page.setViewportSize(kShortViewport);
  await other.studio.assets.open(README);
  const theirs = other.studio.frames.only();
  await other.studio.frames.expectReady(theirs);

  await studio.page.setViewportSize(kShortViewport);
  await studio.open();
  await expect(studio.roster.row(new RegExp(account))).toBeVisible();
  await studio.roster.choose(new RegExp(other.name), "In-eye");
  await expect(studio.tabs.tab(README_TAB)).toHaveAttribute("aria-selected", "true");
  const mine = studio.frames.only();
  await studio.frames.expectReady(mine);
  await expect(mine.locator("jolly-markdown")).toBeVisible();
  await expect(mine.locator("jolly-script-code")).toBeHidden();

  await theirs.locator("jolly-markdown").evaluate(
    (view) => view.scrollTo(0, view.scrollHeight)
  );
  const theirBlock = await readingBlock(other.studio);
  expect(theirBlock).toBeGreaterThan(0);
  await expect.poll(() => readingBlock(studio)).toBe(theirBlock);

  await theirs.getByRole("radio", { name: "Source" }).click();
  await expect(mine.locator("jolly-script-code")).toBeVisible();

  await studio.page.keyboard.press("Escape");
  await expect(mine.locator("jolly-script-code")).toBeHidden();
});
