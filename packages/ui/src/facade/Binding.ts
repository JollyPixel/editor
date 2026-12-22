// Import Internal Dependencies
import {
  dispatchTag,
  isMathTag,
  numericOptions,
  toJollyOptions,
  type DispatchOptions,
  type DispatchTag
} from "./dispatch.ts";
import { FacadeItem } from "./FacadeItem.ts";
import { readDetail } from "../core/dom.ts";
import type {
  JollyChangeDetail
} from "../field/events.ts";
import type { FieldAlign } from "../field/JollyField.ts";
import type { FieldLabelPosition } from "../field/controllers/LabelStackController.ts";
import {
  applyFieldLayout,
  type FieldLayoutOptions
} from "./fieldLayout.ts";
import {
  copyComponents,
  snapshotComponents
} from "../controls/math/components.ts";
import { parseVec2Pair } from "../controls/math/guards.ts";

// CONSTANTS
const kEightDigitHex = /^#[0-9a-f]{8}$/i;
const kAxes = [
  "x",
  "y",
  "z",
  "w"
] as const;

interface BindableElement extends HTMLElement {
  value: unknown;
  label: string;
  disabled: boolean;
  align: FieldAlign;
  path: string | null;
  labelPosition: FieldLabelPosition;
  stackBelow: number;
}

export interface BindingOptions<TValue>
  extends DispatchOptions<TValue>, FieldLayoutOptions {
  label?: string;
  align?: FieldAlign;
  path?: string;
}

export interface BindingChangeEvent<TValue> {
  value: TValue;
  last: boolean;
}

export type BindingChangeHandler<TValue> = (
  event: BindingChangeEvent<TValue>
) => void;

export class FacadeBinding<
  TObject extends object,
  TKey extends keyof TObject
> extends FacadeItem {
  readonly element: HTMLElement;

  #object: TObject;
  #key: TKey;
  #bindable: BindableElement;
  #math: boolean;
  #handlers: BindingChangeHandler<TObject[TKey]>[] = [];

  constructor(
    object: TObject,
    key: TKey,
    options: BindingOptions<TObject[TKey]> = {}
  ) {
    super();
    this.#object = object;
    this.#key = key;

    const value = object[key];
    const tag = dispatchTag(value, options);
    this.#math = isMathTag(tag);
    this.#bindable = buildElement(tag, value, options);
    this.#bindable.label = options.label ?? String(key);
    this.#bindable.align = options.align ?? (tag === "jolly-checkbox" ? "end" : "start");
    this.#bindable.path = options.path ?? null;
    applyFieldLayout(this.#bindable, options);
    this.element = this.#bindable;
    this.refresh();

    this.#bindable.addEventListener(
      "jolly-input",
      (event) => this.#onFieldEvent(event, false)
    );
    this.#bindable.addEventListener(
      "jolly-change",
      (event) => this.#onFieldEvent(event, true)
    );
  }

  on(
    _name: "change",
    handler: BindingChangeHandler<TObject[TKey]>
  ): this {
    this.#handlers.push(handler);

    return this;
  }

  refresh(): void {
    const value = this.#object[this.#key];
    if (!this.#math) {
      this.#bindable.value = value;
    }
    else if (!matchesComponents(this.#bindable.value, value)) {
      this.#bindable.value = snapshotComponents(value);
    }
  }

  protected override readDisabled(): boolean {
    return this.#bindable.disabled;
  }

  protected override writeDisabled(
    value: boolean
  ): void {
    this.#bindable.disabled = value;
  }

  #onFieldEvent(
    event: Event,
    last: boolean
  ): void {
    const detail = readDetail<JollyChangeDetail<TObject[TKey]>>(
      event
    );
    if (detail === null) {
      return;
    }

    if (this.#math) {
      const target = this.#object[this.#key];
      copyComponents(target, detail.value);
      if (this.#object[this.#key] !== target) {
        this.#object[this.#key] = target;
      }
    }
    else {
      this.#object[this.#key] = detail.value;
    }
    this.#bindable.value = detail.value;

    const value = this.#object[this.#key];
    for (const handler of this.#handlers) {
      handler({
        value,
        last
      });
    }
  }
}

