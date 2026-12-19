export interface ServerConnection {
  readonly id: string;

  receive(
    raw: unknown
  ): void | Promise<void>;

  close(): Promise<void>;
}
