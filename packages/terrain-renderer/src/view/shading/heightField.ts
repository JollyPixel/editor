// Import Third-party Dependencies
import type * as THREE from "three";
import type {
  Node,
  TextureNode
} from "three/webgpu";
import {
  clamp,
  exp2,
  float,
  floor,
  Fn,
  fract,
  If,
  int,
  ivec2,
  length,
  mix,
  select,
  texture,
  textureLoad,
  vec2
} from "three/tsl";

// Import Internal Dependencies
import { CHUNK_SAMPLES } from "../../terrain/grid/ChunkCoord.ts";
import {
  OVERVIEW_SAMPLES,
  OVERVIEW_SPACING
} from "../../terrain/grid/overviewGrid.ts";
import type { ChunkTier } from "../../terrain/grid/ChunkGrid.ts";
import { LEAF_SPACING } from "../lod/LodRanges.ts";
import {
  APRON_MARGIN,
  apronSize
} from "../textures/heightApron.ts";
import { holePyramidSize } from "../textures/holePyramid.ts";
import {
  LOOKUP_SIZE,
  OVERVIEW_TEXTURE_SIZE,
  HIGHLIGHT_FLAG,
  TIER_LAYER_STRIDE
} from "../textures/ChunkTextureStore.ts";
import type {
  RefinedTier,
  TierArrays
} from "../textures/TierArrays.ts";

// CONSTANTS
const kFarDistance = 1e9;
const kNeighbourOffsets = [
  [-1, 0],
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1]
] as const;

type BoolNode = Node<"bool">;
type FloatNode = Node<"float">;
type IntNode = Node<"int">;
type Vec2Node = Node<"vec2">;
type Vec4Node = Node<"vec4">;
type TierTextureNodes = Readonly<Record<ChunkTier, TextureNode<"vec4">>>;

export interface HeightFieldTextures {
  heights: THREE.DataArrayTexture;
  holes: THREE.DataArrayTexture;
  refined: Readonly<Record<RefinedTier, TierArrays>>;
  lookup: THREE.DataTexture;
  fades: THREE.DataTexture;
  overview: THREE.DataArrayTexture;
}

export interface ChunkEntry {
  known: BoolNode;
  highlighted: BoolNode;
  loaded: BoolNode;
  layer: IntNode;
  tier: FloatNode;
  tierLayer: IntNode;
}

interface ChunkNeighbourhood {
  own: ChunkEntry;
  left: ChunkEntry;
  below: ChunkEntry;
  corner: ChunkEntry;
}

export interface HeightField {
  chunkEntry(chunk: Vec2Node): ChunkEntry;
  chunkKnown(chunk: Vec2Node): BoolNode;
  heightAt(target: Vec2Node): FloatNode;
  levelSurface(sample: Vec2Node, level: FloatNode): FloatNode;
  overviewSlope(sample: Vec2Node): Vec2Node;
  loadHeight(
    tier: FloatNode,
    layer: IntNode,
    texel: Vec2Node
  ): FloatNode;
  loadHole(
    tier: FloatNode,
    layer: IntNode,
    texel: Vec2Node
  ): FloatNode;
  refinedArrays(tier: RefinedTier, arrays: TierArrays): void;
}

