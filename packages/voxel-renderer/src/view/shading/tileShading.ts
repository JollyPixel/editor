// Import Third-party Dependencies
import type * as THREE from "three";
import type {
  MeshLambertNodeMaterial,
  Node,
  NodeBuilder,
  NodeMaterial
} from "three/webgpu";
import {
  abs,
  ceil,
  clamp,
  cross,
  dFdx,
  dFdy,
  dot,
  float,
  floor,
  Fn,
  fract,
  If,
  inverseSqrt,
  max,
  mix,
  normalView,
  positionView,
  reference,
  select,
  texture,
  varying,
  vec2,
  vec3,
  vec4
} from "three/tsl";

// Import Internal Dependencies
import type { BlockSurface } from "../../document/blocks/BlockSurface.ts";
import type { AtlasAverages } from "../atlases/AtlasAverages.ts";
import { shadowPassSwitch } from "./ShadowPassSwitchNode.ts";
import { splitBlendedAlpha } from "./blendedPhase.ts";
import {
  aoFactorNode,
  type AoStrengthUniform
} from "./ambientOcclusionNodes.ts";
import { atlasSize } from "./atlasNodes.ts";
import {
  BlockLightIrradianceNode,
  emissionNode,
  type BlockLightUniforms
} from "./emissionNodes.ts";
import {
  blendedTile,
  remapTileUv,
  type TileBlendInputs
} from "./tileBlending.ts";

// CONSTANTS
const kMinimumWeight = 1e-6;
const kFootprintScale = 2;
const kTexelEpsilon = 1 / 64;
const kFilterableTables = "float32-filterable";

export type TileShadedMaterial =
  | THREE.MeshLambertMaterial
  | THREE.MeshStandardMaterial;

type Vec2Node = Node<"vec2">;
type Vec3Node = Node<"vec3">;
type Vec4Node = Node<"vec4">;
type FloatNode = Node<"float">;
type TableNode = ReturnType<typeof texture<"vec4">>;

export interface TileInputs {
  uv: Vec2Node;
  region: Vec4Node;
  vertexRegion: Vec4Node;
  vertexFaceRect: Vec4Node;
  brightness: FloatNode;
  faceBrightness: FloatNode;
  light: Vec3Node;
  /**
   * Blend neighbours of a blended face; ignored by flat shading.
   */
  blend?: TileBlendInputs;
}

export interface TileShadingOptions {
  surface?: BlockSurface;
  aoStrength?: AoStrengthUniform;
  averages?: AtlasAverages | null;
  normal?: THREE.Texture | null;
  flat?: boolean;
  alphaToCoverage?: boolean;
  blockLight?: BlockLightUniforms;
  tileRepeat?: number;
}

interface TileColorOptions extends TileShadingOptions {
  inputs: TileInputs;
}

interface TileNormalInputs {
  map: THREE.Texture;
  uv: Vec2Node;
  texel: Vec2Node;
}

interface TileSample {
  sampled: Vec4Node;
  texel: Vec2Node;
  position: Vec2Node;
  bounds: TexelBounds;
}

interface TexelBounds {
  start: Vec2Node;
  end: Vec2Node;
}

