# `downloadCaptureTrace`

`downloadCaptureTrace(capture, options?)` downloads a `Capture` from
`@jolly-pixel/profiler` as a Chrome trace named
`<filePrefix>-<start>.json`, where `<start>` is the capture's ISO start time
with `:` replaced by `-`. Open it in Chrome DevTools' Performance panel or in
Perfetto.

```ts
import { downloadCaptureTrace } from "@jolly-pixel/ui";

downloadCaptureTrace(runtime.captures.stop(), {
  processName: "My game",
  filePrefix: "game-profile"
});
```

```ts
interface DownloadCaptureTraceOptions {
  processName?: string; // process name in the trace, default "JollyPixel"
  filePrefix?: string; // default "profile"
}
```
