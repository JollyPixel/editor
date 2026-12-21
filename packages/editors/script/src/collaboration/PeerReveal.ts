export type PeerRevealer = (
  clientId: string
) => void;

export class PeerReveal {
  #revealer: PeerRevealer;

  constructor(
    revealer: PeerRevealer
  ) {
    this.#revealer = revealer;
  }

  show(
    clientId: string
  ): void {
    this.#revealer(clientId);
  }

  through(
    revealer: PeerRevealer
  ): () => void {
    const previous = this.#revealer;
    this.#revealer = revealer;

    return () => {
      this.#revealer = previous;
    };
  }
}
