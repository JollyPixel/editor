// Import Third-party Dependencies
import {
  Easing as EasingCurve,
  type CubicBezierEasingJSON,
  type EasingDirection,
  type EasingJSON,
  type EasingType
} from "@jolly-pixel/math";
import {
  LitElement,
  html,
  nothing,
  svg,
  type SVGTemplateResult,
  type TemplateResult
} from "lit";
import {
  customElement,
  property
} from "lit/decorators.js";
import { map } from "lit/directives/map.js";

// Import Internal Dependencies
import { ratioFromPointer } from "../color/area.ts";
import { readDetail } from "../../core/dom.ts";
import {
  EasingGraph,
  type GraphPoint
} from "./EasingGraph.ts";
import {
  bezierHandle,
  describeEasing,
  easingParameters,
  moveBezierHandle,
  EASING_DIRECTION_OPTIONS,
  EASING_TYPE_OPTIONS,
  type BezierHandle,
  type EasingParameter,
  type NumberParameter
} from "./parameters.ts";
import {
  emitFieldEvent,
  type JollyChangeDetail,
  type JollyFieldEventName
} from "../../field/events.ts";
import { easingEditorStyles } from "./EasingEditor.styles.ts";

import "../toggle/Checkbox.ts";
import "../choice/Select.ts";
import "../number/SpinSlider.ts";

// CONSTANTS
const kFrame = {
  width: 200,
  height: 200,
  inset: 8
};
const kKeyStep = 0.01;
const kCoarseKeyStep = 0.1;
const kHandles: readonly BezierHandle[] = [1, 2];

export interface EasingEditorDefaults {
  value: EasingJSON;
}

interface HandleDrag {
  handle: BezierHandle;
  base: CubicBezierEasingJSON;
  graph: EasingGraph;
}

@customElement("jolly-easing-editor")
export class EasingEditor extends LitElement {
  static readonly Defaults: EasingEditorDefaults = {
    value: EasingCurve.create("cubicBezier").toJSON()
  };

  static override styles = [
    easingEditorStyles
  ];

  @property({ attribute: false })
  declare value: EasingJSON;

  @property({ type: Boolean, reflect: true })
  declare disabled: boolean;

  @property({ type: Boolean, reflect: true })
  declare readonly: boolean;

  #drag: HandleDrag | null = null;

  constructor() {
    super();

    this.value = EasingEditor.Defaults.value;
    this.disabled = false;
    this.readonly = false;
  }

  override focus(
    options?: FocusOptions
  ): void {
    const handle = this.renderRoot.querySelector<SVGElement>(".handle");
    if (handle === null) {
      super.focus(options);
    }
    else {
      handle.focus(options);
    }
  }

