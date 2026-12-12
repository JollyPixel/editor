// Import Third-party Dependencies
import type { CaptureComparison } from "@jolly-pixel/profiler";
import { STUDIO_CAPTURE_MAX_FRAMES } from "@jolly-pixel/server";
import type { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod";

// Import Internal Dependencies
import type { GolemSession } from "../GolemSession.ts";
import type { GolemCapture } from "../../profiler/GolemProfiler.ts";
import { jsonResult } from "./results.ts";

// CONSTANTS
const kDefaultFrames = 120;
const kSlowestSpans = 10;
const kGuide = "jollypixel://docs/profiler/reading-captures.md";
const kCaptureId = z.string()
  .describe("A captureId profile_capture answered.");

export function registerProfileTools(
  server: McpServer,
  session: GolemSession
): void {
  server.registerTool(
    "profile_capture",
    {
      description: "Record the next frames of an asset's editor, or of the " +
        "game in \"Play with profiler\", in your owner's studio, and answer " +
        "a summary of its metrics, frame times and slowest spans (render " +
        "passes, long frames), with a captureId for profile_compare. The " +
        "editor must be open and on screen in their studio. Read " +
        `${kGuide} before drawing conclusions.`,
      inputSchema: z.object({
        assetId: z.string()
          .optional()
          .describe("The asset whose editor to profile. Leave it out to profile " +
            "the game of a running \"Play with profiler\"."),
        frames: z.int()
          .min(1)
          .max(STUDIO_CAPTURE_MAX_FRAMES)
          .default(kDefaultFrames)
          .describe("Frames to record, after 10 warm-up frames in an editor.")
      }),
      annotations: {
        readOnlyHint: true
      }
    },
    async({ assetId, frames }) => {
      const golem = await session.golem();
      const captured = await golem.profiler.capture(
        assetId === undefined ? { kind: "play" } : { kind: "asset", assetId },
        frames
      );

      return jsonResult(rounded(describeCapture(captured)));
    }
  );

  server.registerTool(
    "profile_compare",
    {
      description: "Compare two captures of the same target, such as before " +
        "and after one change: answers the frame time and each metric that " +
        "changed beyond noise, and the ids of those within noise. Keep " +
        "everything else the same between both captures.",
      inputSchema: z.object({
        before: kCaptureId,
        after: kCaptureId
      }),
      annotations: {
        readOnlyHint: true
      }
    },
    async({ before, after }) => {
      const golem = await session.golem();

      return jsonResult(rounded(describeComparison(golem.profiler.compare(before, after))));
    }
  );
}

function describeCapture(
  captured: GolemCapture
): unknown {
  const { capture } = captured;
  const summary = capture.summary();

  return {
    captureId: captured.id,
    target: captured.target,
    duration: capture.duration,
    frameCount: capture.frames.length,
    frames: summary.frames,
    metrics: capture.metrics
      .filter((metric) => summary.metrics[metric.id] !== undefined)
      .map((metric) => {
        return {
          id: metric.id,
          label: metric.label,
          group: metric.group,
          unit: metric.unit,
          better: metric.better,
          ...summary.metrics[metric.id]
        };
      }),
    slowestSpans: capture.slowestSpans(kSlowestSpans)
  };
}

function describeComparison(
  comparison: CaptureComparison
): unknown {
  return {
    frames: comparison.frames,
    changed: comparison.metrics.filter((change) => !change.withinNoise),
    withinNoise: comparison.metrics
      .filter((change) => change.withinNoise)
      .map((change) => change.id)
  };
}

function rounded(
  value: unknown
): unknown {
  return JSON.parse(JSON.stringify(value, (_key, item: unknown) => (
    typeof item === "number" && !Number.isInteger(item) ?
      Math.round(item * 1_000) / 1_000 :
      item
  )));
}
