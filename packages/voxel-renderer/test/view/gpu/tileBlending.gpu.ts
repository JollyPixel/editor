// Import Node.js Dependencies
import { it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { withProbe } from "../../helpers/gpu/probePage.ts";
import type {
  BlendProbe,
  BlendProbeOptions
} from "./fixtures/tileBlending.ts";

// CONSTANTS
const kHalfPixels = 16;
const kShadedRatio = 0.95;

type Colour = "red" | "blue" | "other";

interface Half {
  colours: Colour[];
  shaded: Colour[];
}

function readHalves(
  { width, pixels }: BlendProbe
): Half[] {
  const halves = Array.from({ length: width / kHalfPixels }, () => {
    return { colours: new Set<Colour>(), shaded: new Set<Colour>() };
  });
  const brightest = [0, 2].map((channel) => Math.max(
    ...pixels.filter((_, index) => index % 4 === channel)
  ));
  for (let index = 0; index < pixels.length; index += 4) {
    const { colours, shaded } = halves[Math.floor(((index / 4) % width) / kHalfPixels)];
    const [red, , blue] = pixels.slice(index, index + 3);
    const isRed = red > 40 && blue < 10;
    if (!isRed && (blue <= 40 || red >= 10)) {
      colours.add("other");
      continue;
    }
    const colour = isRed ? "red" : "blue";
    colours.add(colour);
    if ((isRed ? red / brightest[0] : blue / brightest[1]) < kShadedRatio) {
      shaded.add(colour);
    }
  }

  return halves.map(({ colours, shaded }) => {
    return { colours: [...colours].sort(), shaded: [...shaded].sort() };
  });
}

it("blends tiles of different groups texel by texel on the GPU", {
  timeout: 300_000
}, () => withProbe<BlendProbeOptions, BlendProbe>(
  new URL("./fixtures/tileBlending.ts", import.meta.url),
  async(render) => {
    const blended = readHalves(await render({
      groups: ["grass", "dirt"],
      blendGroups: [
        { id: "grass", width: 3 },
        { id: "dirt", width: 3, pattern: "bayer" }
      ]
    }));
    assert.deepEqual(
      blended.map(({ colours }) => colours),
      [["red"], ["red"], ["red"], ["blue", "red"], ["blue", "red"], ["blue"], ["blue"], ["blue"]],
      "both tiles mix texels beside their border and keep their inner half"
    );
    assert.deepEqual(
      [0, 1, 6, 7].flatMap((half) => blended[half].shaded),
      [],
      "texels away from a border keep their colour"
    );
    assert.ok(
      blended.slice(2, 6).some(({ shaded }) => shaded.includes("blue")),
      "the upper tile of an equal edge is outlined"
    );

    const covered = readHalves(await render({
      groups: ["grass", "dirt"],
      blendGroups: [
        { id: "grass", width: 3, priority: 1 },
        { id: "dirt", width: 3 }
      ]
    }));
    assert.deepEqual(
      covered.slice(2, 6),
      [
        { colours: ["red"], shaded: [] },
        { colours: ["red"], shaded: [] },
        { colours: ["blue", "red"], shaded: ["blue", "red"] },
        { colours: ["blue"], shaded: [] }
      ],
      "the covering tile spills over its edge, outlined, and shades the covered one"
    );

    const grouped = readHalves(await render({
      groups: ["ground", "ground"],
      blendGroups: [{ id: "ground" }]
    }));
    assert.deepEqual(
      grouped.map(({ colours }) => colours),
      [["red"], ["red"], ["red"], ["red"], ["blue"], ["blue"], ["blue"], ["blue"]],
      "tiles of one group never mix"
    );
  }
));
