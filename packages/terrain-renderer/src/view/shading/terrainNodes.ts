// Import Third-party Dependencies
import type { Vector3Like } from "@jolly-pixel/math";
import {
  MeshStandardNodeMaterial,
  Vector3,
  type Node
} from "three/webgpu";
import {
  abs,
  acos,
  atan,
  attribute,
  clamp,
  cos,
  dFdx,
  dFdy,
  Discard,
  dot,
  exp2,
  float,
  floor,
  Fn,
  fract,
  fwidth,
  If,
  int,
  length,
  log2,
  max,
  min,
  mix,
  normalize,
  round,
  screenCoordinate,
  select,
  smoothstep,
  transformNormalToView,
  uniform,
  varying,
  vec2,
  vec3
} from "three/tsl";

// Import Internal Dependencies
import { CHUNK_SAMPLES } from "../../terrain/grid/ChunkCoord.ts";
import { CHUNK_TIERS } from "../../terrain/grid/ChunkGrid.ts";
import { APRON_MARGIN } from "../textures/heightApron.ts";
import type {
  RefinedTier,
  TierArrays
} from "../textures/TierArrays.ts";
import type { MaterialArrays } from "../textures/MaterialTextureStore.ts";
import {
  createHeightField,
  type HeightFieldTextures
} from "./heightField.ts";
import {
  materialSurface,
  type MaterialSurfaceTextures
} from "./materialSurface.ts";
import {
  splatLayers,
  splatOverlay,
  type SplatTextures
} from "./splatLayers.ts";

// CONSTANTS
export const NODE_DATA_ATTRIBUTE = "terrainNode";
export const NODE_FADE_ATTRIBUTE = "terrainFade";
export const GRID_ATTRIBUTE = "terrainGrid";
export const NODE_SEAM_EDGES_ATTRIBUTE = "terrainSeamEdges";
export const NODE_SEAM_CORNERS_ATTRIBUTE = "terrainSeamCorners";
export const NODE_MORPH_EDGES_ATTRIBUTE = "terrainMorphEdges";
export const NODE_MORPH_CORNERS_ATTRIBUTE = "terrainMorphCorners";
export const SEAM_NONE = -64;
export const NO_MORPH = 0;
const kMorphStart = 0.7;
const kLineColor = vec3(0.08, 0.09, 0.07);
const kWireframeColor = vec3(0.04, 0.05, 0.04);
const kWireframeOpacity = 0.6;
const kLevelTint = 0.45;
const kSlopeRampTop = Math.PI / 3;
const kSlopeFlat = vec3(0.24, 0.58, 0.32);
const kSlopeMid = vec3(0.86, 0.8, 0.26);
const kSlopeHigh = vec3(0.9, 0.48, 0.16);
const kSlopeTooSteep = vec3(0.82, 0.12, 0.12);
const kHoleColor = vec3(0.78, 0.22, 0.86);
const kHoleTint = 0.55;
const kHighlightColor = vec3(0.98, 0.75, 0.14);
const kHighlightTint = 0.4;
const kFinestTier = CHUNK_TIERS[CHUNK_TIERS.length - 1];
const kDitherScale = 52.9829189;
const kDitherWeights = vec2(0.06711056, 0.00583715);
const kCliffBlendDegrees = 4;
const kWallStart = degreesToRadians(50);
const kWallEnd = degreesToRadians(65);

export const TERRAIN_OVERLAYS = ["none", "chunks", "lod", "slope", "splat", "holes"] as const;
export const DEFAULT_WALKABLE_SLOPE = 45;
export const MAX_WALKABLE_SLOPE = 90;
export type TerrainOverlay = typeof TERRAIN_OVERLAYS[number];

export interface CliffSurface {
  slot: number;
  angle: number;
}

type FloatNode = Node<"float">;
type Vec2Node = Node<"vec2">;

export interface TerrainTextures extends HeightFieldTextures, SplatTextures, MaterialSurfaceTextures {}

export interface TerrainShading {
  material: MeshStandardNodeMaterial;
  wireframe(shown: boolean): void;
  overlay(mode: TerrainOverlay): void;
  walkableSlope(degrees: number): void;
  cliff(cliff: Readonly<CliffSurface> | null): void;
  revealHoles(revealed: boolean): void;
  revealChunks(revealed: boolean): void;
  highlightSlot(slot: number | null): void;
  lodEye(eye: Readonly<Vector3Like>): void;
  materialArrays(arrays: MaterialArrays): void;
  refinedArrays(tier: RefinedTier, arrays: TierArrays): void;
}

