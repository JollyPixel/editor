// Import Third-party Dependencies
import * as z from "zod";

// Import Internal Dependencies
import { JsonFile } from "../../common/JsonFile.ts";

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
  #file: JsonFile<z.infer<typeof kBoundsFileSchema>>;
  #bounds: WindowRectangle | null = null;

  constructor(
    path: string
  ) {
    this.#file = new JsonFile(path, kBoundsFileSchema);
  }

  async load(): Promise<void> {
    try {
      this.#bounds = (await this.#file.read())?.bounds ?? null;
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
    await this.#file.write({
      version: 1,
      bounds: this.#bounds
    });
  }
}
