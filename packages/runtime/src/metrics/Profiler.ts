// Import Third-party Dependencies
import {
  CaptureRecorder,
  type Capture,
  type MetricDefinition,
  type StatsRecorder
} from "@jolly-pixel/profiler";
import type { StatsBoardElement } from "@jolly-pixel/ui";
import {
  formatClock,
  formatCount
} from "@jolly-pixel/utils";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/stats-board";

export interface ProfilerOptions {
  /**
   * The `jolly-pane` that receives the readout. Its owner shows and hides it.
   */
  target: HTMLElement;
  /**
   * The element whose `actions` slot receives the Record action and the
   * recording status, such as the `jolly-pane-group` holding `target`.
   * @default target
   */
  actions?: HTMLElement;
  /**
   * Keeps only the metrics it returns `true` for, including the ones
   * registered after mounting.
   */
  filter?: (definition: MetricDefinition) => boolean;
  /**
   * Receives each recording once stopped.
   * @default downloads it as a Chrome trace
   */
  onCapture?: (capture: Capture) => void;
  /**
   * Called when a recording starts or stops.
   */
  onRecordingChange?: (recording: boolean) => void;
  /**
   * Unmounts the profiler once aborted, even before the mount resolves.
   */
  signal?: AbortSignal;
}

export class Profiler {
  readonly element: StatsBoardElement;

  #record: HTMLElementTagNameMap["jolly-button"];
  #status: HTMLSpanElement;
  #recorder: StatsRecorder;
  #captures: CaptureRecorder;
  #onCapture: (capture: Capture) => void;
  #onRecordingChange: (recording: boolean) => void;
  #unsubscribe: (() => void) | null = null;

  constructor(
    recorder: StatsRecorder,
    options: ProfilerOptions
  ) {
    this.#recorder = recorder;
    this.#captures = new CaptureRecorder(recorder);
    this.#onCapture = options.onCapture ?? downloadTrace;
    this.#onRecordingChange = options.onRecordingChange ?? (() => undefined);

    const board = document.createElement("jolly-stats-board");
    board.recorder = recorder;
    board.filter = options.filter;
    this.element = board;

    this.#status = document.createElement("span");
    this.#status.slot = "actions";
    this.#status.setAttribute("role", "status");

    this.#record = document.createElement("jolly-button");
    this.#record.slot = "actions";
    this.#record.addEventListener("click", () => this.#toggleRecording());
    this.#renderRecord();

    (options.actions ?? options.target).append(this.#status, this.#record);
    options.target.append(board);
  }

  get recording(): boolean {
    return this.#captures.recording;
  }

  record(): void {
    if (this.recording) {
      return;
    }

    this.#captures.start();
    this.#unsubscribe = this.#recorder.subscribe(() => this.#renderStatus());
    this.#renderRecord();
    this.#onRecordingChange(true);
  }

  stop(): Capture {
    const capture = this.#captures.stop();
    this.#unsubscribe?.();
    this.#unsubscribe = null;
    this.#renderRecord();
    this.#onRecordingChange(false);

    return capture;
  }

  dispose(): void {
    this.#unsubscribe?.();
    this.#unsubscribe = null;
    this.#captures.dispose();
    this.#record.remove();
    this.#status.remove();
    this.element.remove();
  }

  #toggleRecording(): void {
    if (this.recording) {
      this.#onCapture(this.stop());
    }
    else {
      this.record();
    }
  }

  #renderRecord(): void {
    const recording = this.#captures.recording;
    this.#record.textContent = recording ? "Stop" : "Record";
    this.#record.icon = recording ? "stop" : "record";
    this.#record.pressed = recording;
    this.#record.title = recording ?
      "Stop recording and export the capture" :
      "Record metrics until stopped";
    this.#renderStatus();
  }

  #renderStatus(): void {
    const recording = this.#captures.recording;
    this.#status.hidden = !recording;
    this.#status.textContent = recording ?
      `${formatClock(this.#captures.elapsed)} · ${formatCount(this.#captures.sampleCount, "sample")}` :
      "";
  }
}

function downloadTrace(
  capture: Capture
): void {
  const stamp = new Date(capture.startedAt).toISOString().replaceAll(":", "-");
  const blob = new Blob(
    [JSON.stringify(capture.toChromeTrace(document.title || undefined))],
    { type: "application/json" }
  );
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `profile-${stamp}.json`;
  link.click();
  URL.revokeObjectURL(url);
}
