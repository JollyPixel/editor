// Import Third-party Dependencies
import {
  describe,
  expect,
  test
} from "tstyche";

// Import Internal Dependencies
import * as EventStore from "#src/index.ts";

type SpriteMap = {
  "sprite.created": { path: string; size: number; };
  "sprite.renamed": { from: string; to: string; };
};

type TextureMap = {
  "texture.created": { path: string; };
};

// CONSTANTS
const kTarget = {
  assetType: "sprite",
  assetId: "a1",
  actor: { type: "user", id: "alice" }
} as const;

const typed = EventStore.persistence.memory<SpriteMap>();
const schemaless = EventStore.persistence.memory();

describe("append", () => {
  test("takes only the payload its schema map gives the event type", () => {
    const { append } = typed.writer;

    expect(append).type.toBeCallableWith({
      ...kTarget,
      eventType: "sprite.created",
      eventData: { path: "a.png", size: 12 }
    });
    expect(append).type.not.toBeCallableWith({
      ...kTarget,
      eventType: "sprite.created",
      eventData: { path: "a.png" }
    });
    expect(append).type.not.toBeCallableWith({
      ...kTarget,
      eventType: "sprite.renamed",
      eventData: { path: "a.png", size: 12 }
    });
    expect(append).type.not.toBeCallableWith({
      ...kTarget,
      eventType: "sprite.deleted",
      eventData: {}
    });
  });

  test("takes any event type and payload without a schema map", () => {
    expect(schemaless.writer.append).type.toBeCallableWith({
      ...kTarget,
      eventType: "anything.at.all",
      eventData: { whatever: true }
    });
  });
});

test("a typed and a schemaless store stand in for each other, not for another map", () => {
  expect(typed).type.toBeAssignableTo<EventStore.EventStore>();
  expect(schemaless).type.toBeAssignableTo<EventStore.TypedEventStore<SpriteMap>>();
  expect(typed).type.not.toBeAssignableTo<EventStore.TypedEventStore<TextureMap>>();
});

test("reads hand back events a guard has to narrow", async() => {
  const [event] = await typed.reader.list("a1");

  expect(event.eventData).type.toBe<unknown>();
  expect<EventStore.TypedEvent<SpriteMap>>().type.toBeAssignableTo<EventStore.Event>();
  expect(event).type.not.toBeAssignableTo<EventStore.TypedEvent<SpriteMap>>();
});

test("subscribe takes a prefix filter, and a listener of untyped events", () => {
  const { subscribe } = typed;

  expect(subscribe).type.toBeCallableWith(() => void 0, { eventTypePrefix: "sprite." });
  expect(subscribe).type.not.toBeCallableWith(() => void 0, { eventTypePrefix: 12 });
  expect(subscribe).type.not.toBeCallableWith(
    (event: EventStore.TypedEvent<SpriteMap>) => void event.eventData
  );
});
