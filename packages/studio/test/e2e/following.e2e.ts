// Import Third-party Dependencies
import type { Browser, Locator } from "@playwright/test";
import type { PixelArtCanvas } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import {
  test,
  expect
} from "./fixtures.ts";
import { registerAccount } from "./support/account.ts";
import { MAP, TEXTURE } from "./support/assets.ts";
import { StudioShell } from "./support/studio.ts";
import { MAP_TAB } from "./support/tabs.ts";

interface DrawingPanel extends HTMLElement {
  canvasManager: PixelArtCanvas | null;
}

async function expectFraming(
  source: Locator,
  target: Locator
) {
  await expect(source).toHaveAttribute("data-ready", "");
  await expect(target).toHaveAttribute("data-ready", "");
  const framing = await source.evaluate((panel: DrawingPanel) => {
    const canvas = panel.canvasManager;
    if (canvas === null) {
      throw new Error("Missing texture canvas");
    }
    canvas.framing = {
      center: { x: 7, y: 9 },
      zoom: 8
    };

    return canvas.framing;
  });
  function check() {
    return expect.poll(() => target.evaluate(
      (panel: DrawingPanel) => panel.canvasManager?.framing
    )).toEqual(framing);
  }
  await check();

  return check;
}

async function watchPeer(
  studio: StudioShell,
  account: string,
  browser: Browser
) {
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

  return { context, other, name, pill };
}

test("watches another person in-eye across their tabs, until Escape", async({
  studio,
  account,
  browser
}) => {
  test.slow();
  const { context, other, name, pill } = await watchPeer(studio, account, browser);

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

  const library = "blocks-panel block-library-viewport .scroller";
  const list = other.frames.only().locator(library);
  const remoteList = studio.frames.only().locator(library);
  await expect(list).toBeVisible();
  await expect(remoteList).toBeVisible();
  await expect.poll(() => list.evaluate((element) => element.scrollHeight - element.clientHeight))
    .toBeGreaterThan(0);
  const top = await list.evaluate((element) => {
    element.scrollTop = 90;

    return element.scrollTop;
  });
  await expect.poll(() => remoteList.evaluate((element) => element.scrollTop)).toBe(top);
  await expectFraming(
    other.frames.only().locator("texture-editor pixel-draw-panel"),
    studio.frames.only().locator("texture-editor pixel-draw-panel")
  );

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
  await expect(other.page.getByLabel("Watching you")).toBeHidden();
  await context.close();
});

test("follows pixel art framing across a viewport resize", async({
  studio,
  account,
  browser
}) => {
  test.slow();
  const { context, other } = await watchPeer(studio, account, browser);

  await other.assets.open(TEXTURE);
  await other.frames.expectReady(other.frames.only());
  const source = other.frames.only().locator("pixel-draw-panel");
  const target = studio.frames.only().locator("pixel-draw-panel");
  const check = await expectFraming(source, target);
  await studio.page.setViewportSize({ width: 1100, height: 800 });
  await check();
  await source.locator(".canvas-host").hover();
  await other.page.mouse.wheel(0, 500);
  await expect.poll(() => source.evaluate(
    (panel: DrawingPanel) => panel.canvasManager?.framing.zoom
  )).toBeLessThan(8);
  await expect.poll(() => target.evaluate(
    (panel: DrawingPanel) => panel.canvasManager?.framing.zoom
  )).toBeLessThan(8);
  await context.close();
});
