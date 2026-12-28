// Import Internal Dependencies
import {
  OfflineGame,
  type OfflineGameOptions
} from "./OfflineGame.ts";
import {
  PLAY_ACCEPTED,
  PLAY_HEARTBEAT_MS,
  PLAY_RESPONSE,
  PLAY_ROOT,
  parsePlayRequest,
  playChannelName,
  type PlayReply,
  type PlayRequest
} from "./protocol.ts";

export class OfflinePlayHost {
  #game: OfflineGame;

  constructor(
    options: OfflineGameOptions
  ) {
    this.#game = new OfflineGame(options);
  }

  serve(
    offline: string
  ): () => void {
    const channel = new BroadcastChannel(playChannelName(offline));
    const closing = new AbortController();
    channel.addEventListener("message", (event) => {
      const request = parsePlayRequest(event.data);
      if (request !== undefined) {
        void this.#reply(channel, request, closing.signal);
      }
    });

    return () => {
      closing.abort();
      channel.close();
    };
  }

  async #reply(
    channel: BroadcastChannel,
    request: PlayRequest,
    closed: AbortSignal
  ): Promise<void> {
    const { id } = request;
    function accept(): void {
      channel.postMessage({
        type: PLAY_ACCEPTED,
        id
      } satisfies PlayReply);
    }
    accept();
    const heartbeat = setInterval(accept, PLAY_HEARTBEAT_MS);
    function stop(): void {
      clearInterval(heartbeat);
    }
    closed.addEventListener("abort", stop);
    try {
      const response = await this.#game.respond(new URL(request.path, PLAY_ROOT));
      if (!closed.aborted) {
        channel.postMessage({
          type: PLAY_RESPONSE,
          id,
          ...response
        } satisfies PlayReply);
      }
    }
    finally {
      stop();
      closed.removeEventListener("abort", stop);
    }
  }
}