export function enableTileShading(
  material: TileShadedMaterial,
  inputs: TileInputs,
  options: TileShadingOptions = {}
): void {
  const { map } = material;
  if (!map) {
    return;
  }

  const blend = options.flat ? undefined : inputs.blend;
  const tile = blend === undefined ?
    undefined :
    blendedTile(map, inputs.region, blend);
  const region = tile?.region ?? inputs.region;
  const faceRect = varying(inputs.vertexFaceRect);
  const { tileRepeat = 1 } = options;
  let uv = tile === undefined ?
    inputs.uv :
    remapTileUv(inputs.uv, inputs.region, region);
  if (tile === undefined && tileRepeat !== 1) {
    uv = wrapTileUv(uv, region, faceRect, tileRepeat);
  }
  const size = atlasSize(map);
  const bounds = faceTexelBounds(map, region, faceRect);
  const clamped = clamp(
    uv,
    bounds.start.add(0.5).div(size),
    bounds.end.sub(0.5).div(size)
  );
  const texel = inputs.uv.mul(size);
  const sampled = texture(map, clamped).level(float(0));

  if (options.normal) {
    applyTileNormal(material, {
      map: options.normal,
      uv: clamped,
      texel
    });
  }
  applyTileColor(
    material,
    {
      sampled: tile === undefined ?
        sampled :
        vec4(sampled.rgb.mul(tile.shade), sampled.a),
      texel,
      position: clamped.mul(size),
      bounds
    },
    {
      ...options,
      inputs
    }
  );
}

function applyTileColor(
  material: TileShadedMaterial,
  sample: TileSample,
  options: TileColorOptions
): void {
  const {
    surface,
    aoStrength,
    averages = null,
    flat = false,
    alphaToCoverage = false,
    inputs
  } = options;
  const { map } = material;
  let diffuse = sample.sampled;
  let brightness = inputs.brightness;
  if (averages && map && flat) {
    const faceBounds = faceTexelBounds(
      map,
      inputs.vertexRegion,
      inputs.vertexFaceRect
    );
    diffuse = varying(boundsAverage(map, averages.texture, faceBounds));
    brightness = inputs.faceBrightness;
  }
  else if (averages && map) {
    const footprint = texelFootprint(sample.texel);
    diffuse = footprintAverage(
      map,
      averages,
      sample,
      footprint
    );
    brightness = minifiedBrightness(inputs, sample.bounds, footprint);
  }
  const alphaMode = surface?.alphaMode ?? "opaque";
  const splitAlpha = alphaMode === "blend" && !flat ?
    splitBlendedAlpha(material) :
    null;
  const keepsAlpha = splitAlpha !== null ||
    (alphaMode === "mask" && alphaToCoverage);

  const tint = shadedTint(material, brightness, aoStrength);

  const blockLight = options.blockLight === undefined ?
    null :
    new BlockLightIrradianceNode(options.blockLight);

  const color = Fn(() => {
    if (surface?.alphaMode === "mask") {
      diffuse.a.lessThan(surface.alphaCutoff).discard();
    }
    let alpha = keepsAlpha ? diffuse.a : float(1);
    if (splitAlpha) {
      alpha = splitAlpha(diffuse.a);
    }
    blockLight?.received.assign(inputs.light);

    return vec4(tint, float(1)).mul(vec4(diffuse.rgb, alpha));
  })();
  const nodes: Partial<Pick<MeshLambertNodeMaterial, "colorNode" | "emissiveNode">> = {
    colorNode: shadowPassSwitch(
      color,
      casterColor(sample.sampled, surface, keepsAlpha)
    ),
    emissiveNode: emissionNode(diffuse.rgb)
  };
  Object.assign(material, nodes);
  if (blockLight !== null) {
    const lighting: Partial<Pick<NodeMaterial, "setupLightMap" | "receivedShadowNode">> = {
      setupLightMap: () => blockLight,
      receivedShadowNode: blockLight.fillShadow()
    };
    Object.assign(material, lighting);
  }
  configureClassicAlpha(material, surface, flat);
}

function casterColor(
  sampled: Vec4Node,
  surface: BlockSurface | undefined,
  keepsAlpha: boolean
): Vec4Node {
  if (surface?.alphaMode !== "mask" && !keepsAlpha) {
    return vec4(1);
  }

  return Fn(() => {
    if (surface?.alphaMode === "mask") {
      sampled.a.lessThan(surface.alphaCutoff).discard();
    }

    return vec4(vec3(1), keepsAlpha ? sampled.a : float(1));
  })();
}

