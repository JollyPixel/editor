// Import Internal Dependencies
import {
  test,
  expect
} from "./fixtures.ts";
import {
  registerAccount,
  uniqueUsername
} from "./support/account.ts";
import {
  MAP,
  MODEL,
  README,
  TEXTURE
} from "./support/assets.ts";
import { README_TAB } from "./support/tabs.ts";

interface CreatedAsset {
  kind: string;
  file: string;
  companions?: Record<string, string>;
  companion?: string;
  editor: string;
}

test("creates an account from the dialog, then signs out", async({ studio }) => {
  const username = uniqueUsername();
  await studio.goto();

  await studio.signIn.register(username);
  await expect(studio.account.root).toContainText(username);

  await studio.account.openSettings(username);
  await studio.settings.signOut();
  await expect(studio.signIn.root).toBeVisible();
});

test("offers a shared offline catalog when the socket closes", async({ studio, page }) => {
  await page.routeWebSocket("**/ws-sync", (socket) => {
    socket.close();
  });
  await registerAccount(page.request);
  await studio.goto();
  await studio.offlineFallback.click();

  await studio.assets.expectSeeded();
  await studio.assets.open(MAP);

  await expect(studio.frames.all).toHaveCount(1);
  await expect(studio.frames.all).toHaveAttribute(
    "src",
    /offline=studio.*target=map-overworld/
  );
});

test("the Details card shows a render of the selected voxel model", async({ studio }) => {
  const { assets } = studio;
  await studio.openOffline();

  await assets.select(MODEL);

  await expect(assets.preview.locator("img")).toBeVisible({ timeout: 20_000 });
  await expect(assets.preview).toContainText(/\b256 × \d+|\d+ × 256\b/);
});

test("home presents the README, creates one when deleted, and edits it live", async({ studio, page }) => {
  const { assets, home, tabs } = studio;
  await studio.openOffline();
  await expect(home.readme.getByRole("heading", { name: "My game" })).toBeVisible();

  await assets.select(README);
  await assets.action("Delete").click();
  await assets.deleteDialog.deleteButton.click();
  await home.readmeButton("Create README.md").click();
  await expect(tabs.tab(README_TAB)).toHaveAttribute("aria-selected", "true");
  const preview = studio.frames.only().locator("jolly-markdown");
  await expect(preview.getByRole("heading", { name: "Project" })).toBeVisible({
    timeout: 30_000
  });

  await tabs.home.click();
  await expect(home.readme.getByRole("heading", { name: "Project" })).toBeVisible();
  await home.readmeButton("Edit README.md").click();
  await expect(home.readme.getByRole("toolbar", { name: "Formatting" })).toBeVisible();
  await home.readme.getByRole("heading", { name: "Project" }).click();
  await page.keyboard.press("End");
  await page.keyboard.type(" Alpha");
  await home.readmeButton("Done editing").click();
  await expect(home.readme.getByRole("heading", { name: "Project Alpha" })).toBeVisible();

  await home.readmeButton("Open README.md in the script editor").click();
  await expect(tabs.tab(README_TAB)).toHaveAttribute("aria-selected", "true");
  await expect(preview.getByRole("heading", { name: "Project Alpha" })).toBeVisible();
});

test("creates a map, a model, a texture and a scene from the tree and opens each", async({ studio }) => {
  test.slow();
  const { assets } = studio;
  await studio.openOffline();
  const created: CreatedAsset[] = [
    {
      kind: "Voxel map",
      file: "New voxel map.voxelmap.json",
      companions: { Blockset: "maps/overworld.blockset.json" },
      editor: "voxel-map"
    },
    {
      kind: "Voxel model",
      file: "New voxel model.voxelmodel.json",
      companions: {},
      companion: "New voxel model.pixelart",
      editor: "voxel-model"
    },
    {
      kind: "Pixel art",
      file: "New pixel art.pixelart",
      editor: "pixel-art"
    },
    {
      kind: "Scene",
      file: "New scene.scene.json",
      editor: "scene"
    }
  ];

  for (const asset of created) {
    await assets.createAsset(asset.kind);
    await expect(assets.renameField).toHaveValue(asset.file);
    await assets.renameField.press("Enter");
    if (asset.companions !== undefined) {
      await assets.confirmCompanions(`New ${asset.kind.toLowerCase()}`, asset.companions);
    }

    if (asset.companion !== undefined) {
      await expect(assets.row(asset.companion)).toBeVisible();
    }

    await assets.expectCreated(asset.file);
    await assets.open(asset.file);
    await studio.frames.expectReady(studio.frames.locate(asset.editor));
    await studio.tabs.home.click();
  }
  await expect(assets.row("New voxel map.blockset.json")).toHaveCount(0);
});

test("one console themes every editor and runs the active one's commands", async({ studio, commands }) => {
  test.slow();
  const lastEntry = commands.log.locator(".entry").last();
  await studio.openOffline();
  await studio.assets.open(TEXTURE);
  const texture = studio.frames.only();
  await studio.frames.expectReady(texture);
  await texture.locator("pixel-draw-panel")
    .getByRole("button")
    .first()
    .focus();

  await commands.open();
  await commands.submit("theme light");
  await commands.close();
  await expect(studio.theme).toHaveAttribute("theme", "light");
  await expect(texture.locator("jolly-scope").first()).toHaveAttribute("theme", "light");

  await studio.openFromHome(MAP);
  const map = studio.frames.locate("voxel-map");
  await studio.frames.expectReady(map);
  await expect(map.locator("jolly-scope").first()).toHaveAttribute("theme", "light");
  await commands.submit("brush.size 3");
  await expect(lastEntry).toHaveText("3");
  await commands.close();

  await studio.tabs.home.click();
  await commands.submit("/help brush");
  await expect(lastEntry).toContainText("Nothing is registered as \"brush\"");
});