  get #editable(): boolean {
    return !this.disabled && !this.readonly;
  }

  get #easing(): EasingCurve {
    return EasingCurve.from(this.value);
  }

  #fitGraph(
    easing: EasingCurve
  ): EasingGraph {
    const json = easing.toJSON();

    return this.#drag?.graph ?? EasingGraph.fit(easing, kFrame, {
      include: json.type === "cubicBezier" ? [json.y1, json.y2] : []
    });
  }

  override render(): TemplateResult {
    const easing = this.#easing;
    const direction = easing.direction;

    return html`
      <div class="panel">
        ${this.#renderGraph(easing)}
        <div class="fields">
          <jolly-select
            label="type"
            .options=${EASING_TYPE_OPTIONS}
            .value=${this.value.type}
            ?disabled=${this.disabled}
            ?readonly=${this.readonly}
            @jolly-input=${this.#stop}
            @jolly-change=${this.#onTypeChange}
          ></jolly-select>
          ${direction === null ? nothing : html`
            <jolly-select
              label="direction"
              .options=${EASING_DIRECTION_OPTIONS}
              .value=${direction}
              ?disabled=${this.disabled}
              ?readonly=${this.readonly}
              @jolly-input=${this.#stop}
              @jolly-change=${this.#onDirectionChange}
            ></jolly-select>
          `}
          ${map(easingParameters(this.value), (parameter) => this.#renderParameter(parameter))}
        </div>
      </div>
    `;
  }

  #renderGraph(
    easing: EasingCurve
  ): TemplateResult {
    const graph = this.#fitGraph(easing);
    const { width, height } = graph.frame;
    const bezier = this.value.type === "cubicBezier" ? this.value : null;

    return html`
      <svg
        class="graph"
        viewBox="0 0 ${width} ${height}"
        role="img"
        aria-label=${describeEasing(this.value)}
      >
        <g class="grid">
          ${map(graph.columns(), (line) => svg`
            <line
              class=${line.baseline ? "baseline" : "line"}
              x1=${line.position}
              x2=${line.position}
              y1="0"
              y2=${height}
            ></line>
          `)}
          ${map(graph.rows(), (line) => svg`
            <line
              class=${line.baseline ? "baseline" : "line"}
              x1="0"
              x2=${width}
              y1=${line.position}
              y2=${line.position}
            ></line>
          `)}
        </g>
        ${bezier === null ? nothing : this.#renderArms(graph, bezier)}
        <path class="curve" d=${graph.path(easing)}></path>
        ${bezier === null ? nothing : kHandles.map((handle) => this.#renderHandle(graph, bezier, handle))}
      </svg>
    `;
  }

  #renderArms(
    graph: EasingGraph,
    json: CubicBezierEasingJSON
  ): SVGTemplateResult {
    const start = graph.toPoint(0, 0);
    const end = graph.toPoint(1, 1);
    const first = handlePoint(graph, json, 1);
    const second = handlePoint(graph, json, 2);

    return svg`
      <line class="arm" x1=${start.x} y1=${start.y} x2=${first.x} y2=${first.y}></line>
      <line class="arm" x1=${end.x} y1=${end.y} x2=${second.x} y2=${second.y}></line>
    `;
  }

  #renderHandle(
    graph: EasingGraph,
    json: CubicBezierEasingJSON,
    handle: BezierHandle
  ): SVGTemplateResult {
    const { t, value } = bezierHandle(json, handle);
    const point = graph.toPoint(t, value);

    return svg`
      <circle
        class="handle"
        data-handle=${handle}
        cx=${point.x}
        cy=${point.y}
        r="6"
        role="slider"
        tabindex=${this.#editable ? "0" : "-1"}
        aria-label=${`Control point ${handle}`}
        aria-valuetext=${`${t}, ${value}`}
        @pointerdown=${(event: PointerEvent) => this.#onHandleDown(event, handle)}
        @keydown=${(event: KeyboardEvent) => this.#onHandleKey(event, handle)}
      ></circle>
    `;
  }

  #renderParameter(
    parameter: EasingParameter
  ): TemplateResult {
    if (parameter.kind === "boolean") {
      return html`
        <jolly-checkbox
          label=${parameter.label}
          data-parameter=${parameter.key}
          .value=${parameter.value}
          ?disabled=${this.disabled}
          ?readonly=${this.readonly}
          @jolly-input=${this.#stop}
          @jolly-change=${(event: Event) => {
            const value = this.#read<boolean>(event);
            if (value !== null) {
              this.#emitEasing("jolly-change", this.#easing.withParameter(parameter.key, value));
            }
          }}
        ></jolly-checkbox>
      `;
    }

    return html`
      <jolly-spin-slider
        label=${parameter.label}
        data-parameter=${parameter.key}
        .min=${parameter.min}
        .max=${parameter.max}
        .step=${parameter.step}
        .value=${parameter.value}
        ?disabled=${this.disabled}
        ?readonly=${this.readonly}
        @jolly-input=${(event: Event) => this.#forward(event, "jolly-input", parameter)}
        @jolly-change=${(event: Event) => this.#forward(event, "jolly-change", parameter)}
      ></jolly-spin-slider>
    `;
  }

  #forward(
    event: Event,
    name: JollyFieldEventName,
    parameter: NumberParameter
  ): void {
    const value = this.#read<number>(event);
    if (value !== null) {
      this.#emitEasing(name, this.#easing.withParameter(parameter.key, value));
    }
  }

  #stop(
    event: Event
  ): void {
    event.stopPropagation();
  }

  #read<TValue>(
    event: Event
  ): TValue | null {
    event.stopPropagation();
    if (!this.#editable) {
      return null;
    }

    return readDetail<JollyChangeDetail<TValue>>(event)?.value ?? null;
  }

  #emit(
    name: JollyFieldEventName,
    value: EasingJSON
  ): void {
    emitFieldEvent(this, name, value);
  }

  #emitEasing(
    name: JollyFieldEventName,
    easing: EasingCurve
  ): void {
    this.#emit(name, easing.toJSON());
  }

  #onTypeChange(
    event: Event
  ): void {
    const type = this.#read<EasingType>(event);
    if (type !== null && type !== this.value.type) {
      this.#emitEasing("jolly-change", this.#easing.withType(type));
    }
  }

  #onDirectionChange(
    event: Event
  ): void {
    const direction = this.#read<EasingDirection>(event);
    if (direction !== null) {
      this.#emitEasing("jolly-change", this.#easing.withDirection(direction));
    }
  }

  #onHandleDown(
    event: PointerEvent,
    handle: BezierHandle
  ): void {
    if (
      !this.#editable ||
      event.button !== 0 ||
      this.value.type !== "cubicBezier"
    ) {
      return;
    }

    const target = event.currentTarget;
    const graphElement = target instanceof SVGElement ? target.ownerSVGElement : null;
    if (!(target instanceof SVGElement) || graphElement === null) {
      return;
    }

    event.preventDefault();
    target.focus({ preventScroll: true });
    graphElement.setPointerCapture(event.pointerId);
    this.#drag = {
      handle,
      base: this.value,
      graph: this.#fitGraph(this.#easing)
    };

    const onMove = (moved: PointerEvent): void => this.#dragTo(graphElement, moved, "jolly-input");
    const onUp = (released: PointerEvent): void => {
      graphElement.removeEventListener("pointermove", onMove);
      graphElement.removeEventListener("pointerup", onUp);
      graphElement.removeEventListener("pointercancel", onUp);
      this.#dragTo(graphElement, released, "jolly-change");
      this.#drag = null;
      this.requestUpdate();
    };

    graphElement.addEventListener("pointermove", onMove);
    graphElement.addEventListener("pointerup", onUp);
    graphElement.addEventListener("pointercancel", onUp);
  }

  #dragTo(
    graphElement: SVGSVGElement,
    event: PointerEvent,
    name: JollyFieldEventName
  ): void {
    const drag = this.#drag;
    if (drag === null) {
      return;
    }

    const { frame } = drag.graph;
    const ratio = ratioFromPointer(
      {
        x: event.clientX,
        y: event.clientY
      },
      graphElement.getBoundingClientRect()
    );
    const curve = drag.graph.toCurve({
      x: ratio.x * frame.width,
      y: ratio.y * frame.height
    });

    drag.base = moveBezierHandle(drag.base, drag.handle, curve.t, curve.value);
    this.#emit(name, drag.base);
  }

  #onHandleKey(
    event: KeyboardEvent,
    handle: BezierHandle
  ): void {
    if (!this.#editable || this.value.type !== "cubicBezier") {
      return;
    }

    const step = event.shiftKey ? kCoarseKeyStep : kKeyStep;
    const json = this.value;
    let { t, value } = bezierHandle(json, handle);

    switch (event.key) {
      case "ArrowLeft":
        t -= step;
        break;
      case "ArrowRight":
        t += step;
        break;
      case "ArrowUp":
        value += step;
        break;
      case "ArrowDown":
        value -= step;
        break;
      default:
        return;
    }

    event.preventDefault();
    this.#emit("jolly-change", moveBezierHandle(json, handle, t, value));
  }
}

function handlePoint(
  graph: EasingGraph,
  json: CubicBezierEasingJSON,
  handle: BezierHandle
): GraphPoint {
  const { t, value } = bezierHandle(json, handle);

  return graph.toPoint(t, value);
}

declare global {
  interface HTMLElementTagNameMap {
    "jolly-easing-editor": EasingEditor;
  }
}
