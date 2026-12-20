// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as z from "zod/mini";

// Import Internal Dependencies
import {
  kindOptionSections,
  runtimeOptionPaths
} from "#src/project/node/kindOptionSections.ts";

// CONSTANTS
const kGridSchema = z.strictObject({
  padding: z.optional(z.number().check(
    z.minimum(0),
    z.meta({ title: "Padding (px)" })
  )),
  spacing: z.optional(z.number().check(
    z.minimum(0),
    z.meta({ title: "Spacing (px)" })
  ))
});
const kGridGroup = {
  label: "Grid",
  fields: [
    {
      type: "number",
      path: ["blockset", "grid", "padding"],
      label: "Padding (px)",
      min: 0,
      max: undefined,
      default: undefined
    },
    {
      type: "number",
      path: ["blockset", "grid", "spacing"],
      label: "Spacing (px)",
      min: 0,
      max: undefined,
      default: undefined
    }
  ]
};

describe("kindOptionSections", () => {
  test("is empty when no option has a field to show", () => {
    const blank = kindOptionSections(z.strictObject({}), []);
    const textOnly = kindOptionSections(
      z.strictObject({
        palette: z.optional(z.string())
      }),
      []
    );

    assert.deepEqual(blank, []);
    assert.deepEqual(textOnly, []);
  });

  test("puts each kind's options under a section named after the kind, nested objects in groups", () => {
    const sections = kindOptionSections(
      z.strictObject({
        blockset: z.optional(z.strictObject({
          tileSize: z.optional(z.int().check(
            z.minimum(1),
            z.maximum(64),
            z.meta({ default: 32 })
          )),
          grid: z.optional(kGridSchema)
        })),
        palette: z.optional(z.string()),
        quality: z.optional(z.strictObject({
          bake: z.optional(z.strictObject({
            samples: z.optional(z.number())
          }))
        }))
      }),
      [{ kind: "blockset", label: "Blockset", extension: "blockset" }]
    );

    assert.deepEqual(sections, [
      {
        label: null,
        fields: [],
        groups: [
          {
            path: ["quality"],
            label: "Quality",
            fields: [
              {
                type: "number",
                path: ["quality", "bake", "samples"],
                label: "Bake › Samples",
                min: undefined,
                max: undefined,
                default: undefined
              }
            ]
          }
        ]
      },
      {
        label: "Blockset",
        fields: [
          {
            type: "number",
            path: ["blockset", "tileSize"],
            label: "Tile size",
            min: 1,
            max: 64,
            default: 32
          }
        ],
        groups: [
          {
            ...kGridGroup,
            path: ["blockset", "grid"]
          }
        ]
      }
    ]);
  });

  test("reads a string enum as a choice, with its labels and description", () => {
    const sections = kindOptionSections(
      z.strictObject({
        shading: z.optional(z.enum(["flat", "smooth"]).check(z.meta({
          description: "How faces are lit.",
          default: "flat",
          labels: { smooth: "Smooth normals" }
        })))
      }),
      []
    );

    assert.deepEqual(sections, [
      {
        label: null,
        fields: [
          {
            type: "choice",
            path: ["shading"],
            label: "Shading",
            description: "How faces are lit.",
            options: [
              {
                value: "flat",
                label: "flat"
              },
              {
                value: "smooth",
                label: "Smooth normals"
              }
            ],
            default: "flat"
          }
        ],
        groups: []
      }
    ]);
  });

  test("reads an x and y object with a default as one vector2 field within both axes' bounds", () => {
    const sections = kindOptionSections(
      z.strictObject({
        defaultSize: z.optional(z.object({
          x: z.int().check(z.gt(0), z.lt(200)),
          y: z.number().check(z.maximum(256))
        }).check(z.meta({ default: { x: 32, y: 32 } }))),
        origin: z.optional(z.object({
          x: z.number(),
          y: z.number()
        }))
      }),
      []
    );

    assert.deepEqual(sections, [
      {
        label: null,
        fields: [
          {
            type: "vector2",
            path: ["defaultSize"],
            label: "Default size",
            min: 1,
            max: 199,
            default: { x: 32, y: 32 }
          }
        ],
        groups: [
          {
            path: ["origin"],
            label: "Origin",
            fields: [
              {
                type: "number",
                path: ["origin", "x"],
                label: "X",
                min: undefined,
                max: undefined,
                default: undefined
              },
              {
                type: "number",
                path: ["origin", "y"],
                label: "Y",
                min: undefined,
                max: undefined,
                default: undefined
              }
            ]
          }
        ]
      }
    ]);
  });
});

describe("runtimeOptionPaths", () => {
  test("lists the options marked runtime at any depth, and no other", () => {
    const paths = runtimeOptionPaths(z.strictObject({
      quality: z.optional(z.number().check(z.meta({ runtime: true }))),
      maxFileMb: z.optional(z.number()),
      voxelmap: z.optional(z.strictObject({
        chunkSize: z.optional(z.number()),
        regions: z.optional(z.enum(["off", "xy"]).check(z.meta({ runtime: true }))),
        lighting: z.optional(z.strictObject({
          falloff: z.optional(z.number().check(z.meta({ runtime: true })))
        }))
      }))
    }));

    assert.deepEqual(paths, [
      ["quality"],
      ["voxelmap", "regions"],
      ["voxelmap", "lighting", "falloff"]
    ]);
  });
});
