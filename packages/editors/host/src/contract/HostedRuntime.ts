// Import Third-party Dependencies
import type { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import type { RuntimeConsoleContext } from "../console/namespaces/runtime.ts";
import type {
  ProfileCaptureRequest,
  SnapshotRequest
} from "../shell/protocol.ts";
import type { RuntimeOptions } from "../shell/ShellProject.ts";
import type { EditorToolbarProfiler } from "../ui/EditorToolbarSources.ts";

export interface HostedRuntime {
  readonly profiler: EditorToolbarProfiler;
  readonly widgets: RuntimeConsoleContext["runtime"]["widgets"];

  follow(
    preferences: Preferences
  ): void;
  applyOptions(
    options: RuntimeOptions
  ): void;
  capture(
    request: ProfileCaptureRequest
  ): Promise<unknown>;
  snapshot(
    request: SnapshotRequest
  ): Promise<Uint8Array<ArrayBuffer>>;
  dispose(): void;
}
