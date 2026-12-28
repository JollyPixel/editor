export interface PlayTrace {
  readonly origin: "error" | "call";
  readonly stack: string;
}

export function errorTrace(
  value: unknown
): PlayTrace | null {
  return value instanceof Error && value.stack !== undefined ?
    {
      origin: "error",
      stack: value.stack
    } :
    null;
}

export function callTrace(): PlayTrace | null {
  const { stack } = new Error();

  return stack === undefined ?
    null :
    {
      origin: "call",
      stack
    };
}
