# Debug panels

Tune a plain object from JavaScript, without a template.

## 1. Create a pane

```ts
import { Pane } from "@jolly-pixel/ui/facade";

const settings = {
  enabled: true,
  opacity: 0.75,
  mode: "overlay",
  position: new THREE.Vector3(0, 0, 0)
};

const pane = new Pane({ title: "Renderer" });
```

It floats over the page. `pane.dispose()` removes it.

## 2. Bind properties

```ts
pane.addBinding(settings, "enabled");
pane.addBinding(settings, "opacity", { min: 0, max: 1, step: 0.01 });
pane.addBinding(settings, "position", { step: 1 });
pane
  .addBinding(settings, "mode", {
    options: { Off: "off", Overlay: "overlay" }
  })
  .on("change", ({ value }) => {
    renderer.debugMode = value;
  });
```

The value [picks the control](../api/facade/binding.md#control-selection), and
edits are written to the object.

## 3. Group and add actions

```ts
const display = pane.addFolder({ title: "Display" });

display
  .addButton({ title: "Reset" })
  .on("click", () => {
    settings.opacity = 1;
    pane.refresh();
  });
```

Call `refresh()` after changing the object yourself.

## 4. Show live values

```ts
const info = { calls: 0, frameMs: 0 };

display.addMonitors(info, {
  calls: { label: "Draw calls" },
  frameMs: { label: "Frame" }
});

setInterval(() => {
  info.calls = renderer.info.render.drawCalls;
  info.frameMs = renderer.frameTime;
  display.refresh();
}, 250);
```

## 5. Dock several panes

```html
<jolly-scope>
  <jolly-dock-layout storage-key="examples:layout">
    <jolly-dock
      id="tools"
      key="tools"
      side="right"
      overlay
      collapsible
    ></jolly-dock>
  </jolly-dock-layout>
</jolly-scope>
```

```ts
import { DockFacade, Pane } from "@jolly-pixel/ui/facade";

const dock = DockFacade.query("#tools");
const docked = new Pane({
  title: "Renderer",
  container: dock.element,
  grow: false
});
dock.sync();
```

## 6. Add a frame-time overlay

```ts
import "@jolly-pixel/ui/elements/floating";
import "@jolly-pixel/ui/elements/stats";
import { StatsRecorder } from "@jolly-pixel/profiler";

const recorder = new StatsRecorder();
const stats = document.createElement("jolly-stats");
stats.recorder = recorder;

const floating = document.createElement("jolly-floating");
floating.width = 112;
floating.height = 56;
floating.append(stats);
document.querySelector("jolly-scope").append(floating);

function frame(): void {
  recorder.begin();
  renderer.render(scene, camera);
  recorder.end();
  requestAnimationFrame(frame);
}
```

Clicking the overlay shows the next metric.
