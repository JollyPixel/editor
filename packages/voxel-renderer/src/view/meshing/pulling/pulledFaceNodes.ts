// Import Third-party Dependencies
import * as THREE from "three";
import type {
  Node,
  NodeMaterial
} from "three/webgpu";
import {
  float,
  floor,
  Fn,
  instanceIndex,
  int,
  ivec2,
  max,
  modelPosition,
  normalLocal,
  positionGeometry,
  positionPrevious,
  round,
  textureSize,
  uint,
  varying,
  vec2,
  vec3,
  vec4
} from "three/tsl";

// Import Internal Dependencies
import type { TileInputs } from "../../shading/tileShading.ts";
import { ChunkTextureNode } from "./ChunkTextureNode.ts";
import { chunkLight } from "./ChunkLightNode.ts";
import { texelLoad } from "../../shading/texelLoad.ts";
import {
  FACE_TEMPLATE_LAYOUT,
  FACE_TEMPLATE_TEXELS,
  FACE_TEMPLATES_PER_ROW,
  type FaceTemplateTable
} from "./FaceTemplateTable.ts";
import { FACE_REGIONS_PER_ROW } from "./FaceRegionTable.ts";
import {
  PULLED_AO_BITS,
  PULLED_BLEND_TEXELS,
  PULLED_CELL_BITS,
  PULLED_TEMPLATE_BITS,
  type PulledChunkGeometry
} from "./PulledChunkGeometry.ts";

// CONSTANTS
const kCellMask = (1 << PULLED_CELL_BITS) - 1;
const kTemplateMask = (1 << PULLED_TEMPLATE_BITS) - 1;
const kAoMask = (1 << PULLED_AO_BITS) - 1;
const kAoLevelBits = 2;
const kAoLevelMask = 0b11;
const kAoMaxLevel = 3;
const kShadeMax = 127;
const kBlendIndexBits = 8;
const kBlendIndexMask = (1 << kBlendIndexBits) - 1;
const kPlaceholder = new THREE.DataTexture(
  new Uint32Array(2),
  1,
  1,
  THREE.RGIntegerFormat,
  THREE.UnsignedIntType
);
const kMinimumLightWeight = 1e-4;
const kBlendPlaceholder = new THREE.DataTexture(
  new Float32Array(PULLED_BLEND_TEXELS * 4),
  PULLED_BLEND_TEXELS,
  1,
  THREE.RGBAFormat,
  THREE.FloatType
);

type FloatNode = Node<"float">;
type Vec2Node = Node<"vec2">;
type Vec3Node = Node<"vec3">;
type Vec4Node = Node<"vec4">;

export interface PulledFaceNodes {
  position: Vec3Node;
  normal: Vec3Node;
  uv: Vec2Node;
  region: Vec4Node;
  faceRect: Vec4Node;
  brightness: FloatNode;
  faceBrightness: FloatNode;
  /**
   * Template vertex along the face's AO `u` and `v` axes.
   */
  plane: Vec2Node;
  /**
   * World cell along `u`, `v` and the face's normal axis.
   */
  cell: Vec3Node;
  blendIndices: readonly [Vec4Node, Vec4Node];
  light: Vec3Node;
}

class ChunkFaceNode extends ChunkTextureNode {
  constructor(
    value: THREE.Texture = kPlaceholder,
    uvNode: Node | null = null,
    levelNode: Node | null = null,
    biasNode: Node | null = null
  ) {
    super(value, uvNode, levelNode, biasNode);
  }

  protected pick(
    geometry: PulledChunkGeometry | null
  ): THREE.Texture {
    return geometry?.faces ?? kPlaceholder;
  }
}

class ChunkBlendNode extends ChunkTextureNode {
  constructor(
    value: THREE.Texture = kBlendPlaceholder,
    uvNode: Node | null = null,
    levelNode: Node | null = null,
    biasNode: Node | null = null
  ) {
    super(value, uvNode, levelNode, biasNode);
  }