function buildElement<TValue>(
  tag: DispatchTag,
  value: TValue,
  options: BindingOptions<TValue>
): BindableElement {
  switch (tag) {
    case "jolly-number":
    case "jolly-slider":
    case "jolly-spin-slider":
    case "jolly-range":
    case "jolly-point2d": {
      const element = document.createElement(tag);
      applyBounds(element, options);

      return element;
    }
    case "jolly-vector2": {
      const element = document.createElement(tag);
      applyBounds(element, options);
      element.axes = options.axes ?? parseVec2Pair(value) ?? "xy";
      if (options.axisLabels !== undefined) {
        element.axisLabels = options.axisLabels;
      }
      if (options.axisStyle !== undefined) {
        element.axisStyle = options.axisStyle;
      }

      return element;
    }
    case "jolly-vector3":
    case "jolly-vector4": {
      const element = document.createElement(tag);
      applyBounds(element, options);
      if (options.axisLabels !== undefined) {
        element.axisLabels = options.axisLabels;
      }
      if (options.axisStyle !== undefined) {
        element.axisStyle = options.axisStyle;
      }

      return element;
    }
    case "jolly-quaternion": {
      const element = document.createElement(tag);
      if (options.step !== undefined) {
        element.step = options.step;
      }
      if (options.axisLabels !== undefined) {
        element.axisLabels = options.axisLabels;
      }
      if (options.axisStyle !== undefined) {
        element.axisStyle = options.axisStyle;
      }

      return element;
    }
    case "jolly-select": {
      const element = document.createElement(tag);
      if (options.options !== undefined) {
        element.options = toJollyOptions(
          options.options
        );
      }

      return element;
    }
    case "jolly-button-group": {
      const element = document.createElement(tag);
      if (options.options !== undefined) {
        element.options = toJollyOptions(
          options.options
        );
      }
      if (options.layout !== undefined) {
        element.layout = options.layout;
      }
      if (options.columns !== undefined) {
        element.columns = options.columns;
      }

      return element;
    }
    case "jolly-flags": {
      const element = document.createElement(tag);
      if (options.options !== undefined) {
        element.options = numericOptions(options.options);
      }

      return element;
    }
    case "jolly-layer-grid": {
      const element = document.createElement(tag);
      if (options.count !== undefined) {
        element.count = options.count;
      }
      if (options.columns !== undefined) {
        element.columns = options.columns;
      }
      if (options.mode !== undefined) {
        element.mode = options.mode;
      }
      if (options.start !== undefined) {
        element.start = options.start;
      }
      if (options.names !== undefined) {
        element.names = options.names;
      }

      return element;
    }
    case "jolly-color": {
      const element = document.createElement(tag);
      element.alpha = options.alpha ??
        (typeof value === "string" && kEightDigitHex.test(value));

      return element;
    }
    case "jolly-checkbox":
    case "jolly-easing":
    case "jolly-text":
    case "jolly-toggle":
      return document.createElement(tag);
    default:
      return tag;
  }
}

function matchesComponents(
  current: unknown,
  live: unknown
): boolean {
  if (
    typeof live !== "object" || live === null ||
    typeof current !== "object" || current === null ||
    current === live
  ) {
    return false;
  }

  let count = 0;
  for (const axis of kAxes) {
    const component: unknown = Reflect.get(live, axis);
    if (typeof component === "number") {
      if (!Object.is(Reflect.get(current, axis), component)) {
        return false;
      }
      count++;
    }
  }

  return ownKeyCount(current) === count;
}

function ownKeyCount(
  record: object
): number {
  let count = 0;
  for (const key in record) {
    if (Object.hasOwn(record, key)) {
      count++;
    }
  }

  return count;
}

function applyBounds<TValue>(
  element: {
    min: number;
    max: number;
    step: number;
  },
  options: BindingOptions<TValue>
): void {
  if (options.min !== undefined) {
    element.min = options.min;
  }
  if (options.max !== undefined) {
    element.max = options.max;
  }
  if (options.step !== undefined) {
    element.step = options.step;
  }
}