function footprintAverage(
  map: THREE.Texture,
  averages: AtlasAverages,
  sample: TileSample,
  footprint: Vec2Node
): Vec4Node {
  return Fn((builder: NodeBuilder) => {
    const filtered = builder.renderer.hasFeature(kFilterableTables);
    const size = atlasSize(map);
    const sampled = sample.sampled.toVar();
    const position = sample.position.toVar();
    const start = sample.bounds.start.toVar();
    const end = sample.bounds.end.toVar();
    const spread = footprint.toVar();
    const weight = minificationWeight(spread).toVar();
    const result = vec4(sampled).toVar();

    If(weight.greaterThan(0), () => {
      const half = max(spread.mul(kFootprintScale), float(1)).mul(0.5);
      const low = clamp(position.sub(half), start, end);
      const high = clamp(position.add(half), start, end);

      const table = texture<"vec4">(
        filtered ? averages.filtered : averages.texture
      );
      const tableSize = size.add(1);
      const at = filtered ? filteredTableAt : tableAt;
      const sum = at(table, tableSize, high.x, high.y)
        .sub(at(table, tableSize, low.x, high.y))
        .sub(at(table, tableSize, high.x, low.y))
        .add(at(table, tableSize, low.x, low.y));
      const extent = high.sub(low);
      const area = max(extent.x.mul(extent.y), float(kMinimumWeight));
      const average = vec4(
        sum.rgb.div(max(sum.a, float(kMinimumWeight))),
        sum.a.div(area)
      );

      result.assign(lerp(sampled, average, weight));
    });

    return result;
  })();
}

function texelFootprint(
  texel: Vec2Node
): Vec2Node {
  return abs(dFdx(texel)).add(abs(dFdy(texel)));
}

function minificationWeight(
  footprint: Vec2Node
): FloatNode {
  return clamp(
    max(footprint.x, footprint.y).sub(1),
    float(0),
    float(1)
  );
}

function applyTileNormal(
  material: TileShadedMaterial,
  inputs: TileNormalInputs
): void {
  const { map, uv, texel } = inputs;
  const scale = reference("normalScale", "vec2", material);
  const fade = minificationWeight(texelFootprint(texel));

  const normalNode: NodeMaterial["normalNode"] = Fn(() => {
    const geometric = normalView;
    const q0 = dFdx(positionView);
    const q1 = dFdy(positionView);
    const st0 = dFdx(texel);
    const st1 = dFdy(texel);
    const q1Perp = cross(q1, geometric);
    const q0Perp = cross(geometric, q0);
    const tangent = q1Perp.mul(st0.x).add(q0Perp.mul(st1.x));
    const bitangent = q1Perp.mul(st0.y).add(q0Perp.mul(st1.y));
    const det = max(dot(tangent, tangent), dot(bitangent, bitangent));
    const frameScale = select(det.equal(0), float(0), inverseSqrt(det));

    const encoded = texture(map, uv).level(float(0)).xyz.mul(2).sub(1);
    const relief = tangent.mul(encoded.x.mul(scale.x))
      .add(bitangent.mul(encoded.y.mul(scale.y)))
      .mul(frameScale)
      .add(geometric.mul(encoded.z))
      .normalize();

    return mix(relief, geometric, fade).normalize();
  })();
  Object.assign(material, { normalNode });
}

function wrapTileUv(
  uv: Vec2Node,
  region: Vec4Node,
  faceRect: Vec4Node,
  repeat: number
): Vec2Node {
  const repeated = uv.sub(region.xy).div(region.zw);
  const extent = faceRect.zw.sub(faceRect.xy);
  const turns = repeated.sub(faceRect.xy.mul(repeat))
    .div(max(extent, vec2(kTexelEpsilon)));
  const tileUv = faceRect.xy.add(fract(turns).mul(extent));

  return region.xy.add(region.zw.mul(tileUv));
}

