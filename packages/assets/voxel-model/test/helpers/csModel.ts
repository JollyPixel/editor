// Import Node.js Dependencies
import { Buffer } from "node:buffer";

// CONSTANTS
export const TRANSPARENT_PNG_64X32 = new Uint8Array(Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAEAAAAAgCAYAAACinX6EAAAAHklEQVR4nO3BAQ0AAADCoPdPbQ8HFAAAAAAAAADwbiAgAAFXlYP5" +
  "AAAAAElFTkSuQmCC",
  "base64"
));
const kFaceCount = 6;

type Vector3 = [number, number, number];

export interface CsNodeSpec {
  id: number;
  parentId?: number;
  name?: string;
  position?: Vector3;
  offset?: Vector3;
  stretch?: Vector3;
  orientation?: [number, number, number, number];
  size?: Vector3;
  faces?: [number, number][];
  flags?: number[];
}

export interface CsModelSpec {
  version?: number;
  nodes: CsNodeSpec[];
  texture?: Uint8Array;
}

function toBytes(
  values: ArrayBufferView
): Uint8Array {
  return new Uint8Array(values.buffer, values.byteOffset, values.byteLength);
}

export function csModelBytes(
  spec: CsModelSpec
): Uint8Array {
  const { version = 5, nodes, texture = TRANSPARENT_PNG_64X32 } = spec;

  return new Uint8Array(Buffer.concat([
    Uint8Array.of(0),
    toBytes(Uint16Array.of(version, nodes.length + 1, nodes.length)),
    ...nodes.map(nodeBytes),
    toBytes(Int32Array.of(texture.byteLength)),
    texture,
    Uint8Array.of(0, 0)
  ]));
}

function nodeBytes(
  node: CsNodeSpec
): Uint8Array {
  const {
    id,
    parentId = -1,
    name = `node ${id}`,
    position = [0, 0, 0],
    offset = [0, 0, 0],
    stretch = [1, 1, 1],
    orientation = [1, 0, 0, 0],
    size = [16, 16, 16],
    faces = Array.from({ length: kFaceCount }, () => [0, 0]),
    flags = Array.from({ length: kFaceCount }, () => 0)
  } = node;
  const encodedName = new TextEncoder().encode(name);

  return Buffer.concat([
    toBytes(Int16Array.of(id, parentId)),
    Uint8Array.of(encodedName.byteLength),
    encodedName,
    toBytes(Float32Array.of(...position, ...offset, ...stretch, ...orientation)),
    toBytes(Uint16Array.from(size)),
    Uint8Array.of(0),
    toBytes(Int32Array.from(faces.flat())),
    Uint8Array.from(flags)
  ]);
}
