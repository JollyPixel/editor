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
const kBoundsFileSchema = z.union([
  z.object({
    version: z.literal(2),
    last: kRectangleSchema,
    windows: z.record(z.string(), kRectangleSchema)
  }),
  z.object({
    version: z.literal(1),
    bounds: kRectangleSchema
  }).transform(({ bounds }) => {
    return {
      version: 2 as const,
      last: bounds,
      windows: {}
    };
  })
]);
const kTitleBarDepth = 8;
const kRememberedWindows = 64;

export type WindowRectangle = z.infer<typeof kRectangleSchema>;

export class EditorWindowBounds {
  #file: JsonFile<z.output<typeof kBoundsFileSchema>>;
  #last: WindowRectangle | null = null;
  #windows = new Map<string, WindowRectangle>();

  constructor(
    path: string
  ) {
    this.#file = new JsonFile(path, kBoundsFileSchema);
  }

  async load(): Promise<void> {
    try {
      const saved = await this.#file.read();
      this.#last = saved?.last ?? null;
      this.#windows = new Map(Object.entries(saved?.windows ?? {}));
    }
    catch {
      this.#last = null;
      this.#windows.clear();
    }
  }

  placement(
    workAreas: readonly WindowRectangle[],
    name: string
  ): Partial<WindowRectangle> {
    const bounds = this.#windows.get(name) ?? this.#last;
    if (bounds === null) {
      return {};
    }

    const { x, y, width, height } = bounds;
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
    bounds: WindowRectangle,
    name: string
  ): Promise<void> {
    const last = {
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height
    };
    this.#last = last;
    this.#windows.delete(name);
    this.#windows.set(name, last);
    if (this.#windows.size > kRememberedWindows) {
      const [oldest] = this.#windows.keys();
      this.#windows.delete(oldest);
    }
    await this.#file.write({
      version: 2,
      last,
      windows: Object.fromEntries(this.#windows)
    });
  }
}
