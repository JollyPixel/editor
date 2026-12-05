export type EasingDirection = "in" | "out" | "inOut" | "outIn";

export type EasingCurveType =
  | "sine"
  | "quad"
  | "cubic"
  | "quart"
  | "quint"
  | "expo"
  | "circ"
  | "bounce";

export type LinearEasingJSON = {
  type: "linear";
};

export type PowerEasingJSON = {
  type: "power";
  direction: EasingDirection;
  power: number;
};

export type CurveEasingJSON = {
  type: EasingCurveType;
  direction: EasingDirection;
};

export type BackEasingJSON = {
  type: "back";
  direction: EasingDirection;
  overshoot: number;
};

export type ElasticEasingJSON = {
  type: "elastic";
  direction: EasingDirection;
  amplitude: number;
  period: number;
};

export type CubicBezierEasingJSON = {
  type: "cubicBezier";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
};

export type StepsEasingJSON = {
  type: "steps";
  count: number;
  fromStart: boolean;
};

export type EasingJSON =
  | LinearEasingJSON
  | PowerEasingJSON
  | CurveEasingJSON
  | BackEasingJSON
  | ElasticEasingJSON
  | CubicBezierEasingJSON
  | StepsEasingJSON;

export type EasingType = EasingJSON["type"];

export type EasingNumberParameterName =
  | "power"
  | "overshoot"
  | "amplitude"
  | "period"
  | "x1"
  | "y1"
  | "x2"
  | "y2"
  | "count";
