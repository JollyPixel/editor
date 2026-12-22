// Import Internal Dependencies
import { clamp } from "../scalar.ts";
import { cubicBezier } from "./cubicBezier.ts";
import {
  CURVES,
  orient,
  type EaseFunction
} from "./curves.ts";
import type {
  EasingDirection,
  EasingJSON,
  EasingNumberParameterName,
  EasingType
} from "./types.ts";

export interface EasingBound {
  min: number;
  max: number;
}

export type EasingBoundName =
  | "power"
  | "overshoot"
  | "amplitude"
  | "period"
  | "count"
  | "x"
  | "y";

type EasingDefaults = {
  readonly [TType in EasingType]: EasingJSON & { type: TType; };
};

// CONSTANTS
const kTau = Math.PI * 2;
const kDefaults = {
  linear: {
    type: "linear"
  },
  power: {
    type: "power",
    direction: "out",
    power: 2
  },
  sine: {
    type: "sine",
    direction: "out"
  },
  quad: {
    type: "quad",
    direction: "out"
  },
  cubic: {
    type: "cubic",
    direction: "out"
  },
  quart: {
    type: "quart",
    direction: "out"
  },
  quint: {
    type: "quint",
    direction: "out"
  },
  expo: {
    type: "expo",
    direction: "out"
  },
  circ: {
    type: "circ",
    direction: "out"
  },
  bounce: {
    type: "bounce",
    direction: "out"
  },
  back: {
    type: "back",
    direction: "out",
    overshoot: 1.70158
  },
  elastic: {
    type: "elastic",
    direction: "out",
    amplitude: 1,
    period: 0.3
  },
  cubicBezier: {
    type: "cubicBezier",
    x1: 0.42,
    y1: 0,
    x2: 0.58,
    y2: 1
  },
  steps: {
    type: "steps",
    count: 5,
    fromStart: false
  }
} satisfies EasingDefaults;

export const EASING_TYPES = Object.keys(kDefaults) as readonly EasingType[];

export const EASING_DIRECTIONS: readonly EasingDirection[] = ["in", "out", "inOut", "outIn"];

export const EASING_BOUNDS: Readonly<Record<EasingBoundName, EasingBound>> = {
  power: {
    min: 0.1,
    max: 10
  },
  overshoot: {
    min: 0,
    max: 10
  },
  amplitude: {
    min: 1,
    max: 10
  },
  period: {
    min: 0.05,
    max: 2
  },
  count: {
    min: 1,
    max: 100
  },
  x: {
    min: 0,
    max: 1
  },
  y: {
    min: -10,
    max: 10
  }
};

export class Easing {
  static readonly linear = new Easing(kDefaults.linear);

  static create(
    type: EasingType
  ): Easing {
    return new Easing(kDefaults[type]);
  }

  static from(
    json: EasingJSON
  ): Easing {
    return Easing.#build(json.type, json);
  }

  static parse(
    value: unknown
  ): Easing | null {
    if (typeof value !== "object" || value === null) {
      return null;
    }

    const type = EASING_TYPES.find((known) => known === Reflect.get(value, "type"));

    return type === undefined ? null : Easing.#build(type, value);
  }