export function createHeightField(
  textures: HeightFieldTextures
): HeightField {
  const heightNodes: TierTextureNodes = {
    1: texture(textures.heights),
    2: texture(textures.refined[2].heights),
    4: texture(textures.refined[4].heights)
  };
  const holeNodes: TierTextureNodes = {
    1: texture(textures.holes),
    2: texture(textures.refined[2].holes),
    4: texture(textures.refined[4].holes)
  };
  const fadeNode = texture(textures.fades);

  function lookupEntry(
    chunk: Vec2Node
  ) {
    const entry = textureLoad(textures.lookup, ivec2(wrapped(chunk, LOOKUP_SIZE)));
    const matches = entry.y.equal(chunk.x).and(entry.z.equal(chunk.y));

    return { entry, matches };
  }

  function chunkEntry(
    chunk: Vec2Node
  ): ChunkEntry {
    const { entry, matches } = lookupEntry(chunk);
    const loaded = entry.x.greaterThan(0.5).and(matches);
    const stride = floor(entry.x.div(TIER_LAYER_STRIDE));
    const layer = int(entry.x.sub(stride.mul(TIER_LAYER_STRIDE))).sub(1);
    const highlighted = entry.w.greaterThanEqual(HIGHLIGHT_FLAG);
    const known = select(highlighted, entry.w.sub(HIGHLIGHT_FLAG), entry.w);
    const tier = select(loaded, known, float(1));

    return {
      known: known.greaterThan(0.5).and(matches),
      highlighted: highlighted.and(matches),
      loaded,
      layer: select(loaded, layer, int(-1)),
      tier,
      tierLayer: select(loaded.not(), int(0), select(tier.lessThan(1.5), layer, int(stride)))
    };
  }

  function chunkKnown(
    chunk: Vec2Node
  ): BoolNode {
    const { entry, matches } = lookupEntry(chunk);

    return entry.w.greaterThan(0.5).and(matches);
  }

  function chunkFade(
    chunk: Vec2Node
  ): FloatNode {
    return textureLoad(fadeNode, ivec2(wrapped(chunk, LOOKUP_SIZE))).x;
  }

  function tierLoad(
    nodes: TierTextureNodes,
    size: (tier: ChunkTier) => Vec2Node,
    tier: FloatNode,
    layer: IntNode,
    texel: Vec2Node
  ): FloatNode {
    function load(
      level: ChunkTier
    ): FloatNode {
      const clamped = clamp(texel, vec2(0), size(level).sub(1));

      return textureLoad(nodes[level], ivec2(clamped)).depth(layer).x;
    }

    return Fn(() => {
      const value = float(0).toVar();
      If(tier.greaterThan(3), () => {
        value.assign(load(4));
      }).ElseIf(tier.greaterThan(1.5), () => {
        value.assign(load(2));
      }).Else(() => {
        value.assign(load(1));
      });

      return value;
    })() as FloatNode;
  }

  function loadHeight(
    tier: FloatNode,
    layer: IntNode,
    texel: Vec2Node
  ): FloatNode {
    return tierLoad(heightNodes, (level) => vec2(apronSize(level)), tier, layer, texel);
  }

  function loadHole(
    tier: FloatNode,
    layer: IntNode,
    texel: Vec2Node
  ): FloatNode {
    return tierLoad(holeNodes, holeExtent, tier, layer, texel);
  }

  function overviewAt(
    sample: Vec2Node
  ): Vec4Node {
    const position = sample.div(OVERVIEW_SPACING);
    const grid = floor(position);
    const blend = position.sub(grid);
    function texel(
      offset: Vec2Node
    ): Vec4Node {
      return loadOverview(textures.overview, grid.add(offset));
    }
    const base = texel(vec2(0, 0));
    function corner(
      offset: Vec2Node
    ): Vec4Node {
      const known = chunkKnown(floor(grid.add(offset).div(OVERVIEW_SAMPLES)));

      return select(known, texel(offset), base);
    }

    return mix(
      mix(base, corner(vec2(1, 0)), blend.x),
      mix(corner(vec2(0, 1)), corner(vec2(1, 1)), blend.x),
      blend.y
    );
  }

  function chunkHeight(
    sample: Vec2Node
  ): FloatNode {
    const chunk = floor(sample.div(CHUNK_SAMPLES));
    const local = sample.sub(chunk.mul(CHUNK_SAMPLES));
    const onX = local.x.equal(0);
    const onZ = local.y.equal(0);
    const entries: ChunkNeighbourhood = {
      own: chunkEntry(chunk),
      left: chunkEntry(chunk.sub(vec2(1, 0))),
      below: chunkEntry(chunk.sub(vec2(0, 1))),
      corner: chunkEntry(chunk.sub(vec2(1, 1)))
    };
    const { own, left, below, corner } = entries;
    const missing = own.loaded.not();
    const useLeft = missing.and(onX).and(left.loaded);
    const useBelow = missing.and(onZ).and(below.loaded).and(useLeft.not());
    const useCorner = missing
      .and(onX)
      .and(onZ)
      .and(corner.loaded)
      .and(useLeft.not())
      .and(useBelow.not());
    function pick<TKey extends "tier" | "tierLayer">(
      key: TKey
    ): ChunkEntry[TKey] {
      return select(
        useCorner,
        corner[key],
        select(useLeft, left[key], select(useBelow, below[key], own[key]))
      ) as ChunkEntry[TKey];
    }
    const shift = select(
      useCorner,
      vec2(CHUNK_SAMPLES, CHUNK_SAMPLES),
      select(useLeft, vec2(CHUNK_SAMPLES, 0), select(useBelow, vec2(0, CHUNK_SAMPLES), vec2(0)))
    );
    const tier = pick("tier");
    const layer = pick("tierLayer");
    const position = local.add(shift);
    const seamX = own.loaded
      .and(onX)
      .and(left.known)
      .and(left.tier.lessThan(tier));
    const seamZ = own.loaded
      .and(onZ)
      .and(below.known)
      .and(below.tier.lessThan(tier));
    const resolution = vec2(select(seamZ, below.tier, tier), select(seamX, left.tier, tier));
    const grid = position.mul(resolution);
    const cell = floor(grid);
    const blend = grid.sub(cell);
    const step = vec2(tier).div(resolution);
    function gridHeight(
      dx: number,
      dz: number
    ): FloatNode {
      return loadHeight(tier, layer, cell.add(vec2(dx, dz)).mul(step).add(APRON_MARGIN));
    }

    return mix(
      mix(gridHeight(0, 0), gridHeight(1, 0), blend.x),
      mix(gridHeight(0, 1), gridHeight(1, 1), blend.x),
      blend.y
    );
  }

  function knownSample(
    sample: Vec2Node
  ): Vec2Node {
    return Fn(() => {
      const chunk = floor(sample.div(CHUNK_SAMPLES));
      const result = vec2(sample).toVar();
      If(chunkKnown(chunk).not(), () => {
        const nearest = float(kFarDistance).toVar();
        for (const [dx, dz] of kNeighbourOffsets) {
          const neighbour = chunk.add(vec2(dx, dz));
          const origin = neighbour.mul(CHUNK_SAMPLES);
          const clamped = clamp(sample, origin, origin.add(CHUNK_SAMPLES - 1));
          const distance = length(clamped.sub(sample));
          If(chunkKnown(neighbour).and(distance.lessThan(nearest)), () => {
            nearest.assign(distance);
            result.assign(clamped);
          });
        }
      });

      return result;
    })() as Vec2Node;
  }

  function heightAt(
    target: Vec2Node
  ): FloatNode {
    const sample = knownSample(target);
    const chunk = floor(sample.div(CHUNK_SAMPLES));
    const unloaded = chunkEntry(chunk).layer.lessThan(int(0)).and(chunkKnown(chunk));
    const overview = overviewAt(sample).x;

    return select(unloaded, overview, mix(overview, chunkHeight(sample), chunkFade(chunk)));
  }

  function levelSurface(
    sample: Vec2Node,
    level: FloatNode
  ): FloatNode {
    const levelSpacing = exp2(level).mul(LEAF_SPACING);
    const position = sample.div(levelSpacing);
    const cell = floor(position);
    const u = position.x.sub(cell.x);
    const v = position.y.sub(cell.y);
    const origin = cell.mul(levelSpacing);
    const h00 = heightAt(origin);
    const h10 = heightAt(origin.add(vec2(levelSpacing, 0)));
    const h01 = heightAt(origin.add(vec2(0, levelSpacing)));
    const h11 = heightAt(origin.add(vec2(levelSpacing, levelSpacing)));
    const mainHeight = select(
      u.greaterThanEqual(v),
      h00.add(u.mul(h10.sub(h00))).add(v.mul(h11.sub(h10))),
      h00.add(v.mul(h01.sub(h00))).add(u.mul(h11.sub(h01)))
    );
    const antiHeight = select(
      u.add(v).lessThanEqual(1),
      h00.add(u.mul(h10.sub(h00))).add(v.mul(h01.sub(h00))),
      h11.add(float(1).sub(u).mul(h01.sub(h11))).add(float(1).sub(v).mul(h10.sub(h11)))
    );

    return select(fract(cell.x.add(cell.y).mul(0.5)).lessThan(0.25), mainHeight, antiHeight);
  }

  return {
    chunkEntry,
    chunkKnown,
    heightAt,
    levelSurface,
    overviewSlope: (sample) => overviewAt(sample).zw,
    loadHeight,
    loadHole,
    refinedArrays(tier, arrays) {
      heightNodes[tier].value = arrays.heights;
      holeNodes[tier].value = arrays.holes;
    }
  };
}

export function wrapped(
  value: Vec2Node,
  size: number
): Vec2Node {
  return value.sub(floor(value.div(size)).mul(size));
}

export function loadOverview(
  overview: THREE.DataArrayTexture,
  grid: Vec2Node
): Vec4Node {
  const texel = wrapped(grid, OVERVIEW_TEXTURE_SIZE);
  const row = floor(texel.y.div(OVERVIEW_SAMPLES));

  const local = vec2(texel.x, texel.y.sub(row.mul(OVERVIEW_SAMPLES)));

  return textureLoad(overview, ivec2(local)).depth(int(row));
}

function holeExtent(
  tier: ChunkTier
): Vec2Node {
  const { width, height } = holePyramidSize(tier);

  return vec2(width, height);
}
