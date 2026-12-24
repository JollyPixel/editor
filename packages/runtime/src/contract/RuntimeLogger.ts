export type RuntimeLogMeta = Record<string, unknown>;

export interface RuntimeLogger {
  step<T>(
    name: string,
    run: () => Promise<T>,
    meta?: RuntimeLogMeta
  ): Promise<T>;
}

export class SilentLogger implements RuntimeLogger {
  step<T>(
    _name: string,
    run: () => Promise<T>
  ): Promise<T> {
    return run();
  }
}
