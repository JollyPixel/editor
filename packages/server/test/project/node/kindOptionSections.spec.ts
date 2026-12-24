// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as z from "zod/mini";

// Import Internal Dependencies
import type { KindOptionField } from "#src/project/KindOptions.ts";
import {
  kindOptionSections,
  runtimeOptionPaths
} from "#src/project/node/kindOptionSections.ts";

function numberField(
  path: string[],
  label: string,
  bounds: Partial<Record<"min" | "max" | "default", number>> = {}
): KindOptionField {
  return {
    type: "number",
    path,
    label,
    min: undefined,
    max: undefined,
    default: undefined,
    ...bounds
  };
}

describe("kindOptionSections", () => {
  test("is empty when no option has a field to show", () => {
    for (const schema of [
      z.strictObject({}),
      z.strictObject({ palette: z.optional(z.string()) })
    ]) {
      assert.deepEqual(kindOptionSections(schema, []), []);
    }
  });

  test("puts each kind's options under a section named after the kind, nested objects in groups", () => {
    const sections = kindOptionSections(z.strictObject({
      blockset: z.optional(z.strictObject({
        tileSize: z.optional(z.int().check(
          z.minimum(1),
          z.maximum(64),
          z.meta({ default: 32 })
        )),
        grid: z.optional(z.strictObject({
          padding: z.optional(z.number().check(z.minimum(0), z.meta({ title: "Padding (px)" })))
        }))
      })),
      palette: z.optional(z.string()),
      quality: z.optional(z.strictObject({
        bake: z.optional(z.strictObject({
          samples: z.optional(z.number())
        }))
      }))
    }), [
      { kind: "blockset", label: "Blockset", extension: "blockset" }
    ]);

    assert.deepEqual(sections, [
      {
        label: null,
        fields: [],
        groups: [
          {
            path: ["quality"],
            label: "Quality",
            fields: [numberField(["quality", "bake", "samples"], "Bake › Samples")]
          }
        ]
      },
      {
        label: "Blockset",
        fields: [
          numberField(["blockset", "tileSize"], "Tile size", { min: 1, max: 64, default: 32 })
        ],
        groups: [
          {
            path: ["blockset", "grid"],
            label: "Grid",
            fields: [numberField(["blockset", "grid", "padding"], "Padding (px)", { min: 0 })]
          }
        ]
      }
    ]);
  });

  test("reads an enum as a choice, and an x and y object with a default as one vector2", () => {
    const [{ fields, groups }] = kindOptionSections(z.strictObject({
      shading: z.optional(z.enum(["flat", "smooth"]).check(z.meta({
        description: "How faces are lit.",
        default: "flat",
        labels: { smooth: "Smooth normals" }
      }))),
      quality: z.optional(z.enum(["low"])),
      defaultSize: z.optional(z.object({
        x: z.int().check(z.gt(0), z.lt(200)),
        y: z.number().check(z.maximum(256))
      }).check(z.meta({ default: { x: 32, y: 32 } }))),
      origin: z.optional(z.object({
        x: z.number(),
        y: z.number()
      }))
    }), []);

    assert.deepEqual(fields, [
      {
        type: "choice",
        path: ["shading"],
        label: "Shading",
        description: "How faces are lit.",
        options: [
          { value: "flat", label: "flat" },
          { value: "smooth", label: "Smooth normals" }
        ],
        default: "flat"
      },
      {
        type: "choice",
        path: ["quality"],
        label: "Quality",
        options: [{ value: "low", label: "low" }],
        default: undefined
      },
      {
        type: "vector2",
        path: ["defaultSize"],
        label: "Default size",
        min: 1,
        max: 199,
        default: { x: 32, y: 32 }
      }
    ]);
    assert.deepEqual(groups, [
      {
        path: ["origin"],
        label: "Origin",
        fields: [numberField(["origin", "x"], "X"), numberField(["origin", "y"], "Y")]
      }
    ]);
  });
});

describe("runtimeOptionPaths", () => {
  test("lists the options marked runtime at any depth, and no other", () => {
    const runtime = z.optional(z.number().check(z.meta({ runtime: true })));

    assert.deepEqual(runtimeOptionPaths(z.strictObject({
      quality: runtime,
      maxFileMb: z.optional(z.number()),
      voxelmap: z.optional(z.strictObject({
        chunkSize: z.optional(z.number()),
        regions: runtime,
        lighting: z.optional(z.strictObject({
          falloff: runtime
        }))
      }))
    })), [
      ["quality"],
      ["voxelmap", "regions"],
      ["voxelmap", "lighting", "falloff"]
    ]);
  });
});
