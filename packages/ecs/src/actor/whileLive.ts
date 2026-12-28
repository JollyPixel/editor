export interface LiveOwner {
  readonly live: boolean;
}

export function whileLive<
  TOwner extends LiveOwner,
  TArgs extends unknown[]
>(
  owner: TOwner,
  callback: (this: TOwner, ...args: TArgs) => void
): (...args: TArgs) => void {
  return (...args) => {
    if (owner.live) {
      callback.apply(owner, args);
    }
  };
}
