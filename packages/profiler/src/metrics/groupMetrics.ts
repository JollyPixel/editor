// Import Internal Dependencies
import type { MetricDefinition } from "./MetricDefinition.ts";

export interface MetricGroup {
  /**
   * `null` for the metrics naming no group, which a readout keeps at its root.
   */
  title: string | null;
  metrics: readonly MetricDefinition[];
}

export function groupMetrics(
  definitions: Iterable<MetricDefinition>
): readonly MetricGroup[] {
  return Array.from(
    Map.groupBy(definitions, (definition) => definition.group ?? null),
    ([title, metrics]) => {
      return {
        title,
        metrics
      };
    }
  );
}
