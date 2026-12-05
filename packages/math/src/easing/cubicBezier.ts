// Import Internal Dependencies
import type { EaseFunction } from "./curves.ts";

interface Polynomial {
  a: number;
  b: number;
  c: number;
}

// CONSTANTS
const kEpsilon = 1e-7;
const kNewtonIterations = 8;
const kBisectionIterations = 50;
const kMinSlope = 1e-6;

export function cubicBezier(
  x1: number,
  y1: number,
  x2: number,
  y2: number
): EaseFunction {
  if (x1 === y1 && x2 === y2) {
    return (t) => t;
  }

  const x = polynomial(x1, x2);
  const y = polynomial(y1, y2);

  return (progress) => {
    if (progress <= 0) {
      return 0;
    }
    if (progress >= 1) {
      return 1;
    }

    return sample(y, solve(x, progress));
  };
}

function polynomial(
  p1: number,
  p2: number
): Polynomial {
  const c = 3 * p1;
  const b = (3 * (p2 - p1)) - c;

  return {
    a: 1 - c - b,
    b,
    c
  };
}

function sample(
  curve: Polynomial,
  t: number
): number {
  return ((((curve.a * t) + curve.b) * t) + curve.c) * t;
}

function slope(
  curve: Polynomial,
  t: number
): number {
  return (((3 * curve.a * t) + (2 * curve.b)) * t) + curve.c;
}

function solve(
  curve: Polynomial,
  x: number
): number {
  let t = x;
  for (let iteration = 0; iteration < kNewtonIterations; iteration++) {
    const error = sample(curve, t) - x;
    if (Math.abs(error) < kEpsilon) {
      return t;
    }

    const derivative = slope(curve, t);
    if (Math.abs(derivative) < kMinSlope) {
      break;
    }
    t -= error / derivative;
  }

  let low = 0;
  let high = 1;
  t = x;
  for (let iteration = 0; iteration < kBisectionIterations; iteration++) {
    const sampled = sample(curve, t);
    if (Math.abs(sampled - x) < kEpsilon) {
      return t;
    }
    if (x > sampled) {
      low = t;
    }
    else {
      high = t;
    }
    t = (low + high) / 2;
  }

  return t;
}
