// Import Third-party Dependencies
import { withTimeout } from "@jolly-pixel/utils";

// Import Internal Dependencies
import type { ProfileCaptureRequest } from "../shell/protocol.ts";

// CONSTANTS
const kWarmupFrames = 10;

export interface FrameCapture {
  toJSON(): unknown;
}

export interface FrameRecordOptions {
  signal: AbortSignal;
}

export interface FrameRecorder {
  record(
    during: () => Promise<void>,
    options: FrameRecordOptions
  ): Promise<FrameCapture>;
}

export interface FrameLoop {
  readonly running: boolean;
}

export interface CapturedRuntime {
  readonly captures: FrameRecorder;
  readonly loop: FrameLoop;
  frames(count: number): Promise<void>;
}

export async function captureFrames(
  runtime: CapturedRuntime,
  request: ProfileCaptureRequest
): Promise<unknown> {
  if (!runtime.loop.running) {
    throw new Error("This editor is not on screen: show its tab in the studio.");
  }

  const stop = new AbortController();
  try {
    const capture = await withTimeout(
      warmThenRecord(runtime, request.frames, stop.signal),
      request.timeoutMs,
      "This editor stopped rendering before the capture ended: keep its tab on screen."
    );

    return capture.toJSON();
  }
  finally {
    stop.abort();
  }
}

async function warmThenRecord(
  runtime: CapturedRuntime,
  frames: number,
  signal: AbortSignal
): Promise<FrameCapture> {
  await runtime.frames(kWarmupFrames);

  return runtime.captures.record(() => runtime.frames(frames), { signal });
}
