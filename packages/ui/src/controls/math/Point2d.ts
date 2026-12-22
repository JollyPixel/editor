// Import Third-party Dependencies
import {
  html,
  type TemplateResult
} from "lit";
import {
  customElement,
  property,
  query
} from "lit/decorators.js";

// Import Internal Dependencies
import { JollyField } from "../../field/JollyField.ts";
import {
  isMixed,
  type FieldValue
} from "../../field/mixed.ts";
import type { VectorValue } from "./types.ts";
import { vectorValueEquals, vectorValueHasChanged } from "./equals.ts";
import { point2dStyles } from "./Point2d.styles.ts";
import { ratioFromPointer } from "../color/area.ts";
import { NumericRange } from "../../core/numeric/NumericRange.ts";

export type Point2dAxis = "x" | "y";

export interface Point2dDefaults {
  step: number;
  min: number;
  max: number;
}

@customElement("jolly-point2d")
export class Point2d extends JollyField<VectorValue<Point2dAxis>> {
  static readonly Defaults: Point2dDefaults = {
    step: 0.01,
    min: 0,
    max: 1
  };

  static override styles = [
    ...JollyField.styles,
    point2dStyles
  ];

  @property({
    attribute: false,
    hasChanged: vectorValueHasChanged
  })
  declare value: FieldValue<VectorValue<Point2dAxis>>;

  @property({
    attribute: false,
    hasChanged: vectorValueHasChanged
  })
  declare default: VectorValue<Point2dAxis> | undefined;

  @property({ type: Number })
  declare step: number;

  @property({ type: Number })
  declare min: number;

  @property({ type: Number })
  declare max: number;

  @query(".pad")
  declare private pad: HTMLElement;

  constructor() {
    super();

    this.step = Point2d.Defaults.step;
    this.min = Point2d.Defaults.min;
    this.max = Point2d.Defaults.max;
    this.value = {
      x: (this.min + this.max) / 2,
      y: (this.min + this.max) / 2
    };
  }

  protected override valuesEqual(
    a: VectorValue<Point2dAxis>,
    b: VectorValue<Point2dAxis>
  ): boolean {
    return vectorValueEquals(a, b);
  }

  protected renderValue(): TemplateResult {
    const point = this.#point;
    const range = this.#range;
    const label = this.label === "" ? "Point" : this.label;
    const padX = point ? range.ratio(point.x, 0.5) : 0.5;
    const padY = point ? range.ratio(point.y, 0.5) : 0.5;

    return html`
      <div
        class="pad"
        role="slider"
        aria-label=${label}
        aria-valuetext=${
          point === undefined
            ? "Mixed"
            : `${range.format(point.x)}, ${range.format(point.y)}`
        }
        tabindex=${this.editable ? "0" : "-1"}
        style="--jolly-pad-x:${padX}; --jolly-pad-y:${padY}"
        ?data-mixed=${point === undefined}
        @pointerdown=${this.#onPointerDown}
        @keydown=${this.#onKeyDown}
      ><span class="handle" ?hidden=${point === undefined}></span></div>
    `;
  }

  get #point(): { x: number; y: number; } | undefined {
    if (isMixed(this.value)) {
      return undefined;
    }

    const { x, y } = this.value;

    return isMixed(x) || isMixed(y) ? undefined : { x, y };
  }

  get #range(): NumericRange {
    return new NumericRange(this);
  }

  #onPointerDown = (
    event: PointerEvent
  ): void => {
    if (!this.editable || event.button !== 0) {
      return;
    }

    const { pad } = this;

    event.preventDefault();
    pad.setPointerCapture(event.pointerId);
    pad.focus({ preventScroll: true });
    this.#applyPointer(pad, event, false);

    const onMove = (moved: PointerEvent): void => this.#applyPointer(pad, moved, false);
    const onUp = (released: PointerEvent): void => {
      pad.removeEventListener("pointermove", onMove);
      pad.removeEventListener("pointerup", onUp);
      pad.removeEventListener("pointercancel", onUp);
      this.#applyPointer(pad, released, true);
    };

    pad.addEventListener("pointermove", onMove);
    pad.addEventListener("pointerup", onUp);
    pad.addEventListener("pointercancel", onUp);
  };

  #applyPointer(
    pad: HTMLElement,
    event: PointerEvent,
    commit: boolean
  ): void {
    const ratio = ratioFromPointer(
      {
        x: event.clientX,
        y: event.clientY
      },
      pad.getBoundingClientRect()
    );

    const range = this.#range;
    const value = {
      x: range.at(ratio.x),
      y: range.at(ratio.y)
    };

    if (commit) {
      this.emitChange(value);
    }
    else {
      this.emitInput(value);
    }
  }

  #onKeyDown = (
    event: KeyboardEvent
  ): void => {
    const point = this.#point;
    if (!this.editable || point === undefined) {
      return;
    }

    const range = this.#range;
    let { x, y } = point;

    switch (event.key) {
      case "ArrowLeft":
        x = range.nudge(x, -1, event);
        break;
      case "ArrowRight":
        x = range.nudge(x, 1, event);
        break;
      case "ArrowUp":
        y = range.nudge(y, -1, event);
        break;
      case "ArrowDown":
        y = range.nudge(y, 1, event);
        break;
      default:
        return;
    }

    event.preventDefault();
    this.emitChange({
      x,
      y
    });
  };
}

declare global {
  interface HTMLElementTagNameMap {
    "jolly-point2d": Point2d;
  }
}
