// Import Third-party Dependencies
import { Emitter } from "@openally/emitt";

type FakePendingChangesEvents = {
  settled: () => void;
  unsettled: () => void;
};

export class FakePendingChanges extends Emitter<FakePendingChangesEvents> {
  pending = 0;

  send(): void {
    this.pending++;
    if (this.pending === 1) {
      this.emit("unsettled");
    }
  }

  confirm(): void {
    this.pending = 0;
    this.emit("settled");
  }
}
