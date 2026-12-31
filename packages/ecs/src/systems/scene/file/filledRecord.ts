export function mapFilled<TValue, TResult>(
  record: Readonly<Record<string, TValue | null>>,
  map: (value: TValue) => TResult | null
): Record<string, TResult | null> {
  return Object.fromEntries(
    Object.entries(record).map(([key, value]) => [key, value === null ? null : map(value)])
  );
}
