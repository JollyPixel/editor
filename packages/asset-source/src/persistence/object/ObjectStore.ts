export interface ObjectStore {
  get(
    key: string
  ): Promise<Uint8Array | null>;

  has(
    key: string
  ): Promise<boolean>;

  put(
    key: string,
    data: Uint8Array
  ): Promise<void>;

  putIfAbsent(
    key: string,
    data: Uint8Array
  ): Promise<boolean>;

  delete(
    key: string
  ): Promise<void>;

  list(
    prefix: string
  ): AsyncIterable<string>;
}
