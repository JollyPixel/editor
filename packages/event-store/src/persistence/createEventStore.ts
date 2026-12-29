// Import Third-party Dependencies
import {
  Emitter
} from "@openally/emitt";
import {
  wrapAsync
} from "@openally/result";

// Import Internal Dependencies
import type {
  AppendInput,
  Event,
  EventDataMap,
  EventListener,
  EventReader,
  EventTag,
  EventTags,
  IterateAllOptions,
  SubscribeOptions,
  TypedEventStore
} from "../EventStore.ts";
import type {
  EventLog
} from "./EventLog.ts";
import { EventLogClosedError } from "./errors/EventLogClosedError.ts";

// CONSTANTS
const kIteratePageSize = 200;

type AppendNotifications = {
  append: (
    event: Event
  ) => void;
  rejection: (
    error: Error,
    input: AppendInput
  ) => void;
};

export function createEventStore<
  TMap extends EventDataMap = EventDataMap
>(
  log: EventLog
): TypedEventStore<TMap> {
  const notifications = new Emitter<AppendNotifications>();
  let writes: Promise<unknown> = Promise.resolve();
  let closed = false;
  function openLog(): EventLog {
    if (closed) {
      throw new EventLogClosedError();
    }

    return log;
  }
  function serialize<T>(
    write: () => Promise<T>
  ): Promise<T> {
    const written = writes.then(write);
    writes = written.catch(() => undefined);

    return written;
  }

  const reader: EventReader = {
    get: async(assetId, eventVersion) => openLog().get(assetId, eventVersion),
    list: async(assetId, fromVersion) => openLog().list(assetId, fromVersion),
    listAll: async(options) => openLog().listAll(options),
    iterateAll: (options) => iterateAll(reader, options),
    listFromCheckpoints: async(options) => openLog().listFromCheckpoints(options)
  };
  const tags: EventTags = {
    create: (input) => serialize(
      () => wrapAsync<EventTag, Error>(() => openLog().tags.insert(input))
    ),
    get: async(assetId, name) => openLog().tags.get(assetId, name),
    list: async(assetId) => openLog().tags.list(assetId),
    delete: (assetId, name) => serialize(
      () => openLog().tags.delete(assetId, name)
    )
  };

  function close(): Promise<void> {
    return serialize(async() => {
      if (!closed) {
        closed = true;
        await log.close();
      }
    });
  }

  return {
    writer: {
      append: (input) => serialize(
        async() => (await wrapAsync<Event, Error>(() => openLog().insert(input)))
          .andTee((event) => notifications.emit("append", event))
          .orTee((error) => notifications.emit("rejection", error, input))
      )
    },
    reader,
    tags,
    subscribe: (
      listener: EventListener,
      options: SubscribeOptions = {}
    ) => {
      const { eventTypePrefix } = options;
      const handler: EventListener = eventTypePrefix === undefined ?
        listener :
        (event) => {
          if (event.eventType.startsWith(eventTypePrefix)) {
            listener(event);
          }
        };

      return notifications.subscribe("append", handler);
    },
    subscribeRejections: (listener) => notifications.subscribe(
      "rejection",
      listener
    ),
    compact: (options) => serialize(() => openLog().compact(options)),
    close,
    [Symbol.asyncDispose]: close
  };
}

async function* iterateAll(
  reader: Pick<EventReader, "listAll">,
  options: IterateAllOptions = {}
): AsyncIterableIterator<Event> {
  let { fromEventId, beforeEventId } = options;
  for (;;) {
    const page = await reader.listAll({
      ...options,
      fromEventId,
      beforeEventId,
      limit: kIteratePageSize
    });
    yield* page;
    if (page.length < kIteratePageSize) {
      return;
    }

    const last = page[page.length - 1].eventId;
    if (options.newestFirst) {
      beforeEventId = last;
    }
    else {
      fromEventId = last;
    }
  }
}
