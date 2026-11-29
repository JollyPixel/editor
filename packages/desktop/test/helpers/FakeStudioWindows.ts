// Import Internal Dependencies
import type { StudioWindows } from "../../src/main/windows/StudioWindows.ts";

export class FakeStudioWindows implements Pick<StudioWindows, "open"> {
  opened: [string, string][] = [];

  async open(
    url: URL,
    partition: string
  ): Promise<void> {
    this.opened.push([url.href, partition]);
  }
}
