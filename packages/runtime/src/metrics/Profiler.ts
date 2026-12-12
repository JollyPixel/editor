// Import Third-party Dependencies
import {
  CaptureRecorder,
  type Capture,
  type MetricDefinition,
  type StatsRecorder
} from "@jolly-pixel/profiler";
import type { StatsBoardElement } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/stats-board";

export interface ProfilerOptions {
  /**
   * The `jolly-pane` that receives the readout and the Record action. Its
   * owner shows and hides it.
   */
  target: HTMLElement;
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
   * Unmounts the profiler once aborted, even before the mount resolves.
   */
  signal?: AbortSignal;
}

export class Profiler {
  readonly element: StatsBoardElement;

  #record: HTMLElementTagNameMap["jolly-button"];
  #captures: CaptureRecorder;
  #onCapture: (capture: Capture) => void;

  constructor(
    recorder: StatsRecorder,
    options: ProfilerOptions
  ) {
    this.#captures = new CaptureRecorder(recorder);
    this.#onCapture = options.onCapture ?? downloadTrace;

    const board = document.createElement("jolly-stats-board");
    board.recorder = recorder;
    board.filter = options.filter;
    this.element = board;

    this.#record = document.createElement("jolly-button");
    this.#record.slot = "actions";
    this.#record.addEventListener("click", () => this.#toggleRecording());
    this.#renderRecord();

    options.target.append(this.#record, board);
  }

  get recording(): boolean {
    return this.#captures.recording;
  }

  record(): void {
    this.#captures.start();
    this.#renderRecord();
  }

  stop(): Capture {
    const capture = this.#captures.stop();
    this.#renderRecord();

    return capture;
  }

  dispose(): void {
    this.#captures.dispose();
    this.#record.remove();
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
    this.#record.label = recording ? "Stop" : "Record";
    this.#record.icon = recording ? "stop" : undefined;
    this.#record.pressed = recording;
    this.#record.title = recording ?
      "Stop recording and export the capture" :
      "Record metrics until stopped";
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
