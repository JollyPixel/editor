export interface ProfilerPage {
  root: HTMLElement;
  dock: HTMLElement;
  group: HTMLElement;
  frame: HTMLElement;
}

export function createProfilerPage(): ProfilerPage {
  const root = document.createElement("div");
  const dock = document.createElement("jolly-dock");
  dock.setAttribute("key", "profiler");
  const group = document.createElement("jolly-pane-group");
  const frame = document.createElement("jolly-pane");
  frame.setAttribute("key", "frame");
  group.append(frame);
  dock.append(group);
  root.append(dock);

  return {
    root,
    dock,
    group,
    frame
  };
}
