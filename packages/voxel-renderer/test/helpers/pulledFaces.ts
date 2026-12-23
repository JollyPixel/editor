// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  FACE_TEMPLATE_LAYOUT,
  FACE_TEMPLATE_TEXELS,
  PULLED_AO_BITS,
  PULLED_CELL_BITS,
  PULLED_TEMPLATE_BITS,
  type PulledChunkGeometry
} from "../../src/view/meshing/index.ts";
import {
  AO_UNOCCLUDED,
  aoVertexByte
} from "../../src/view/meshing/ambientOcclusion.ts";

// CONSTANTS
const kCellMask = (1 << PULLED_CELL_BITS) - 1;
const kTemplateMask = (1 << PULLED_TEMPLATE_BITS) - 1;
const kAoMask = (1 << PULLED_AO_BITS) - 1;
const kTemplateFloats = FACE_TEMPLATE_TEXELS * 4;
const kUnorm16 = 65535;
const kSnorm8 = 127;
const kAoMaxLevel = 3;
const kQuadIndices = [0, 1, 2, 0, 2, 3];
const kBlendFloats = 8;

interface PulledBlendEntry {
  region: number[];
  width: number;
  strength: number;
  pattern: number;
  inverted: boolean;
}

export interface PulledFace {
  cell: number[];
  template: Float32Array;
  ao: number;
  flip: number;
  region: number[];
  normal: number[];
  neighbours: (PulledBlendEntry | null)[];
}

function toUnorm16(
  values: Float32Array
): number[] {
  return Array.from(values, (value) => Math.round(value * kUnorm16));
}

export function pulledFaces(
  geometry: PulledChunkGeometry
): PulledFace[] {
  const words = geometry.faces.image.data as Uint32Array;
  const templates = geometry.templates.texture.image.data as Float32Array;
  const regions = geometry.templates.regions.texture.image.data as Float32Array;
  const palette = (geometry.blends?.image.data ?? new Float32Array()) as Float32Array;

  return Array.from({ length: geometry.faceCount }, (_, face) => {
    const offset = face * geometry.faceWords;
    const [cell, packed, ...blends] = words.subarray(offset, offset + geometry.faceWords);
    const start = (packed & kTemplateMask) * kTemplateFloats;
    const template = templates.slice(start, start + kTemplateFloats);
    const region = template[FACE_TEMPLATE_LAYOUT.region * 4] * 4;
    const normal = FACE_TEMPLATE_LAYOUT.normal * 4;

    return {
      cell: [0, 1, 2].map((axis) => (cell >>> (PULLED_CELL_BITS * axis)) & kCellMask),
      template,
      ao: (packed >>> PULLED_TEMPLATE_BITS) & kAoMask,
      flip: packed >>> (PULLED_TEMPLATE_BITS + PULLED_AO_BITS),
      region: toUnorm16(regions.subarray(region, region + 4)),
      normal: Array.from(template.subarray(normal, normal + 3)),
      neighbours: blends
        .flatMap((word) => [0, 8, 16, 24].map((shift) => (word >>> shift) & 0xFF))
        .map((index) => (index === 0 ? null : blendEntry(palette, index)))
    };
  });
}

function blendEntry(
  palette: Float32Array,
  index: number
): PulledBlendEntry {
  const entry = palette.subarray(index * kBlendFloats, (index + 1) * kBlendFloats);
  const [width, strength, pattern, inverted] = entry.subarray(4);

  return {
    region: toUnorm16(entry.subarray(0, 4)),
    width,
    strength,
    pattern,
    inverted: inverted === 1
  };
}

export function expandPulled(
  geometry: THREE.BufferGeometry
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const faceShades: number[] = [];
  const indices: number[] = [];
  const faces = pulledFaces(geometry as PulledChunkGeometry);
  for (const [face, { cell, template, ao, flip, region, normal }] of faces.entries()) {
    const [offsetU, offsetV, scaleU, scaleV] = region;
    const axes = template[(FACE_TEMPLATE_LAYOUT.normal * 4) + 3];
    for (let corner = 0; corner < 4; corner++) {
      const source = (corner + flip) & 3;
      const [x, y, z, u] = template.subarray(source * 4, (source + 1) * 4);
      const v = template[(FACE_TEMPLATE_LAYOUT.uv * 4) + source];
      const local = [x, y, z];
      positions.push(...local.map((value, axis) => cell[axis] + value));
      normals.push(
        ...normal.map((value) => Math.round(value * kSnorm8)),
        ao === AO_UNOCCLUDED ?
          kSnorm8 :
          aoVertexByte(ao, local[axes % 4], local[Math.floor(axes / 4)])
      );
      uvs.push(
        Math.round(offsetU + (scaleU * u)),
        Math.round(offsetV + (scaleV * v))
      );
      faceShades.push(faceShade(ao));
    }
    indices.push(...kQuadIndices.map((index) => (face * 4) + index));
  }

  const expanded = new THREE.BufferGeometry();
  expanded.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  expanded.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(normals), 4, true));
  expanded.setAttribute("uv", new THREE.BufferAttribute(new Uint16Array(uvs), 2, true));
  expanded.setAttribute("faceShade", new THREE.Float32BufferAttribute(faceShades, 1));
  expanded.setIndex(indices);

  return expanded;
}

function faceShade(
  ao: number
): number {
  const sum = [0, 2, 4, 6].reduce((total, shift) => total + ((ao >>> shift) & 3), 0);

  return Math.round(sum / 4 * kSnorm8 / kAoMaxLevel) / kSnorm8;
}
