// Import Third-party Dependencies
import {
  compareCaptures,
  parseCapture,
  type Capture,
  type CaptureComparison
} from "@jolly-pixel/profiler";
import type { StudioTarget } from "@jolly-pixel/server";
import type {
  StudioAskOptions,
  StudioRequestClient
} from "@jolly-pixel/server/client";

// Import Internal Dependencies
import { UnknownCaptureError } from "./errors/UnknownCaptureError.ts";

// CONSTANTS
export const GOLEM_KEPT_CAPTURES = 8;

export type StudioAsker = Pick<StudioRequestClient, "ask" | "dispose">;

export interface GolemCapture {
  readonly id: string;
  readonly target: StudioTarget;
  readonly capture: Capture;
}

export class GolemProfiler implements Disposable {
  readonly #studio: StudioAsker;
  readonly #captures = new Map<string, GolemCapture>();
  #nextId = 1;

  constructor(
    studio: StudioAsker
  ) {
    this.#studio = studio;
  }

  async capture(
    target: StudioTarget,
    frames: number,
    options: StudioAskOptions = {}
  ): Promise<GolemCapture> {
    const json = await this.#studio.ask({
      action: "capture",
      target,
      frames
    }, options);
    const captured: GolemCapture = Object.freeze({
      id: `capture-${this.#nextId++}`,
      target,
      capture: parseCapture(json)
    });
    this.#captures.set(captured.id, captured);
    for (const id of this.#captures.keys()) {
      if (this.#captures.size <= GOLEM_KEPT_CAPTURES) {
        break;
      }
      this.#captures.delete(id);
    }

    return captured;
  }

  get(
    captureId: string
  ): GolemCapture {
    const captured = this.#captures.get(captureId);
    if (captured === undefined) {
      throw new UnknownCaptureError(captureId, [...this.#captures.keys()]);
    }

    return captured;
  }

  compare(
    beforeId: string,
    afterId: string
  ): CaptureComparison {
    return compareCaptures(this.get(beforeId).capture, this.get(afterId).capture);
  }

  dispose(): void {
    this.#captures.clear();
    this.#studio.dispose();
  }

  [Symbol.dispose](): void {
    this.dispose();
  }
}
