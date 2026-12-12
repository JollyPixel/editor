// Import Third-party Dependencies
import {
  downloadCaptureTrace,
  type TimingRow
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/capture-timeline";
import "@jolly-pixel/ui/elements/timing-table";

// CONSTANTS
const kGpuNote = "CPU times only: open the editor with ?gpu-time to measure GPU times.";
const kCaptureKey = "capture";

export type ProfilerCapture = NonNullable<HTMLElementTagNameMap["jolly-capture-timeline"]["capture"]>;

export interface ProfilerPasses {
  readonly gpuTimed: boolean;
  retain(): () => void;
  timings(): readonly TimingRow[];
}

export interface ProfilerFlushes {
  subscribe(listener: () => void): () => void;
}

export interface PassesPaneSource {
  passes: ProfilerPasses;
  flushes: ProfilerFlushes;
}

export interface PassesPaneOptions extends PassesPaneSource {
  signal: AbortSignal;
}

export function mountPassesPane(
  pane: HTMLElement,
  group: HTMLElement,
  options: PassesPaneOptions
): void {
  const { passes, flushes, signal } = options;
  const table = document.createElement("jolly-timing-table");
  table.empty = "No pass rendered yet.";
  pane.append(table);

  let release: (() => void) | null = null;
  function sync(): void {
    const visible = table.checkVisibility();
    if (visible) {
      release ??= passes.retain();
      table.rows = passes.timings();
      table.note = passes.gpuTimed ? "" : kGpuNote;
    }
    else {
      release?.();
      release = null;
    }
  }
  function syncAfterRender(): void {
    setTimeout(sync);
  }

  const unsubscribe = flushes.subscribe(sync);
  group.addEventListener("jolly-tab-change", syncAfterRender);
  signal.addEventListener("abort", () => {
    unsubscribe();
    group.removeEventListener("jolly-tab-change", syncAfterRender);
    release?.();
    release = null;
    table.remove();
  }, { once: true });
  syncAfterRender();
}

export function mountCapturePane(
  pane: HTMLElement,
  group: HTMLElement,
  signal: AbortSignal
): (capture: ProfilerCapture) => void {
  const timeline = document.createElement("jolly-capture-timeline");
  const exportButton = document.createElement("jolly-button");
  exportButton.slot = "actions";
  exportButton.icon = "export";
  exportButton.textContent = "Export";
  exportButton.title = "Download the capture as a Chrome trace";
  exportButton.hidden = true;
  exportButton.addEventListener("click", () => {
    if (timeline.capture !== null) {
      downloadCaptureTrace(timeline.capture, { processName: document.title || undefined });
    }
  });
  pane.append(timeline);
  group.append(exportButton);
  signal.addEventListener("abort", () => {
    timeline.remove();
    exportButton.remove();
  }, { once: true });

  return (capture) => {
    timeline.capture = capture;
    exportButton.hidden = false;
    group.setAttribute("active", kCaptureKey);
  };
}
