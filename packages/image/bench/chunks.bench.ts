// Import Third-party Dependencies
import {
  batched,
  defineSuite,
  runSuites
} from "@jolly-pixel/bench";

// Import Internal Dependencies
import {
  hasPngSignature,
  readChunks,
  writePng,
  type PngChunk
} from "../src/png/chunks.ts";
import {
  readHeader,
  writeHeader,
  type PngHeader
} from "../src/png/header.ts";
import { createPng } from "./_fixtures.ts";

// CONSTANTS
const kSize = 256;

const suite = defineSuite("png / chunks and header", (bench) => {
  const png = createPng(kSize, 6);
  const chunks: PngChunk[] = [...readChunks(png)];
  const header: PngHeader = {
    width: kSize,
    height: kSize,
    bitDepth: 8,
    colorType: 6
  };
  const ihdr = writeHeader(header);
  let sink = 0;

  bench
    .add("hasPngSignature", batched(() => {
      sink ^= Number(hasPngSignature(png));
    }))
    .add(`readChunks / ${chunks.length} chunks`, batched(() => {
      for (const chunk of readChunks(png)) {
        sink ^= chunk.data.length;
      }
    }))
    .add(`writePng / ${chunks.length} chunks`, batched(() => {
      sink ^= writePng(chunks).length;
    }))
    .add("readHeader", batched(() => {
      sink ^= readHeader(ihdr).width;
    }))
    .add("writeHeader", batched(() => {
      sink ^= writeHeader(header).length;
    }));

  return () => {
    if (sink === -1) {
      console.log(sink);
    }
  };
});

export default suite;

if (import.meta.main) {
  await runSuites([suite]);
}
