// Import Third-party Dependencies
import type * as THREE from "three";
import type { Node } from "three/webgpu";
import {
  abs,
  bool,
  cross,
  dot,
  float,
  Fn,
  If,
  int,
  ivec2,
  Loop,
  max,
  mix,
  mx_noise_float,
  normalize,
  select,
  step,
  struct,
  texture,
  textureLoad,
  vec3,
  vec4
} from "three/tsl";

// Import Internal Dependencies
import {
  MATERIAL_MAPS,
  type MaterialMap,
  type MaterialTechnique
} from "../../model/TerrainMaterials.ts";
import {
  MATERIAL_MAP_BITS,
  MATERIAL_TECHNIQUE_BITS,
  type MaterialArrays
} from "../textures/MaterialTextureStore.ts";
import {
  sampleSurface,
  triplanarWeights,
  whiteoutNormal,
  type MapReader
} from "./materialSampling.ts";
import {
  MIN_SPLAT_WEIGHT,
  SPLAT_CHANNEL_NAMES,
  type SplatLayer
} from "./splatLayers.ts";

// CONSTANTS
const kAlbedo = vec3(0.42, 0.47, 0.33);
const kMinTiling = 1e-3;
const kDefaultRoughness = 1;
const kTriplanarStart = 0.95;
const kFacetEpsilon = 1e-9;
const kFlatHeight = 0.5;
const kHeightBlendDepth = 0.2;
const kCliffLayer = 4;
const kMinLayerShare = 0.03;
const kSurface = struct({ albedo: "vec3", detail: "vec3", orm: "vec3" }, "TerrainSurface");
const kMacroOctaves = [
  { frequency: 0.021, amplitude: 0.12 },
  { frequency: 0.0047, amplitude: 0.08 }
] as const;

type BoolNode = Node<"bool">;
type FloatNode = Node<"float">;
type IntNode = Node<"int">;
type Vec3Node = Node<"vec3">;
type Vec4Node = Node<"vec4">;

export interface MaterialSurfaceTextures {
  materialSlots: THREE.DataTexture;
  materialArrays: MaterialArrays;
}

export interface MaterialSurfaceInput {
  layers: readonly SplatLayer[];
  normal: Vec3Node;
  tangent: Vec3Node;
  bitangent: Vec3Node;
  point: Vec3Node;
  pointDx: Vec3Node;
  pointDy: Vec3Node;
  cliff: CliffLayer;
}

export interface CliffLayer {
  slot: FloatNode;
  amount: FloatNode;
}

export interface MaterialSurface {
  albedo: Vec3Node;
  detail: Vec3Node;
  orm: Vec3Node;

  materialArrays(arrays: MaterialArrays): void;
}