export function createTerrainShading(
  textures: TerrainTextures
): TerrainShading {
  const material = new MeshStandardNodeMaterial();
  const field = createHeightField(textures);

  function slotValue(
    values: Node<"vec4">,
    slot: FloatNode
  ): FloatNode {
    return select(
      slot.equal(0),
      values.x,
      select(slot.equal(1), values.y, select(slot.equal(2), values.z, values.w))
    );
  }

  const node = attribute(NODE_DATA_ATTRIBUTE, "vec4");
  const fade = varying(attribute(NODE_FADE_ATTRIBUTE, "vec2"), "vTerrainFade");
  const seamEdges = attribute(NODE_SEAM_EDGES_ATTRIBUTE, "vec4");
  const seamCorners = attribute(NODE_SEAM_CORNERS_ATTRIBUTE, "vec4");
  const morphEdges = attribute(NODE_MORPH_EDGES_ATTRIBUTE, "vec4");
  const morphCorners = attribute(NODE_MORPH_CORNERS_ATTRIBUTE, "vec4");
  const grid = attribute(GRID_ATTRIBUTE, "vec4");
  const spacing = node.z;
  const lodEye = uniform(new Vector3());

  const world = node.xy.add(grid.xy.mul(spacing));
  const sample = round(world.mul(kFinestTier)).div(kFinestTier);
  function perVertex(
    edges: Node<"vec4">,
    corners: Node<"vec4">,
    inside: FloatNode
  ): FloatNode {
    return select(
      grid.w.greaterThanEqual(0),
      slotValue(corners, grid.w),
      select(grid.z.greaterThanEqual(0), slotValue(edges, grid.z), inside)
    );
  }
  const seamLod = perVertex(seamEdges, seamCorners, float(SEAM_NONE));
  const morphEnd = perVertex(morphEdges, morphCorners, node.w);
  const surfaceHeight = Fn(() => {
    const fine = field.heightAt(sample).toVar();
    const result = fine.toVar();
    If(seamLod.greaterThan(SEAM_NONE / 2), () => {
      result.assign(field.levelSurface(sample, seamLod));
    }).ElseIf(morphEnd.greaterThan(NO_MORPH), () => {
      const distance = length(vec3(world.x, fine, world.y).sub(lodEye));
      const morph = clamp(distance.div(morphEnd).sub(kMorphStart).div(1 - kMorphStart), 0, 1).toVar();
      const index = round(world.div(spacing));
      const odd = index.sub(floor(index.mul(0.5)).mul(2)).greaterThan(0.5);
      If(morph.greaterThan(0).and(odd.x.or(odd.y)), () => {
        const cell = floor(index.mul(0.5));
        const mainDiagonal = fract(cell.x.add(cell.y).mul(0.5)).lessThan(0.25);
        const toward = select(
          odd.x.and(odd.y),
          select(mainDiagonal, vec2(-1, -1), vec2(1, -1)),
          select(odd.x, vec2(-1, 0), vec2(0, -1))
        ).mul(spacing).toVar();
        const coarse = field.heightAt(sample.add(toward)).add(field.heightAt(sample.sub(toward))).mul(0.5);
        result.assign(mix(fine, coarse, morph));
      });
    });

    return result;
  })();
  const position = vec3(world.x, surfaceHeight, world.y);
  material.positionNode = position;
  material.castShadowPositionNode = position;
  function neighbourHeight(
    dx: number,
    dz: number
  ): FloatNode {
    return field.heightAt(sample.add(vec2(dx, dz).mul(spacing)));
  }
  const meshNormal = normalize(varying(vec3(
    neighbourHeight(-1, 0).sub(neighbourHeight(1, 0)),
    spacing.mul(2),
    neighbourHeight(0, -1).sub(neighbourHeight(0, 1))
  ), "vTerrainMeshNormal"));

  const fragmentWorld = varying(world, "vTerrainWorld");
  const fragmentChunk = floor(fragmentWorld.div(CHUNK_SAMPLES));
  const fragmentEntry = field.chunkEntry(fragmentChunk);
  const fragmentLayer = fragmentEntry.layer;
  const fragmentTier = fragmentEntry.tier;
  const local = fragmentWorld.sub(fragmentChunk.mul(CHUNK_SAMPLES));
  const fragmentGrid = local.mul(fragmentTier);
  const base = floor(fragmentGrid);
  const blend = fragmentGrid.sub(base);

  function gradientAt(
    dx: number,
    dz: number
  ): Vec2Node {
    const texel = base.add(vec2(dx + APRON_MARGIN, dz + APRON_MARGIN));
    function load(
      offset: Vec2Node
    ): FloatNode {
      return field.loadHeight(fragmentTier, fragmentEntry.tierLayer, texel.add(offset));
    }
    const east = load(vec2(1, 0));
    const west = load(vec2(-1, 0));
    const north = load(vec2(0, 1));
    const south = load(vec2(0, -1));

    return vec2(east.sub(west), north.sub(south)).mul(fragmentTier.mul(0.5));
  }

  const gradient = select(
    fragmentLayer.lessThan(int(0)),
    field.overviewSlope(fragmentWorld),
    mix(
      mix(gradientAt(0, 0), gradientAt(1, 0), blend.x),
      mix(gradientAt(0, 1), gradientAt(1, 1), blend.x),
      blend.y
    )
  );
  const fineNormal = normalize(vec3(gradient.x.negate(), float(1), gradient.y.negate()));
  const slope = atan(length(gradient));
  const meshSlope = acos(clamp(meshNormal.y, 0, 1));
  const wall = smoothstep(kWallStart, kWallEnd, meshSlope);
  const surfaceNormal = normalize(mix(fineNormal, meshNormal, wall));
  const tangent = normalize(vec3(1, 0, 0).sub(surfaceNormal.mul(surfaceNormal.x)));
  const bitangent = normalize(vec3(0, 0, 1).sub(surfaceNormal.mul(surfaceNormal.z)));
  const surfacePoint = vec3(fragmentWorld.x, varying(position.y, "vTerrainHeight"), fragmentWorld.y);
  const pointDx = dFdx(surfacePoint);
  const pointDy = dFdy(surfacePoint);
  const layers = splatLayers(textures, { world: fragmentWorld, local, layer: fragmentLayer });
  const cliffSlot = uniform(-1);
  const cliffStart = uniform(0);
  const cliffEnd = uniform(0);
  const surface = materialSurface(textures, {
    layers,
    normal: surfaceNormal,
    tangent,
    bitangent,
    point: surfacePoint,
    pointDx,
    pointDy,
    cliff: {
      slot: cliffSlot,
      amount: smoothstep(cliffStart, cliffEnd, max(slope, meshSlope))
    }
  });
  const { albedo, detail, orm } = surface;
  material.normalNode = transformNormalToView(normalize(
    tangent.mul(detail.x).add(bitangent.mul(detail.y)).add(surfaceNormal.mul(detail.z))
  ));
  material.aoNode = orm.x;
  material.roughnessNode = orm.y;
  material.metalnessNode = orm.z;
  const overlay = uniform(0);
  const walkable = uniform(degreesToRadians(DEFAULT_WALKABLE_SLOPE));
  const slopeRamp = clamp(slope.div(kSlopeRampTop), 0, 1).mul(2);
  const slopeColor = select(
    slope.greaterThan(walkable),
    kSlopeTooSteep,
    mix(mix(kSlopeFlat, kSlopeMid, clamp(slopeRamp, 0, 1)), kSlopeHigh, clamp(slopeRamp.sub(1), 0, 1))
  );
  const chunkCoord = fragmentWorld.div(CHUNK_SAMPLES);
  const lineDistance = abs(fract(chunkCoord.sub(0.5)).sub(0.5))
    .div(max(fwidth(chunkCoord), vec2(1e-4)));
  const line = float(1).sub(min(min(lineDistance.x, lineDistance.y), float(1)));
  const level = log2(varying(spacing, "vTerrainSpacing"));
  const levelColor = cos(level.mul(1.1).add(vec3(0, 2.1, 4.2))).mul(0.5).add(0.5);
  const tierLevels = log2(fragmentTier);
  const holeCellSize = exp2(clamp(round(level.add(tierLevels)), 0, tierLevels.add(Math.log2(CHUNK_SAMPLES))));
  const holeCell = floor(fragmentGrid.div(holeCellSize));
  const holeWidth = fragmentTier.mul(CHUNK_SAMPLES * 2);
  const holeTexel = vec2(holeCell.x.add(holeWidth.sub(holeWidth.div(holeCellSize))), holeCell.y);
  const inHole = fragmentLayer.greaterThanEqual(int(0)).and(
    field.loadHole(fragmentTier, fragmentEntry.tierLayer, holeTexel).greaterThan(0.5)
  );
  function overlayIs(
    mode: TerrainOverlay
  ) {
    return overlay.equal(TERRAIN_OVERLAYS.indexOf(mode));
  }
  const reveal = uniform(0);
  const holesShown = overlayIs("holes").or(reveal.equal(1));
  const revealGrid = uniform(0);
  const holeCellCoord = fragmentGrid.div(holeCellSize);
  const holeLineDistance = abs(fract(holeCellCoord.sub(0.5)).sub(0.5))
    .div(max(fwidth(holeCellCoord), vec2(1e-4)));
  const holeLine = float(1).sub(min(min(holeLineDistance.x, holeLineDistance.y), float(1)));
  const wireframe = uniform(0);
  const meshGrid = varying(grid.xy, "vTerrainMeshGrid");
  const meshCell = floor(meshGrid);
  const inCell = meshGrid.sub(meshCell);
  const mainCell = fract(meshCell.x.add(meshCell.y).mul(0.5)).lessThan(0.25);
  const meshWidth = max(fwidth(meshGrid), vec2(1e-4));
  const axisDistance = min(inCell, float(1).sub(inCell)).div(meshWidth);
  const diagonalDistance = abs(select(mainCell, inCell.x.sub(inCell.y), inCell.x.add(inCell.y).sub(1)))
    .div(meshWidth.x.add(meshWidth.y).mul(0.5));
  const meshEdge = float(1).sub(min(min(min(axisDistance.x, axisDistance.y), diagonalDistance), float(1)));
  const highlight = uniform(-1);
  const splatColor = splatOverlay(layers, highlight);
  const dither = fract(float(kDitherScale).mul(fract(dot(floor(screenCoordinate.xy), kDitherWeights))));
  const dithered = select(fade.y.greaterThan(0.5), dither.greaterThanEqual(fade.x), dither.lessThan(fade.x));
  material.colorNode = Fn(() => {
    Discard(dithered);
    Discard(field.chunkKnown(fragmentChunk).not());
    Discard(inHole.and(holesShown.not()));
    const color = albedo.toVar();
    If(overlayIs("lod"), () => {
      color.assign(mix(color, levelColor, kLevelTint));
    }).ElseIf(overlayIs("slope"), () => {
      color.assign(slopeColor);
    }).ElseIf(overlayIs("splat"), () => {
      color.assign(splatColor);
    });
    If(overlayIs("chunks").or(overlayIs("lod")).or(revealGrid.equal(1)), () => {
      color.assign(mix(color, kLineColor, line));
    });
    If(wireframe.equal(1), () => {
      color.assign(mix(color, kWireframeColor, meshEdge.mul(kWireframeOpacity)));
    });
    If(fragmentEntry.highlighted, () => {
      color.assign(mix(color, kHighlightColor, kHighlightTint));
    });
    If(inHole, () => {
      color.assign(mix(mix(color, kHoleColor, kHoleTint), kHoleColor, holeLine));
    });

    return color;
  })();

  return {
    material,
    wireframe(shown) {
      wireframe.value = shown ? 1 : 0;
    },
    overlay(mode) {
      overlay.value = TERRAIN_OVERLAYS.indexOf(mode);
    },
    revealHoles(revealed) {
      reveal.value = revealed ? 1 : 0;
    },
    revealChunks(revealed) {
      revealGrid.value = revealed ? 1 : 0;
    },
    walkableSlope(degrees) {
      walkable.value = degreesToRadians(degrees);
    },
    cliff(cliff) {
      const { slot, angle } = cliff ?? { slot: -1, angle: 0 };
      cliffSlot.value = slot;
      cliffStart.value = degreesToRadians(angle - kCliffBlendDegrees);
      cliffEnd.value = degreesToRadians(angle + kCliffBlendDegrees);
    },
    highlightSlot(slot) {
      highlight.value = slot ?? -1;
    },
    lodEye({ x, y, z }) {
      lodEye.value.set(x, y, z);
    },
    materialArrays(arrays) {
      surface.materialArrays(arrays);
    },
    refinedArrays(tier, arrays) {
      field.refinedArrays(tier, arrays);
    }
  };
}

function degreesToRadians(
  degrees: number
): number {
  return degrees * Math.PI / 180;
}
