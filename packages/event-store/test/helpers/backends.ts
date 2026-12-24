// Import Internal Dependencies
import * as EventStore from "#src/index.ts";

// CONSTANTS
export const USER_ACTOR: EventStore.Actor = {
  type: "user",
  id: "alice"
};
export const CHECKPOINTS = ["asset.created", "asset.updated"];

export const backends = [
  {
    name: "memory",
    create: async() => EventStore.persistence.memory()
  },
  {
    name: "sqlite",
    create: () => EventStore.persistence.sqlite()
  },
  {
    name: "indexeddb",
    create: () => EventStore.persistence.indexeddb({
      name: crypto.randomUUID()
    })
  }
];

export function appendInput(
  assetId: string,
  eventData: unknown = {},
  eventType = "stroke"
): EventStore.AppendInput {
  return {
    assetType: "texture",
    assetId,
    eventType,
    eventData,
    actor: USER_ACTOR
  };
}

export async function append(
  store: EventStore.EventStore,
  ...input: Parameters<typeof appendInput>
): Promise<EventStore.Event> {
  return (await store.writer.append(appendInput(...input))).unwrap();
}

export async function seed(
  store: EventStore.EventStore,
  ...events: [assetId: string, eventType: string][]
): Promise<void> {
  for (const [assetId, eventType] of events) {
    await append(store, assetId, {}, eventType);
  }
}

export function tagInput(
  assetId: string,
  name: string,
  eventVersion = 1
): EventStore.EventTagInput {
  return {
    assetId,
    name,
    eventVersion,
    actor: USER_ACTOR
  };
}

export async function tag(
  store: EventStore.EventStore,
  ...input: Parameters<typeof tagInput>
): Promise<EventStore.EventTag> {
  return (await store.tags.create(tagInput(...input))).unwrap();
}
