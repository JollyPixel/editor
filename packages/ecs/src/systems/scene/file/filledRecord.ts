export function mapFilled<TValue, TResult>(
  record: Readonly<Record<string, TValue | null>>,
  map: (value: TValue) => TResult | null
): Record<string, TResult | null> {
  return Object.fromEntries(
    Object.entries(record).map(([key, value]) => [key, value === null ? null : map(value)])
  );
}

export function mapKept<TValue, TResult>(
  record: Readonly<Record<string, TValue | null>>,
  map: (value: TValue) => TResult | null
): Record<string, TResult | null> {
  return Object.fromEntries(
    Object.entries(mapFilled(record, map)).filter(
      ([key, value]) => value !== null || record[key] === null
    )
  );
}
