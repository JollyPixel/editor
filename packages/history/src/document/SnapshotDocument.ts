// Import Internal Dependencies
import { CommandDocument } from "./CommandDocument.ts";

interface SnapshotContent<TValue> {
  value: TValue;
}

export class SnapshotDocument<
  TSnapshot,
  TValue = TSnapshot
> extends CommandDocument<never, TSnapshot, null> {
  #content: SnapshotContent<TValue>;

  constructor(
    empty: TValue,
    decode: (snapshot: TSnapshot) => TValue
  ) {
    const content: SnapshotContent<TValue> = {
      value: empty
    };
    super({
      accepts: () => false,
      placeable: (command) => command,
      apply: () => undefined,
      load: (snapshot) => {
        content.value = decode(snapshot);
      },
      captureImage: () => null,
      invert: () => [],
      restored: () => {
        throw new Error("A snapshot document has no command to rewind.");
      }
    });
    this.#content = content;
  }

  get value(): TValue {
    return this.#content.value;
  }
}
