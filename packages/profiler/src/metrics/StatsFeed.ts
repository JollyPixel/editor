// Import Internal Dependencies
import type { MetricDefinition } from "./MetricDefinition.ts";

export type StatsSnapshot = Record<string, number>;

export type StatsListener = (
  snapshot: StatsSnapshot
) => void;

export interface StatsFrame {
  readonly start: number;
  readonly duration: number;
}

export type StatsFrameListener = (
  frame: StatsFrame
) => void;

export interface StatsFeed {
  readonly revision: number;
  readonly definitions: readonly MetricDefinition[];
  snapshot(): StatsSnapshot;
  history(id: string): number[];
  subscribe(listener: StatsListener): () => void;
  subscribeFrames(listener: StatsFrameListener): () => void;
}
