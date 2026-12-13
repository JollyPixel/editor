export const Mixed = Symbol.for("jolly-pixel.ui.mixed");

export type MixedSymbol = typeof Mixed;

export type FieldValue<TValue> = TValue | MixedSymbol;

export const MIXED_PLACEHOLDER = "—";

export function isMixed<TValue>(
  value: FieldValue<TValue>
): value is MixedSymbol {
  return value === Mixed;
}