  static #build(
    type: EasingType,
    source: object
  ): Easing {
    return new Easing(clampToBounds(withDefaults(type, source)));
  }

  readonly #json: Readonly<EasingJSON>;
  readonly #ease: EaseFunction;

  private constructor(
    json: EasingJSON
  ) {
    this.#json = Object.freeze({ ...json });
    this.#ease = easeFunction(this.#json);
  }

  get type(): EasingType {
    return this.#json.type;
  }

  get direction(): EasingDirection | null {
    return "direction" in this.#json ? this.#json.direction : null;
  }

  withType(
    type: EasingType
  ): Easing {
    return Easing.#build(type, {
      direction: this.direction
    });
  }

  withDirection(
    direction: EasingDirection
  ): Easing {
    return Easing.#build(this.type, {
      ...this.#json,
      direction
    });
  }

  withParameter(name: EasingNumberParameterName, value: number): Easing;
  withParameter(name: "fromStart", value: boolean): Easing;
  withParameter(
    name: EasingNumberParameterName | "fromStart",
    value: number | boolean
  ): Easing {
    return Easing.#build(this.type, {
      ...this.#json,
      [name]: value
    });
  }

  evaluate(
    t: number
  ): number {
    return this.#ease(clamp(t, 0, 1));
  }

  equals(
    other: Easing
  ): boolean {
    const json = this.#json;
    const otherJSON = other.#json;

    return json.type === otherJSON.type &&
      Object.entries(json).every(
        ([key, value]) => Reflect.get(otherJSON, key) === value
      );
  }

  toJSON(): EasingJSON {
    return { ...this.#json };
  }
}

function easeFunction(
  json: EasingJSON
): EaseFunction {
  switch (json.type) {
    case "linear":
      return (t) => t;
    case "power": {
      const { power } = json;

      return orient((t) => t ** power, json.direction);
    }
    case "sine":
    case "quad":
    case "cubic":
    case "quart":
    case "quint":
    case "expo":
    case "circ":
    case "bounce":
      return orient(CURVES[json.type], json.direction);
    case "back": {
      const { overshoot } = json;

      return orient((t) => t * t * (((overshoot + 1) * t) - overshoot), json.direction);
    }
    case "elastic": {
      const { amplitude, period } = json;
      const shift = (period / kTau) * Math.asin(1 / amplitude);

      return orient((t) => {
        if (t === 0 || t === 1) {
          return t;
        }

        return -(amplitude * (2 ** (10 * (t - 1))) * Math.sin(((t - 1 - shift) * kTau) / period));
      }, json.direction);
    }
    case "cubicBezier":
      return cubicBezier(json.x1, json.y1, json.x2, json.y2);
    case "steps": {
      const { count } = json;
      const round = json.fromStart ? Math.ceil : Math.floor;

      return (t) => round(t * count) / count;
    }
    default:
      return json satisfies never;
  }
}

function withDefaults(
  type: EasingType,
  source: object
): EasingJSON {
  const json = { ...kDefaults[type] };
  for (const [key, fallback] of Object.entries(json)) {
    const field: unknown = Reflect.get(source, key);
    if (key !== "type" && fitsDefault(fallback, field)) {
      Reflect.set(json, key, field);
    }
  }

  return json;
}

function fitsDefault(
  fallback: unknown,
  field: unknown
): boolean {
  switch (typeof fallback) {
    case "number":
      return typeof field === "number" && Number.isFinite(field);
    case "boolean":
      return typeof field === "boolean";
    default:
      return EASING_DIRECTIONS.some((direction) => direction === field);
  }
}

function clampToBounds(
  json: EasingJSON
): EasingJSON {
  switch (json.type) {
    case "linear":
    case "sine":
    case "quad":
    case "cubic":
    case "quart":
    case "quint":
    case "expo":
    case "circ":
    case "bounce":
      return json;
    case "power":
      return {
        ...json,
        power: bounded(json.power, "power")
      };
    case "back":
      return {
        ...json,
        overshoot: bounded(json.overshoot, "overshoot")
      };
    case "elastic":
      return {
        ...json,
        amplitude: bounded(json.amplitude, "amplitude"),
        period: bounded(json.period, "period")
      };
    case "cubicBezier":
      return {
        ...json,
        x1: bounded(json.x1, "x"),
        y1: bounded(json.y1, "y"),
        x2: bounded(json.x2, "x"),
        y2: bounded(json.y2, "y")
      };
    case "steps":
      return {
        ...json,
        count: Math.round(bounded(json.count, "count"))
      };
    default:
      return json satisfies never;
  }
}

function bounded(
  value: number,
  name: EasingBoundName
): number {
  const bound = EASING_BOUNDS[name];

  return clamp(value, bound.min, bound.max);
}
