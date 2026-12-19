// Import Third-party Dependencies
import type { Node } from "three/webgpu";
import {
  abs,
  dot,
  float,
  floor,
  fract,
  If,
  int,
  Loop,
  pow,
  select,
  step,
  vec2,
  vec3,
  vec4
} from "three/tsl";

// CONSTANTS
const kStochasticCells = 3.4641016;
const kStochasticSharpness = 3;
const kTriplanarSharpness = 4;
const kTopAxis = 1;
const kMinProjectionShare = 0.04;
const kMinCellShare = 0.04;

type IntNode = Node<"int">;
type FloatNode = Node<"float">;
type Vec2Node = Node<"vec2">;
type Vec3Node = Node<"vec3">;
type Vec4Node = Node<"vec4">;
type BoolNode = Node<"bool">;

export type MapReader = (uv: Vec2Node, dx: Vec2Node, dy: Vec2Node) => Vec4Node;
export type ProjectionReader = (sample: Vec4Node, axis: IntNode) => Vec4Node;

export interface SurfaceMap {
  read: MapReader;
  enabled: BoolNode;
  project: ProjectionReader;
}

export interface SurfaceSampling {
  point: Vec3Node;
  dx: Vec3Node;
  dy: Vec3Node;
  triplanar: BoolNode;
  stochastic: BoolNode;
  weights: Vec3Node;
}

function hash22(
  cell: Vec2Node
): Vec2Node {
  const seed = fract(vec3(cell.x, cell.y, cell.x).mul(vec3(0.1031, 0.103, 0.0973)));
  const mixed = seed.add(dot(seed, seed.yzx.add(33.33)));

  return fract(mixed.xx.add(mixed.yz).mul(mixed.zy));
}

function pick<T extends Node>(
  index: IntNode,
  [first, second, third]: readonly [T, T, T]
): T {
  return select(index.equal(int(0)), first, select(index.equal(int(1)), second, third)) as T;
}

function range(
  name: string,
  three: BoolNode
) {
  return {
    start: int(0),
    end: select(three, int(3), int(1)),
    type: "int",
    condition: "<",
    name
  } as const;
}

function loopVariable(
  inputs: object,
  name: string
): IntNode {
  return (inputs as Record<string, IntNode>)[name];
}

function stochasticCells(
  uv: Vec2Node
): { offsets: [Vec2Node, Vec2Node, Vec2Node]; weights: Vec3Node; } {
  const skewed = vec2(uv.x, uv.y.mul(1.15470054).sub(uv.x.mul(0.57735027))).mul(kStochasticCells);
  const base = floor(skewed);
  const local = fract(skewed);
  const rest = float(1).sub(local.x).sub(local.y);
  const upper = rest.lessThan(0);
  const weights = pow(select(
    upper,
    vec3(rest.negate(), float(1).sub(local.y), float(1).sub(local.x)),
    vec3(rest, local.y, local.x)
  ), vec3(kStochasticSharpness));

  return {
    offsets: [
      hash22(select(upper, base.add(1), base)),
      hash22(select(upper, base.add(vec2(1, 0)), base.add(vec2(0, 1)))),
      hash22(select(upper, base.add(vec2(0, 1)), base.add(vec2(1, 0))))
    ],
    weights: weights.div(weights.x.add(weights.y).add(weights.z))
  };
}

export function sampleSurface<TMap extends string>(
  maps: Readonly<Record<TMap, SurfaceMap>>,
  sampling: SurfaceSampling
): Record<TMap, Vec4Node> {
  const { point, dx, dy, triplanar, stochastic } = sampling;
  const names = Object.keys(maps) as TMap[];
  const sums = createSumVars(names);
  const weights = significant(sampling.weights, kMinProjectionShare).toVar();
  Loop(range("axisIndex", triplanar), (projectionInputs) => {
    const axis = select(triplanar, loopVariable(projectionInputs, "axisIndex"), int(kTopAxis)).toVar();
    const share = select(
      triplanar,
      pick<FloatNode>(axis, [weights.x, weights.y, weights.z]),
      float(1)
    ).toVar();
    If(share.greaterThan(0), () => {
      const uv = pick(axis, [point.zy, point.xz, point.xy]).toVar();
      const uvDx = pick(axis, [dx.zy, dx.xz, dx.xy]).toVar();
      const uvDy = pick(axis, [dy.zy, dy.xz, dy.xy]).toVar();
      const offsets = [vec2(0).toVar(), vec2(0).toVar(), vec2(0).toVar()] as const;
      const cellWeights = vec3(1, 0, 0).toVar();
      If(stochastic, () => {
        const grid = stochasticCells(uv);
        offsets.forEach((offset, index) => offset.assign(grid.offsets[index]));
        cellWeights.assign(significant(grid.weights, kMinCellShare));
      });
      const samples = createSumVars(names);
      Loop(range("cell", stochastic), (cellInputs) => {
        const cell = loopVariable(cellInputs, "cell");
        const weight = pick<FloatNode>(cell, [cellWeights.x, cellWeights.y, cellWeights.z]).toVar();
        If(weight.greaterThan(0), () => {
          const offset = pick(cell, offsets).toVar();
          for (const name of names) {
            If(maps[name].enabled, () => {
              samples[name].addAssign(maps[name].read(uv.add(offset), uvDx, uvDy).mul(weight));
            });
          }
        });
      });
      for (const name of names) {
        sums[name].addAssign(maps[name].project(samples[name], axis).mul(share));
      }
    });
  });

  return sums;
}

function significant(
  shares: Vec3Node,
  threshold: number
): Vec3Node {
  const kept = shares.mul(step(threshold, shares));

  return kept.div(kept.x.add(kept.y).add(kept.z));
}

function createSumVars<TMap extends string>(
  names: readonly TMap[]
): Record<TMap, Vec4Node> {
  const vars: Partial<Record<TMap, Vec4Node>> = {};
  for (const name of names) {
    vars[name] = vec4(0).toVar();
  }

  return vars as Record<TMap, Vec4Node>;
}

export function triplanarWeights(
  normal: Vec3Node
): Vec3Node {
  const weights = pow(abs(normal), vec3(kTriplanarSharpness));

  return weights.div(weights.x.add(weights.y).add(weights.z));
}

export function whiteoutNormal(
  normal: Vec3Node,
  detail: Vec3Node,
  axis: IntNode
): Vec3Node {
  return pick(axis, [
    vec3(detail.xy.add(normal.zy), abs(detail.z).mul(normal.x)).zyx,
    vec3(detail.xy.add(normal.xz), abs(detail.z).mul(normal.y)).xzy,
    vec3(detail.xy.add(normal.xy), abs(detail.z).mul(normal.z))
  ]);
}
