// Import Node.js Dependencies
import fs from "node:fs/promises";

// Import Third-party Dependencies
import { TaskChain } from "@jolly-pixel/utils";
import { writeFileAtomic } from "@openally/atomic-fs";
import * as z from "zod";

// CONSTANTS
const kRectangleSchema = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number().positive(),
  height: z.number().positive()
});
const kBoundsFileSchema = z.object({
  version: z.literal(1),
  bounds: kRectangleSchema
});
const kTitleBarDepth = 8;

export type WindowRectangle = z.infer<typeof kRectangleSchema>;

export class EditorWindowBounds {
  #file: string;
  #bounds: WindowRectangle | null = null;
  #saves = new TaskChain();

  constructor(
    file: string
  ) {
    this.#file = file;
  }

  async load(): Promise<void> {
    try {
      const text = await fs.readFile(this.#file, "utf8");
      this.#bounds = kBoundsFileSchema.parse(JSON.parse(text)).bounds;
    }
    catch {
      this.#bounds = null;
    }
  }

  placement(
    workAreas: readonly WindowRectangle[]
  ): Partial<WindowRectangle> {
    if (this.#bounds === null) {
      return {};
    }

    const { x, y, width, height } = this.#bounds;
    const grip = {
      x: x + Math.floor(width / 2),
      y: y + kTitleBarDepth
    };
    const reachable = workAreas.some((area) => grip.x >= area.x &&
      grip.x < area.x + area.width &&
      grip.y >= area.y &&
      grip.y < area.y + area.height);

    return reachable ?
      {
        x,
        y,
        width,
        height
      } :
      {
        width,
        height
      };
  }

  async remember(
    bounds: WindowRectangle
  ): Promise<void> {
    this.#bounds = {
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height
    };
    const text = `${JSON.stringify({
      version: 1,
      bounds: this.#bounds
    }, null, 2)}\n`;
    await this.#saves.run(() => writeFileAtomic(this.#file, text, {
      mkdir: true
    }));
  }
}