  protected pick(
    geometry: PulledChunkGeometry | null
  ): THREE.Texture {
    return geometry?.blends ?? kBlendPlaceholder;
  }
}

export function pulledFaceNodes(
  templates: FaceTemplateTable,
  lightSpan: FloatNode = float(1),
  tileRepeat = 1
): PulledFaceNodes {
  const faces = new ChunkFaceNode();
  const face = int(instanceIndex);
  const size = textureSize(faces, int(0));
  const width = int(size.x);
  const data = texelLoad(faces, ivec2(face.mod(width), face.div(width)));
  const cell = uint(data.x);
  const packed = uint(data.y);

  const template = int(packed.bitAnd(uint(kTemplateMask)));
  const ao = packed.shiftRight(uint(PULLED_TEMPLATE_BITS)).bitAnd(uint(kAoMask));
  const flip = packed.shiftRight(uint(PULLED_TEMPLATE_BITS + PULLED_AO_BITS));
  const corner = uint(positionGeometry.x).add(flip).bitAnd(uint(3));

  const column = template.mod(int(FACE_TEMPLATES_PER_ROW))
    .mul(int(FACE_TEMPLATE_TEXELS));
  const row = template.div(int(FACE_TEMPLATES_PER_ROW));
  function texel(
    offset: Node<"int">
  ): Vec4Node {
    return texelLoad(templates.node, ivec2(column.add(offset), row));
  }

  const vertex = texel(int(corner));
  const vs = texel(int(FACE_TEMPLATE_LAYOUT.uv));
  const normal = texel(int(FACE_TEMPLATE_LAYOUT.normal));
  const cornerMask = oneHot(corner);
  const local = vertex.xyz;
  const axes = int(normal.w);
  const uAxis = axisMask(axes.mod(int(4)));
  const vAxis = axisMask(axes.div(int(4)));
  const plane = vec2(local.dot(uAxis), local.dot(vAxis));
  const cellPosition = vec3(
    float(cell.bitAnd(uint(kCellMask))),
    float(cell.shiftRight(uint(PULLED_CELL_BITS)).bitAnd(uint(kCellMask))),
    float(cell.shiftRight(uint(PULLED_CELL_BITS * 2)).bitAnd(uint(kCellMask)))
  );
  const worldCell = cellPosition.add(round(modelPosition));
  const regionId = int(texel(int(FACE_TEMPLATE_LAYOUT.region)).x);
  const region = texelLoad(
    templates.regions.node,
    ivec2(
      regionId.mod(int(FACE_REGIONS_PER_ROW)),
      regionId.div(int(FACE_REGIONS_PER_ROW))
    )
  );
  const faceUv = vec2(vertex.w, vs.dot(cornerMask));
  const tileUv = tileRepeat === 1 ? faceUv : faceUv.mul(tileRepeat);
  const position = cellPosition.add(local);

  return {
    position,
    normal: normal.xyz,
    uv: region.xy.add(region.zw.mul(tileUv)),
    region,
    faceRect: texel(int(FACE_TEMPLATE_LAYOUT.faceRect)),
    brightness: shade(ao, plane),
    faceBrightness: faceShade(ao),
    plane,
    cell: vec3(
      worldCell.dot(uAxis),
      worldCell.dot(vAxis),
      worldCell.dot(vec3(1).sub(uAxis).sub(vAxis))
    ),
    blendIndices: [
      decodeBlendIndices(uint(data.z)),
      decodeBlendIndices(uint(data.w))
    ],
    light: blockLightAt(position, normal.xyz, lightSpan)
  };
}

export interface VertexPullingOptions {
  blended?: boolean;
  lightSpan?: FloatNode;
  tileRepeat?: number;
}

