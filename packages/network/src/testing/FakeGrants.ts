// Import Third-party Dependencies
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import {
  Grants,
  type CapabilityTable
} from "../client/grants/Grants.ts";
import type { RoomGrantsEventMap } from "../client/grants/RoomGrants.ts";

export class FakeGrants<
  TEvent extends string,
  TCapability extends string
> extends Emitter<RoomGrantsEventMap<TEvent, TCapability>> {
  current: Grants<TCapability>;

  constructor(
    table: CapabilityTable<TEvent, TCapability>,
    current: Grants<TCapability> = table.full
  ) {
    super();
    this.current = current;
  }

  grant(
    ...capabilities: TCapability[]
  ): void {
    this.current = new Grants(capabilities);
    this.emit("change", this.current);
  }

  viewOnly(): void {
    this.grant();
  }

  deny(
    event: TEvent
  ): void {
    this.emit("denied", event);
  }

  dispose(): void {
    return void 0;
  }
}
