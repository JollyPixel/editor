// Import Third-party Dependencies
import {
  terrainManifest,
  type ChunkContents,
  type ChunkCoord,
  type TerrainManifest,
  type TerrainModelReader
} from "@jolly-pixel/terrain.renderer";
import * as z from "zod/mini";

// Import Internal Dependencies
import { ChunkPart } from "../model/ChunkPart.ts";
import {
  terrainFile,
  terrainFileManifest,
  terrainFileSchema
} from "./terrainFile.ts";

// CONSTANTS
export const TERRAIN_PACK_CONTENT_TYPE = "application/octet-stream";
const kHeaderLengthBytes = Uint32Array.BYTES_PER_ELEMENT;
const kHeaderSchema = z.object({
  terrain: terrainFileSchema,
  parts: z.array(z.tuple([z.string(), z.number()]))
});

export class TerrainPack {
  readonly manifest: TerrainManifest;

  #parts: ReadonlyMap<string, Uint8Array>;

  static capture(
    model: TerrainModelReader
  ): TerrainPack {
    const manifest = terrainManifest(model);
    const parts = new Map<string, Uint8Array>();
    for (const part of manifest.chunks.flatMap(ChunkPart.listed)) {
      const content = part.encode(model.terrain);
      if (content === null) {
        throw new RangeError(`Chunk part "${part.id}" is not loaded.`);
      }
      parts.set(part.id, content);
    }

    return new TerrainPack(manifest, parts);
  }

  static parse(
    bytes: Uint8Array
  ): TerrainPack {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = kHeaderLengthBytes + view.getUint32(0, true);
    const header = kHeaderSchema.parse(
      JSON.parse(new TextDecoder().decode(bytes.subarray(kHeaderLengthBytes, offset)))
    );
    const parts = new Map<string, Uint8Array>();
    for (const [partId, length] of header.parts) {
      parts.set(partId, bytes.subarray(offset, offset + length));
      offset += length;
    }
    if (offset !== bytes.byteLength) {
      throw new RangeError(`A terrain pack of ${offset} bytes holds ${bytes.byteLength}.`);
    }

    return new TerrainPack(terrainFileManifest(header.terrain), parts);
  }

  private constructor(
    manifest: TerrainManifest,
    parts: ReadonlyMap<string, Uint8Array>
  ) {
    this.manifest = manifest;
    this.#parts = parts;
  }

  chunk(
    coord: ChunkCoord
  ): ChunkContents | null {
    if (!this.#parts.has(new ChunkPart(coord, "heights").id)) {
      return null;
    }

    const contents = ChunkPart.assemble(coord, this.#parts);
    if (contents === null) {
      throw new RangeError(`Chunk ${coord.key} is damaged in its terrain pack.`);
    }

    return contents;
  }

  toBytes(): Uint8Array {
    const header = new TextEncoder().encode(JSON.stringify({
      terrain: terrainFile(this.manifest),
      parts: Array.from(this.#parts, ([partId, content]) => [partId, content.byteLength])
    }));
    const length = Array.from(this.#parts.values()).reduce(
      (total, content) => total + content.byteLength,
      kHeaderLengthBytes + header.byteLength
    );
    const bytes = new Uint8Array(length);
    new DataView(bytes.buffer).setUint32(0, header.byteLength, true);
    bytes.set(header, kHeaderLengthBytes);
    let offset = kHeaderLengthBytes + header.byteLength;
    for (const content of this.#parts.values()) {
      bytes.set(content, offset);
      offset += content.byteLength;
    }

    return bytes;
  }
}