function faceTexelBounds(
  map: THREE.Texture,
  tileRegion: Vec4Node,
  faceRect: Vec4Node
): TexelBounds {
  const size = atlasSize(map);
  function atlasTexel(
    tileUv: Vec2Node
  ): Vec2Node {
    return tileRegion.xy.add(tileRegion.zw.mul(tileUv)).mul(size);
  }

  const start = floor(atlasTexel(faceRect.xy).add(kTexelEpsilon));
  const end = ceil(atlasTexel(faceRect.zw).sub(kTexelEpsilon));

  return {
    start,
    end: max(end, start.add(1))
  };
}

function minifiedBrightness(
  inputs: TileInputs,
  bounds: TexelBounds,
  footprint: Vec2Node
): FloatNode {
  const faces = footprint.div(bounds.end.sub(bounds.start));
  const weight = clamp(
    max(faces.x, faces.y).mul(kFootprintScale),
    float(0),
    float(1)
  );

  return inputs.brightness.add(
    inputs.faceBrightness.sub(inputs.brightness).mul(weight)
  );
}

function tableAt(
  table: TableNode,
  tableSize: Vec2Node,
  x: FloatNode,
  y: FloatNode
): Vec4Node {
  const x0 = floor(x);
  const y0 = floor(y);
  const fx = x.sub(x0);
  const fy = y.sub(y0);
  const x1 = x0.add(1);
  const y1 = y0.add(1);

  function tap(
    tx: FloatNode,
    ty: FloatNode
  ): Vec4Node {
    return table
      .sample(vec2(tx, ty).add(0.5).div(tableSize))
      .level(float(0));
  }

  const bottom = lerp(tap(x0, y0), tap(x1, y0), fx);
  const top = lerp(tap(x0, y1), tap(x1, y1), fx);

  return lerp(bottom, top, fy);
}

function filteredTableAt(
  table: TableNode,
  tableSize: Vec2Node,
  x: FloatNode,
  y: FloatNode
): Vec4Node {
  return table
    .sample(vec2(x, y).add(0.5).div(tableSize))
    .level(float(0));
}

function boundsAverage(
  map: THREE.Texture,
  averages: THREE.Texture,
  bounds: TexelBounds
): Vec4Node {
  const tableSize = atlasSize(map).add(1);
  const { start, end } = bounds;
  const extent = end.sub(start);
  const table = texture<"vec4">(averages);

  function corner(
    x: FloatNode,
    y: FloatNode
  ): Vec4Node {
    return table
      .sample(vec2(x, y).add(0.5).div(tableSize))
      .level(float(0));
  }

  const sum = corner(end.x, end.y)
    .sub(corner(start.x, end.y))
    .sub(corner(end.x, start.y))
    .add(corner(start.x, start.y));
  const coverage = sum.a.div(max(extent.x.mul(extent.y), float(1)));

  return vec4(sum.rgb.div(max(sum.a, float(kMinimumWeight))), coverage);
}

function lerp(
  from: Vec4Node,
  to: Vec4Node,
  weight: FloatNode
): Vec4Node {
  return from.add(to.sub(from).mul(weight));
}

function shadedTint(
  material: TileShadedMaterial,
  brightness: FloatNode,
  aoStrength?: AoStrengthUniform
) {
  const tint = reference("color", "color", material);

  return aoStrength === undefined ?
    tint :
    tint.mul(aoFactorNode(aoStrength, brightness));
}

function configureClassicAlpha(
  material: TileShadedMaterial,
  surface: BlockSurface | undefined,
  flat: boolean
): void {
  if (
    !surface ||
    (surface.alphaMode === "blend" && !flat)
  ) {
    return;
  }

  const alpha = surface.alphaMode === "mask" ?
    `if (diffuseColor.a < ${surface.alphaCutoff.toFixed(8)}) discard;` :
    "";
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `#include <map_fragment>\n${alpha}\ndiffuseColor.a = 1.0;`
    );
  };
  material.customProgramCacheKey = () => `${material.uuid}:${JSON.stringify(surface)}:${flat}`;
}