export function materialSurface(
  textures: MaterialSurfaceTextures,
  input: MaterialSurfaceInput
): MaterialSurface {
  const { layers, normal: surfaceNormal, tangent, bitangent } = input;
  const facet = normalize(cross(input.pointDx, input.pointDy).add(vec3(0, kFacetEpsilon, 0)));
  const steep = abs(facet.y).lessThan(kTriplanarStart);
  const arrayNodes = {
    albedo: texture(textures.materialArrays.albedo),
    normal: texture(textures.materialArrays.normal),
    orm: texture(textures.materialArrays.orm),
    height: texture(textures.materialArrays.height)
  };
  const surface = Fn(() => {
    const slots = vec4From(layers.map(({ slot }) => slot)).toVar();
    const weights = vec4From(layers.map(({ weight }) => weight)).toVar();
    const heights = vec4(kFlatHeight).toVar();
    const heightBlended = float(0).toVar();
    const normal = surfaceNormal.toVar();
    const frameTangent = tangent.toVar();
    const frameBitangent = bitangent.toVar();
    const projectionWeights = triplanarWeights(facet).toVar();
    const isSteep = steep.toVar();
    const point = input.point.toVar();
    const pointX = input.pointDx.toVar();
    const pointY = input.pointDy.toVar();
    const cliffSlot = input.cliff.slot;
    function slotMaterial(
      index: IntNode
    ) {
      const slot = select(index.equal(int(kCliffLayer)), cliffSlot, component(slots, index));
      const slotTexel = ivec2(int(slot), int(0));
      const entry = textureLoad(textures.materialSlots, slotTexel).toVar();
      const maps = int(entry.z).toVar();
      const techniques = int(entry.w).toVar();
      const scale = float(1).div(max(entry.y, float(kMinTiling))).toVar();
      const layer = int(max(entry.x.sub(1), float(0))).toVar();
      const triplanar = isSteep;

      return {
        present: entry.x.greaterThan(0.5),
        anyMap: maps.notEqual(int(0)),
        has: (map: MaterialMap) => maps.bitAnd(int(MATERIAL_MAP_BITS[map])).notEqual(int(0)),
        heightBlend: uses(techniques, "heightBlend"),
        triplanar,
        sampling: {
          point: point.mul(scale),
          dx: pointX.mul(scale),
          dy: pointY.mul(scale),
          triplanar,
          stochastic: uses(techniques, "stochastic"),
          weights: projectionWeights
        },
        read: (map: MaterialMap): MapReader => (uv, uvDx, uvDy) => arrayNodes[map].sample(uv)
          .depth(layer)
          .grad(uvDx, uvDy)
      };
    }
    const blended = dot(step(float(MIN_SPLAT_WEIGHT), weights), vec4(1)).greaterThan(1.5);
    If(blended, () => {
      const minWeight = dot(weights, vec4(1)).mul(kMinLayerShare).toVar();
      Loop(4, ({ i }) => {
        If(component(weights, i).greaterThan(minWeight), () => {
          const slot = slotMaterial(i);
          If(slot.present.not(), () => {
            weights.assign(withComponent(weights, i, float(0)));
          }).ElseIf(slot.heightBlend.and(slot.has("height")), () => {
            const { height } = sampleSurface({
              height: { read: slot.read("height"), enabled: bool(true), project: unchanged }
            }, slot.sampling);
            heights.assign(withComponent(heights, i, height.x));
            heightBlended.assign(1);
          });
        }).Else(() => {
          weights.assign(withComponent(weights, i, float(0)));
        });
      });
      If(heightBlended.greaterThan(0.5), () => {
        const soft = weights.div(max(dot(weights, vec4(1)), float(MIN_SPLAT_WEIGHT)));
        const used = step(float(MIN_SPLAT_WEIGHT), soft);
        const unused = float(1).sub(used);
        const raised = soft.add(heights)
          .mul(used)
          .sub(unused)
          .toVar();
        const top = max(max(raised.x, raised.y), max(raised.z, raised.w)).sub(kHeightBlendDepth);
        weights.assign(max(raised.sub(top), vec4(0)).mul(used));
      });
    });

    const albedo = vec3(0).toVar();
    const detail = vec3(0).toVar();
    const orm = vec3(0).toVar();
    const total = float(0).toVar();
    function sampleLayer(
      slot: ReturnType<typeof slotMaterial>,
      layerAlbedo: Vec3Node,
      layerDetail: Vec3Node,
      layerOrm: Vec3Node
    ): void {
      const sums = sampleSurface({
        albedo: { read: slot.read("albedo"), enabled: slot.has("albedo"), project: unchanged },
        normal: {
          read: slot.read("normal"),
          enabled: slot.has("normal"),
          project: (sample, axis) => select(
            slot.triplanar,
            vec4(whiteoutNormal(normal, unpackNormal(sample), axis), 1),
            vec4(unpackNormal(sample), 1)
          )
        },
        orm: { read: slot.read("orm"), enabled: slot.has("orm"), project: unchanged }
      }, slot.sampling);
      If(slot.has("albedo"), () => {
        layerAlbedo.assign(sums.albedo.rgb);
      });
      If(slot.has("normal"), () => {
        const world = normalize(sums.normal.xyz);
        layerDetail.assign(select(
          slot.triplanar,
          vec3(dot(world, frameTangent), dot(world, frameBitangent), dot(world, normal)),
          sums.normal.xyz
        ));
      });
      If(slot.has("orm"), () => {
        layerOrm.assign(sums.orm.rgb);
      });
    }
    function accumulateLayer(
      index: IntNode,
      weight: FloatNode
    ): void {
      const slot = slotMaterial(index);
      If(slot.present, () => {
        const layerAlbedo = vec3(kAlbedo).toVar();
        const layerDetail = vec3(0, 0, 1).toVar();
        const layerOrm = vec3(1, kDefaultRoughness, 0).toVar();
        If(slot.anyMap, () => sampleLayer(slot, layerAlbedo, layerDetail, layerOrm));
        albedo.addAssign(layerAlbedo.mul(weight));
        detail.addAssign(layerDetail.mul(weight));
        orm.addAssign(layerOrm.mul(weight));
        total.addAssign(weight);
      });
    }
    const cliff = select(cliffSlot.greaterThanEqual(0), input.cliff.amount, float(0)).toVar();
    const layerTotal = dot(weights, vec4(1)).toVar();
    const cliffWeight = layerTotal.mul(cliff).toVar();
    const minWeight = max(layerTotal.mul(kMinLayerShare), float(0)).toVar();
    weights.assign(weights.mul(float(1).sub(cliff)));
    Loop(kCliffLayer + 1, ({ i }) => {
      const weight = select(i.equal(int(kCliffLayer)), cliffWeight, component(weights, i)).toVar();
      If(weight.greaterThan(minWeight), () => accumulateLayer(i, weight));
    });
    const painted = total.greaterThan(MIN_SPLAT_WEIGHT);
    const share = max(total, float(MIN_SPLAT_WEIGHT));
    const tint = kMacroOctaves.reduce<FloatNode>(
      (sum, { frequency, amplitude }) => sum.add(mx_noise_float(point.xz.mul(frequency)).mul(amplitude)),
      float(1)
    );

    return kSurface(
      select(painted, albedo.div(share), kAlbedo).mul(tint),
      select(painted, normalize(detail), vec3(0, 0, 1)),
      select(painted, orm.div(share), vec3(1, kDefaultRoughness, 0))
    );
  })();

  return {
    albedo: surface.get("albedo") as Vec3Node,
    detail: surface.get("detail") as Vec3Node,
    orm: surface.get("orm") as Vec3Node,
    materialArrays(arrays) {
      for (const map of MATERIAL_MAPS) {
        arrayNodes[map].value = arrays[map];
      }
    }
  };
}

function unchanged(
  sample: Vec4Node
): Vec4Node {
  return sample;
}

function uses(
  techniques: IntNode,
  technique: MaterialTechnique
): BoolNode {
  return techniques.bitAnd(int(MATERIAL_TECHNIQUE_BITS[technique])).notEqual(int(0));
}

function component(
  vector: Vec4Node,
  index: IntNode
): FloatNode {
  return select(
    index.equal(int(0)),
    vector.x,
    select(index.equal(int(1)), vector.y, select(index.equal(int(2)), vector.z, vector.w))
  );
}

function withComponent(
  vector: Vec4Node,
  index: IntNode,
  value: FloatNode
): Vec4Node {
  const mask = vec4From(
    SPLAT_CHANNEL_NAMES.map((_, channel) => select(index.equal(int(channel)), float(1), float(0)))
  );

  return mix(vector, vec4(value), mask);
}

function vec4From(
  [x, y, z, w]: FloatNode[]
): Vec4Node {
  return vec4(x, y, z, w);
}

function unpackNormal(
  sample: Vec4Node
): Vec3Node {
  return sample.rgb.mul(2).sub(1);
}
