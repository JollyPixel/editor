// Import Third-party Dependencies
import {
  expect,
  type Locator,
  type Page
} from "@playwright/test";
import {
  hoverAt,
  nextFrames,
  openEditor,
  pressAt,
  reloadEditor,
  type PressModifier
} from "@jolly-pixel/e2e/editor";
import { ArchiveConsole } from "@jolly-pixel/e2e/scenario";
import type {
  ChunkTier,
  SamplePoint
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import type { ChunkMode } from "#src/features/chunks/model/ChunkDrag.ts";
import type { BrushTool } from "#src/state/SculptSettings.ts";
import { ExchangePane } from "./ExchangePane.ts";
import { MaterialsPane } from "./MaterialsPane.ts";
import { PointsOfInterestPane } from "./PointsOfInterestPane.ts";
import { Viewport } from "./viewport.ts";

// CONSTANTS
const kOfflineEditor = {
  maxFps: 30,
  query: {
    offline: "",
    samples: "0",
    render: "on-demand"
  }
};
const kTintMargin = 16;

export type BrushSlider = "size" | "strength" | "terrace-sharpness";
export type BrushNumber = "flatten-height" | "terrace-step";
export type Tint = "red" | "green" | "blue" | "neutral";

export class TerrainPage {
  readonly page: Page;
  readonly viewport: Viewport;
  readonly archives: ArchiveConsole;
  readonly materials: MaterialsPane;
  readonly pointsOfInterest: PointsOfInterestPane;
  readonly exchange: ExchangePane;
  readonly #toolbar: Locator;

  constructor(
    page: Page
  ) {
    this.page = page;
    this.viewport = new Viewport(page);
    this.archives = new ArchiveConsole(page);
    this.materials = new MaterialsPane(page);
    this.pointsOfInterest = new PointsOfInterestPane(page);
    this.exchange = new ExchangePane(page);
    this.#toolbar = page.getByRole("toolbar", { name: "Sculpt" });
  }

  async openOffline(): Promise<void> {
    await openEditor(this.page, kOfflineEditor);
  }

  async reload(): Promise<void> {
    await reloadEditor(this.page);
  }

  tool(
    name: string
  ): Locator {
    return this.#toolbar.locator(`jolly-tool-button[data-tool="${name}"]`);
  }

  async useTool(
    tool: BrushTool
  ): Promise<void> {
    await this.tool(tool).click();
  }

  async useChunkMode(
    mode: ChunkMode
  ): Promise<void> {
    await this.tool(`chunks-${mode}`).click();
  }

  async useChunkTier(
    tier: ChunkTier
  ): Promise<void> {
    await this.tool(`chunks-tier-${tier}`).click();
  }

  async slide(
    slider: BrushSlider,
    value: number
  ): Promise<void> {
    const button = this.tool(slider);
    await button.hover();
    await button.getByRole("slider").fill(String(value));
  }

  async enter(
    field: BrushNumber,
    value: number
  ): Promise<void> {
    const button = this.tool(field);
    await button.hover();
    const input = button.getByRole("textbox");
    await input.fill(String(value));
    await input.press("Enter");
  }

  async undo(): Promise<void> {
    await this.tool("undo").click();
  }

  async shortcut(
    keys: string
  ): Promise<void> {
    await this.viewport.canvas.focus();
    await this.page.keyboard.press(keys);
    await nextFrames(this.page);
  }

  async click(
    point: SamplePoint,
    ...modifiers: PressModifier[]
  ): Promise<void> {
    await pressAt(this.page, [await this.#clientPoint(point)], {
      target: this.viewport.canvas,
      modifiers
    });
  }

  async drag(
    from: SamplePoint,
    to: SamplePoint
  ): Promise<void> {
    await pressAt(
      this.page,
      [
        await this.#clientPoint(from),
        await this.#clientPoint(to)
      ],
      { target: this.viewport.canvas }
    );
  }

  async hold(
    point: SamplePoint,
    until: () => Promise<void>,
    height?: number
  ): Promise<void> {
    const client = await this.viewport.screenPoint({
      ...point,
      y: height ?? await this.heightAt(point)
    });
    await hoverAt(this.page, client, this.viewport.canvas);
    await nextFrames(this.page);
    await this.page.mouse.down();
    try {
      await until();
    }
    finally {
      await this.page.mouse.up();
      await nextFrames(this.page);
    }
  }

  chunkCount(): Promise<number> {
    return this.page.evaluate(() => {
      const editor = window.terrainEditor;
      if (editor === undefined) {
        throw new Error("The terrain editor is not mounted.");
      }

      return [...editor.document.terrain.chunks()].length;
    });
  }

  heightAt(
    { x, z }: SamplePoint
  ): Promise<number> {
    return this.page.evaluate(([sampleX, sampleZ]) => {
      const editor = window.terrainEditor;
      if (editor === undefined) {
        throw new Error("The terrain editor is not mounted.");
      }

      return editor.scene.terrain.sampleAt(sampleX, sampleZ);
    }, [x, z]);
  }

  async expectHeight(
    point: SamplePoint,
    height: number
  ): Promise<void> {
    await expect.poll(() => this.heightAt(point)).toBeCloseTo(height, 1);
  }

  async tint(
    point: SamplePoint
  ): Promise<Tint> {
    const { red, green, blue } = await this.viewport.pixel({
      ...point,
      y: await this.heightAt(point)
    });
    if (green > red + kTintMargin && green > blue + kTintMargin) {
      return "green";
    }
    if (red > green + kTintMargin && red > blue + kTintMargin) {
      return "red";
    }

    return blue > red + kTintMargin && blue > green + kTintMargin ? "blue" : "neutral";
  }

  async #clientPoint(
    point: SamplePoint
  ) {
    return this.viewport.screenPoint({
      ...point,
      y: await this.heightAt(point)
    });
  }
}
