export interface ProfilerPage {
  root: HTMLElement;
  dock: HTMLElement;
  frame: HTMLElement;
}

export function createProfilerPage(): ProfilerPage {
  const root = document.createElement("div");
  const dock = document.createElement("jolly-dock");
  dock.setAttribute("key", "profiler");
  const frame = document.createElement("jolly-pane");
  frame.setAttribute("key", "frame");
  dock.append(frame);
  root.append(dock);

  return {
    root,
    dock,
    frame
  };
}
