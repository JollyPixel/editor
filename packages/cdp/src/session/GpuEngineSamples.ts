// CONSTANTS
const kTimestamp = /^(\d+)\/(\d+)\/(\d+) (\d+):(\d+):(\d+)\.(\d+)$/;
const kEngineType = /engtype_([^)]*)\)/;
const kRunningTimeUnitMs = 1e-4;

export interface GpuEngineUsage {
  windowMs: number;
  busyMs: Record<string, number>;
}

interface GpuEngineRow {
  at: number;
  values: number[];
}

export class GpuEngineSamples {
  readonly #engineTypes: string[];
  readonly #rows: GpuEngineRow[];

  static parse(
    csv: string
  ): GpuEngineSamples {
    const lines = csv
      .split(/\r?\n/)
      .filter((line) => line.startsWith("\""))
      .map(splitCsvLine);
    const [header, ...rows] = lines;
    if (header === undefined) {
      return new GpuEngineSamples([], []);
    }

    return new GpuEngineSamples(
      header.slice(1).map((counter) => counter.match(kEngineType)?.[1] || "other"),
      rows.flatMap((cells) => {
        const at = parseTimestamp(cells[0]);
        if (at === null) {
          return [];
        }

        return [{ at, values: cells.slice(1).map(Number) }];
      })
    );
  }

  constructor(
    engineTypes: string[],
    rows: GpuEngineRow[]
  ) {
    this.#engineTypes = engineTypes;
    this.#rows = rows;
  }

  get count(): number {
    return this.#rows.length;
  }

  usage(): GpuEngineUsage | null {
    const first = this.#rows.at(0);
    const last = this.#rows.at(-1);
    if (first === undefined || last === undefined || first === last) {
      return null;
    }

    const busyMs: Record<string, number> = {};
    this.#engineTypes.forEach((engineType, column) => {
      const ran = last.values[column] - first.values[column];
      if (Number.isFinite(ran) && ran > 0) {
        busyMs[engineType] = (busyMs[engineType] ?? 0) + ran * kRunningTimeUnitMs;
      }
    });

    return {
      windowMs: last.at - first.at,
      busyMs
    };
  }
}

function splitCsvLine(
  line: string
): string[] {
  return line.split("\",\"").map((cell) => cell.replaceAll("\"", ""));
}

function parseTimestamp(
  cell: string
): number | null {
  const match = cell.match(kTimestamp);
  if (match === null) {
    return null;
  }
  const [month, day, year, hours, minutes, seconds, milliseconds] = match.slice(1).map(Number);

  return Date.UTC(year, month - 1, day, hours, minutes, seconds, milliseconds);
}
