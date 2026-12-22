export type DistributiveOmit<TValue, TKey extends PropertyKey> =
  TValue extends unknown ? Omit<TValue, TKey> : never;

export type DeepReadonly<TValue> =
  TValue extends Uint8Array | ((...args: never[]) => unknown) ?
    TValue :
    TValue extends object ?
      { readonly [TKey in keyof TValue]: DeepReadonly<TValue[TKey]> } :
      TValue;

export type Simplify<TValue> = { [TKey in keyof TValue]: TValue[TKey] } & {};

type Same<TLeft, TRight> =
  (<T>() => T extends TLeft ? 1 : 2) extends
  (<T>() => T extends TRight ? 1 : 2) ? true : false;

type Mutable<TTarget> = {
  -readonly [TKey in keyof TTarget]: TTarget[TKey];
};

export type WritableKey<TTarget> = {
  [TKey in keyof TTarget]-?: Same<
    Pick<TTarget, TKey>,
    Mutable<Pick<TTarget, TKey>>
  > extends true ? TKey : never;
}[keyof TTarget];
