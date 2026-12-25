// Import Third-party Dependencies
import { measureHeight } from "@jolly-pixel/e2e";

// Import Internal Dependencies
import { test, expect } from "./fixtures.ts";
import type { PixelDrawPanel } from "../../src/index.ts";

test("addTexture can leave the active texture, and texture-change reports its source", async({ panel }) => {
  const { activeTextureId, textureIds } = await panel.textures.activeState();
  const sources = await panel.root.evaluateHandle((element: PixelDrawPanel) => {
    const collected: string[] = [];
    element.addEventListener("texture-change", (event) => {
      collected.push(event.detail.source);
    });
    element.addTexture(
      { id: "background", name: "Background" },
      { activate: false }
    );

    return collected;
  });
  expect(await panel.textures.activeState()).toMatchObject({
    activeTextureId,
    textureIds: [...textureIds, "background"]
  });
  expect(await sources.jsonValue()).toEqual([]);

  await panel.root.evaluate((element: PixelDrawPanel) => {
    element.activeTextureId = "background";
  });
  await panel.textures.tabs.first().click();
  await expect.poll(() => sources.jsonValue()).toEqual(["api", "user"]);
});

test("tabs and their add button only raise request events, even for a disabled texture", async({ panel }) => {
  const { strip, tabs } = panel.textures;
  await expect(strip).toHaveCount(0);
  const requests = await panel.root.evaluateHandle((element: PixelDrawPanel) => {
    const collected: (string | null)[] = [];
    element.textureTabs = "always";
    element.texturesAddable = true;
    element.texturesEditable = true;
    element.addEventListener("texture-create-request", () => {
      collected.push("create");
    });
    element.addEventListener("texture-edit-request", (event) => {
      collected.push(event.detail.id);
    });

    return collected;
  });
  const before = await panel.textures.activeState();
  await expect(tabs).toHaveCount(1);
  await panel.root.getByRole("button", { name: "Add texture" }).click();
  await tabs.dblclick();
  await expect.poll(() => requests.jsonValue()).toEqual(["create", before.activeTextureId]);
  expect(await panel.textures.activeState()).toMatchObject({
    activeTextureId: before.activeTextureId,
    textureIds: before.textureIds
  });

  await panel.root.evaluate((element: PixelDrawPanel) => {
    element.addTexture({
      id: "unlinked",
      name: "Unlinked",
      disabled: true
    });
    element.activeTextureId = "unlinked";
  });
  await expect(tabs.last()).toBeDisabled();
  await tabs.last().dblclick({ force: true });
  await expect.poll(async() => (await requests.jsonValue()).at(-1)).toBe("unlinked");
  expect((await panel.textures.activeState()).activeTextureId).toBe(before.activeTextureId);
});

test("the rail toggle turns the strip into a line that names a texture on hover", async({ panel }) => {
  const { strip, tabs } = panel.textures;
  const toggle = panel.root.getByRole("button", { name: "Line texture tabs" });
  await expect(toggle).toHaveCount(0);
  const changes = await panel.root.evaluateHandle((element: PixelDrawPanel) => {
    const collected: boolean[] = [];
    element.addEventListener("texture-tabs-line-change", (event) => {
      collected.push(event.detail);
    });
    element.texturesAddable = true;
    element.addTexture(
      { id: "trim", name: "Trim" },
      { activate: false }
    );

    return collected;
  });

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(strip).toHaveAttribute("variant", "line");
  await expect(panel.root.getByRole("button", { name: "Add texture" })).toHaveCount(0);
  expect(await measureHeight(tabs.last())).toBeLessThanOrEqual(8);
  await tabs.last().hover();
  await expect(strip.locator("[part=tip]").nth(1)).toBeVisible();

  await toggle.click();
  await expect(strip).toHaveAttribute("variant", "default");
  expect(await changes.jsonValue()).toEqual([true, false]);
});
