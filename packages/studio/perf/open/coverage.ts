// Import Node.js Dependencies
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

// Import Third-party Dependencies
import type { CDPSession } from "@playwright/test";

// Import Internal Dependencies
import { BenchBrowser } from "../studio/BenchBrowser.ts";
import { BenchEditors } from "../studio/BenchEditors.ts";
import {
  DEFAULT_SETTLE_MS,
  MODE_FLAG,
  splitList
} from "../common/flags.ts";
import { MarkdownTable } from "../report/MarkdownTable.ts";
import { STUDIO_URL } from "../studio/StudioPage.ts";
import { COMPILE_HINT } from "../../vite/compileHints.ts";

// CONSTANTS
const kChunk = /\/assets\/(?<file>[^/?#]+\.js)$/;

interface FunctionRange {
  startOffset: number;
  endOffset: number;
  count: number;
}

interface FunctionCoverage {
  ranges: FunctionRange[];
}

interface ScriptCoverage {
  url: string;
  functions: FunctionCoverage[];
}

interface ChunkUse {
  bytes: number;
  usedBytes: number;
}

type EditorChunkUses = Record<string, ChunkUse>;

interface ChunkSummary {
  file: string;
  bytes: number;
  ratios: number[];
  hinted: boolean;
}

const { values: args } = parseArgs({
  options: {
    editors: {
      type: "string",
      default: "voxel-map,voxel-model,pixel-art,scene,sound,model,environment,script"
    },
    mode: { type: "string", default: "offline" },
    settle: { type: "string", default: String(DEFAULT_SETTLE_MS) },
    base: { type: "string", default: STUDIO_URL },
    top: { type: "string", default: "40" },
    out: { type: "string", default: "perf-results/coverage.json" }
  }
});

const editors = (await BenchEditors.read()).select(splitList(args.editors));
const report: Record<string, EditorChunkUses> = {};
for (const editor of editors) {
  const bench = await BenchBrowser.launch();
  const studio = await bench.newStudioPage({
    base: args.base,
    mode: MODE_FLAG.parse(args.mode)
  });
  await studio.open();
  await studio.waitUntilOpenable(editor);

  const session = await studio.page.context().newCDPSession(studio.page);
  await session.send("Profiler.enable");
  await session.send("Profiler.startPreciseCoverage", {
    callCount: false,
    detailed: false
  });
  await resetCoverage(session);
  await studio.openEditor(editor);
  await studio.page.waitForTimeout(Number(args.settle));
  report[editor.name] = chunkUses(await takeCoverage(session));
  await bench.close();
}

mkdirSync(path.dirname(args.out), { recursive: true });
writeFileSync(args.out, JSON.stringify(report, null, 2));
console.info(chunkTable(await largestChunks(report, Number(args.top))));
console.info(args.out);

async function resetCoverage(
  session: CDPSession
): Promise<void> {
  await session.send("Profiler.takePreciseCoverage");
}

async function takeCoverage(
  session: CDPSession
): Promise<ScriptCoverage[]> {
  const { result } = await session.send("Profiler.takePreciseCoverage");

  return result;
}

function chunkUses(
  scripts: Iterable<ScriptCoverage>
): EditorChunkUses {
  const uses: EditorChunkUses = {};
  for (const script of scripts) {
    const file = kChunk.exec(script.url)?.groups?.file;
    if (file === undefined || script.functions.length === 0) {
      continue;
    }

    const use = usedBytes(script);
    const previous = uses[file];
    if (previous === undefined || use.usedBytes > previous.usedBytes) {
      uses[file] = use;
    }
  }

  return uses;
}

function usedBytes(
  script: ScriptCoverage
): ChunkUse {
  const ranges = script.functions
    .flatMap((fn) => fn.ranges)
    .toSorted((left, right) => left.startOffset - right.startOffset || right.endOffset - left.endOffset);
  const bytes = ranges[0].endOffset;
  const painted = new Uint8Array(bytes);
  for (const range of ranges) {
    painted.fill(range.count > 0 ? 1 : 0, range.startOffset, range.endOffset);
  }

  return {
    bytes,
    usedBytes: painted.reduce((sum, used) => sum + used, 0)
  };
}

async function largestChunks(
  report: Record<string, EditorChunkUses>,
  top: number
): Promise<ChunkSummary[]> {
  const usesByFile = Map.groupBy(
    Object.values(report).flatMap((editorUses) => Object.entries(editorUses)),
    ([file]) => file
  );
  const largest = [...usesByFile]
    .map(([file, entries]) => {
      const uses = entries.map(([, use]) => use);

      return {
        file,
        bytes: uses[0].bytes,
        ratios: uses.map((use) => use.usedBytes / use.bytes)
      };
    })
    .toSorted((left, right) => right.bytes - left.bytes)
    .slice(0, top);

  return Promise.all(
    largest.map(async(chunk) => {
      return {
        ...chunk,
        hinted: await isHinted(chunk.file)
      };
    })
  );
}

async function isHinted(
  file: string
): Promise<boolean> {
  const response = await fetch(new URL(`assets/${file}`, args.base));

  return (await response.text()).startsWith(COMPILE_HINT);
}

function chunkTable(
  chunks: Iterable<ChunkSummary>
): string {
  const table = new MarkdownTable(
    ["chunk", "KiB", "editors", "least used %", "most used %", "hinted"],
    { fractionDigits: 0 }
  );
  for (const { file, bytes, ratios, hinted } of chunks) {
    table.add([
      file,
      bytes / 1024,
      ratios.length,
      Math.min(...ratios) * 100,
      Math.max(...ratios) * 100,
      hinted ? "yes" : ""
    ]);
  }

  return table.toString();
}
