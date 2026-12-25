// Import Internal Dependencies
import type { VisibilityDocument } from "#src/viewport/EditorVisibility.ts";

export class FakePage extends EventTarget implements VisibilityDocument {
  visibilityState: DocumentVisibilityState = "visible";

  switchTo(
    state: DocumentVisibilityState
  ): void {
    this.visibilityState = state;
    this.dispatchEvent(new Event("visibilitychange"));
  }
}