export function enableVertexPulling(
  material: THREE.Material,
  templates: FaceTemplateTable,
  options: VertexPullingOptions = {}
): TileInputs {
  const { blended = false, lightSpan, tileRepeat } = options;
  const nodes = pulledFaceNodes(templates, lightSpan, tileRepeat);

  const positioning: Partial<Pick<NodeMaterial, "positionNode" | "castShadowPositionNode">> = {
    positionNode: Fn(() => {
      normalLocal.assign(nodes.normal);
      positionPrevious.assign(nodes.position);

      return nodes.position;
    })(),
    castShadowPositionNode: nodes.position
  };
  Object.assign(material, positioning);

  const inputs: TileInputs = {
    uv: varying(nodes.uv),
    region: varying(nodes.region),
    vertexRegion: nodes.region,
    vertexFaceRect: nodes.faceRect,
    brightness: centroid(nodes.brightness).clamp(0, 1),
    faceBrightness: centroid(nodes.faceBrightness).clamp(0, 1),
    light: centroid(nodes.light)
  };
  if (blended) {
    inputs.blend = {
      plane: centroid(nodes.plane).clamp(0, 1),
      cell: centroid(nodes.cell),
      indices: [
        varying(nodes.blendIndices[0]),
        varying(nodes.blendIndices[1])
      ],
      palette: new ChunkBlendNode()
    };
  }

  return inputs;
}

function centroid<TNodeType>(
  node: Node<TNodeType>
): Node<TNodeType> {
  return varying(node).setInterpolation(
    THREE.InterpolationSamplingType.PERSPECTIVE,
    THREE.InterpolationSamplingMode.CENTROID
  );
}

function blockLightAt(
  position: Vec3Node,
  normal: Vec3Node,
  span: FloatNode
): Vec3Node {
  const uvw = position.add(normal.mul(0.5)).add(1).div(span);
  const light = chunkLight(uvw);

  return light.rgb.div(max(light.a, float(kMinimumLightWeight)));
}

function decodeBlendIndices(
  word: Node<"uint">
): Vec4Node {
  function index(
    slot: number
  ): FloatNode {
    return float(
      word.shiftRight(uint(slot * kBlendIndexBits)).bitAnd(uint(kBlendIndexMask))
    );
  }

  return vec4(index(0), index(1), index(2), index(3));
}

function oneHot(
  index: Node<"uint">
): Vec4Node {
  return vec4(
    float(index.equal(uint(0))),
    float(index.equal(uint(1))),
    float(index.equal(uint(2))),
    float(index.equal(uint(3)))
  );
}

function shade(
  ao: Node<"uint">,
  plane: Vec2Node
): FloatNode {
  const u = plane.x;
  const v = plane.y;
  const c00 = level(ao, 0);
  const c10 = level(ao, 1);
  const c01 = level(ao, 2);
  const c11 = level(ao, 3);
  const iu = float(1).sub(u);
  const iv = float(1).sub(v);
  const mixed = iu.mul(iv).mul(c00)
    .add(u.mul(iv).mul(c10))
    .add(iu.mul(v).mul(c01))
    .add(u.mul(v).mul(c11));

  return quantizeShade(mixed);
}

function faceShade(
  ao: Node<"uint">
): FloatNode {
  const sum = level(ao, 0)
    .add(level(ao, 1))
    .add(level(ao, 2))
    .add(level(ao, 3));

  return quantizeShade(sum.mul(0.25));
}

function quantizeShade(
  value: FloatNode
): FloatNode {
  return floor(value.mul(kShadeMax / kAoMaxLevel).add(0.5)).div(kShadeMax);
}

function level(
  ao: Node<"uint">,
  corner: number
): FloatNode {
  return float(
    ao.shiftRight(uint(corner * kAoLevelBits)).bitAnd(uint(kAoLevelMask))
  );
}

function axisMask(
  axis: Node<"int">
): Vec3Node {
  return vec3(
    float(axis.equal(int(0))),
    float(axis.equal(int(1))),
    float(axis.equal(int(2)))
  );
}
