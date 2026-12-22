// Import Internal Dependencies
import type {
  DockDrop,
  DockSide
} from "./Dock.ts";
import type { DockAddress } from "./layout.ts";
import type { PaneLayout } from "./PaneLayout.ts";
import type { PaneMoveCommand } from "../pane/Pane.ts";

export type PaneStep = Exclude<PaneMoveCommand, "cancel" | "finish" | "start">;

export interface SteppableDock {
  layoutKey: string;
  side: DockSide;
  drop: DockDrop;
}

export class PaneStepper {
  readonly #docks: readonly SteppableDock[];

  constructor(
    docks: Iterable<SteppableDock>
  ) {
    this.#docks = [...docks];
  }

  step(
    layout: PaneLayout,
    pane: string,
    step: PaneStep
  ): PaneLayout {
    switch (step) {
      case "up":
      case "down":
        return this.#nudge(layout, pane, step === "up" ? -1 : 1);
      case "join-previous":
      case "join-next":
        return this.#join(layout, pane, step === "join-previous" ? -1 : 1);
      default:
        return this.#shift(layout, pane, step === "previous" ? -1 : 1);
    }
  }

  describe(
    layout: PaneLayout,
    pane: string,
    label: string
  ): string {
    const placement = layout.placement(pane);
    const dock = placement === null ?
      undefined :
      this.#docks.find((candidate) => candidate.layoutKey === placement.dock);
    if (placement === null || dock === undefined) {
      return `${label}, floating`;
    }

    const column = placement.column === "secondary" ? ", second column" : "";
    const position = `${label}, ${dock.side} dock${column}, position ` +
      `${placement.index + 1} of ${placement.count}`;
    if (placement.group.length === 1) {
      return position;
    }

    return `${position}, tab ` +
      `${placement.group.indexOf(pane) + 1} of ${placement.group.length}`;
  }

  #nudge(
    layout: PaneLayout,
    pane: string,
    offset: number
  ): PaneLayout {
    const placement = layout.placement(pane);
    if (placement === null) {
      return layout;
    }

    if (placement.group.length > 1) {
      if (this.#drop(placement.dock) === "tabs") {
        return layout;
      }

      return layout.move(
        pane,
        placement,
        offset > 0 ? placement.index + 1 : placement.index
      );
    }

    const to = Math.min(
      Math.max(placement.index + offset, 0),
      placement.count - 1
    );
    if (placement.index === to) {
      return layout;
    }

    return layout.move(
      pane,
      placement,
      offset > 0 ? to + 1 : to
    );
  }

  #shift(
    layout: PaneLayout,
    pane: string,
    offset: number
  ): PaneLayout {
    const stops = this.#stops(layout, pane);
    if (stops.length === 0) {
      return layout;
    }

    const placement = layout.placement(pane);
    const index = placement === null ?
      -1 :
      stops.findIndex((stop) => stop.dock === placement.dock &&
        stop.column === placement.column);
    const next = Math.min(
      Math.max(index === -1 ? offset * stops.length : index + offset, 0),
      stops.length - 1
    );
    if (index === next) {
      return layout;
    }

    const stop = stops[next];
    if (this.#drop(stop.dock) === "tabs") {
      return layout.join(pane, stop);
    }

    return layout.move(
      pane,
      stop,
      layout.groups(stop)?.length ?? 0
    );
  }

  #stops(
    layout: PaneLayout,
    pane: string
  ): DockAddress[] {
    const placement = layout.placement(pane);

    return this.#docks.flatMap((dock) => {
      const key = dock.layoutKey;
      const primary: DockAddress = {
        dock: key,
        column: "primary"
      };
      const secondary: DockAddress = {
        dock: key,
        column: "secondary"
      };
      const primaryGroups = layout.groups(primary);
      const secondaryGroups = layout.groups(secondary);
      if (primaryGroups === null || dock.drop === "none") {
        return [];
      }

      const alone = placement?.dock === key &&
        placement.column === "primary" &&
        primaryGroups.length === 1 &&
        placement.group.length === 1;
      if (
        secondaryGroups === null ||
        primaryGroups.length === 0 ||
        (secondaryGroups.length === 0 && alone)
      ) {
        return [primary];
      }

      return dock.side === "right" ?
        [secondary, primary] :
        [primary, secondary];
    });
  }

  #drop(
    dock: string
  ): DockDrop {
    return this.#docks.find(
      (candidate) => candidate.layoutKey === dock
    )?.drop ?? "any";
  }

  #join(
    layout: PaneLayout,
    pane: string,
    offset: number
  ): PaneLayout {
    const placement = layout.placement(pane);
    if (placement === null) {
      return layout;
    }

    const slot = placement.index + offset;
    const target = layout.groups(placement)?.[slot];
    if (target === undefined) {
      return layout;
    }

    return layout.stack(
      pane,
      placement,
      slot,
      target.panes.length
    );
  }
}
