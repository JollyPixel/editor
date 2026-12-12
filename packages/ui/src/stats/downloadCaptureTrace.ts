// Import Third-party Dependencies
import type { Capture } from "@jolly-pixel/profiler";

export interface DownloadCaptureTraceOptions {
  /**
   * @default "JollyPixel"
   */
  processName?: string;
  /**
   * @default "profile"
   */
  filePrefix?: string;
}

export function downloadCaptureTrace(
  capture: Capture,
  options: DownloadCaptureTraceOptions = {}
): void {
  const stamp = new Date(capture.startedAt).toISOString().replaceAll(":", "-");
  const blob = new Blob(
    [JSON.stringify(capture.toChromeTrace(options.processName))],
    { type: "application/json" }
  );
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${options.filePrefix ?? "profile"}-${stamp}.json`;
  link.click();
  URL.revokeObjectURL(url);
}
