// Import Internal Dependencies
import type { SyncHarness } from "../backend.ts";
import {
  COUNTER_INCREMENTED,
  type CounterState
} from "../kinds.ts";

export interface CounterAsset {
  readonly assetId: string;
  readonly value: number | undefined;
  hold(): Promise<CounterState>;
  increment(): Promise<number>;
  saved(): Promise<string | null>;
  eventTypes(): Promise<string[]>;
}

export async function counterAsset(
  sync: SyncHarness
): Promise<CounterAsset> {
  const { assetId } = await sync.create("a.counter", "0");
  await sync.projector.flush();

  return {
    assetId,
    get value() {
      return (sync.states.get(assetId)?.state as CounterState | undefined)?.value;
    },
    async hold() {
      return (await sync.states.acquire(assetId, "counter")).state as CounterState;
    },
    increment: () => incrementCounter(sync, assetId),
    saved: () => sync.read("a.counter"),
    async eventTypes() {
      const events = await sync.eventStore.reader.list(assetId);

      return events.map(({ eventType }) => eventType);
    }
  };
}

export async function incrementCounter(
  sync: SyncHarness,
  assetId: string
): Promise<number> {
  const command = { action: "increment" };

  return (await sync.append(assetId, "counter", COUNTER_INCREMENTED, command)).eventVersion;
}
