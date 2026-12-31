// Import Third-party Dependencies
import type {
  ArrayNode,
  Node
} from "three/webgpu";
import {
  array,
  clamp,
  element,
  exp2,
  float,
  floor,
  Fn,
  fract,
  If,
  int,
  length,
  Loop,
  mix,
  round,
  select,
  vec2,
  vec3
} from "three/tsl";

// Import Internal Dependencies
import { LEAF_SPACING } from "../lod/LodRanges.ts";
import type { HeightField } from "./heightField.ts";

// CONSTANTS
export const SEAM_NONE = -64;
export const NO_MORPH = 0;
const kMorphStart = 0.7;
const kPlainPoints = 5;
const kMorphPoints = 7;
const kSeamPoints = 9;

type FloatNode = Node<"float">;
type Vec2Node = Node<"vec2">;
type Vec3Node = Node<"vec3">;

export interface NodeVertex {
  world: Vec2Node;
  sample: Vec2Node;
  spacing: FloatNode;
  seamLod: FloatNode;
  morphEnd: FloatNode;
  lodEye: Vec3Node;
}

export interface VertexSurface {
  height: FloatNode;
  meshNormal: Vec3Node;
}

interface LevelCell {
  cell: Vec2Node;
  position: Vec2Node;
  heights: readonly [FloatNode, FloatNode, FloatNode, FloatNode];
}

export function vertexSurface(
  field: Pick<HeightField, "heightAt">,
  vertex: NodeVertex
): VertexSurface {
  const { world, sample, spacing, seamLod, morphEnd, lodEye } = vertex;
  const surface = Fn(() => {
    const levelSpacing = exp2(seamLod).mul(LEAF_SPACING).toVar();
    const levelPosition = sample.div(levelSpacing).toVar();
    const levelCell = floor(levelPosition).toVar();
    const index = round(world.div(spacing)).toVar();
    const odd = index.sub(floor(index.mul(0.5)).mul(2)).greaterThan(0.5);
    const toward = select(
      odd.x.and(odd.y),
      select(isMainDiagonal(floor(index.mul(0.5))), vec2(-1, -1), vec2(1, -1)),
      select(odd.x, vec2(-1, 0), vec2(0, -1))
    ).mul(spacing).toVar();
    const onSeam = seamLod.greaterThan(SEAM_NONE / 2).toVar();
    const morphing = onSeam.not()
      .and(morphEnd.greaterThan(NO_MORPH))
      .and(odd.x.or(odd.y))
      .toVar();
    function levelCorner(
      dx: number,
      dz: number
    ): Vec2Node {
      return levelCell.add(vec2(dx, dz)).mul(levelSpacing);
    }
    function neighbour(
      dx: number,
      dz: number
    ): Vec2Node {
      return sample.add(vec2(dx, dz).mul(spacing));
    }

    const points = array([
      sample,
      neighbour(-1, 0),
      neighbour(1, 0),
      neighbour(0, -1),
      neighbour(0, 1),
      select(onSeam, levelCorner(0, 0), sample.add(toward)),
      select(onSeam, levelCorner(1, 0), sample.sub(toward)),
      levelCorner(0, 1),
      levelCorner(1, 1)
    ]).toVar() as unknown as ArrayNode<"vec2">;
    const heights = array("float", kSeamPoints).toVar() as unknown as ArrayNode<"float">;
    const count = select(
      onSeam,
      int(kSeamPoints),
      select(morphing, int(kMorphPoints), int(kPlainPoints))
    ).toVar();
    Loop({ start: int(0), end: count, type: "int", condition: "<" }, ({ i }) => {
      element(heights, i).assign(field.heightAt(element(points, i)));
    });
    function heightAtPoint(
      point: number
    ): FloatNode {
      return element(heights, int(point));
    }

    const height = heightAtPoint(0).toVar();
    If(onSeam, () => {
      height.assign(levelHeight({
        cell: levelCell,
        position: levelPosition.sub(levelCell),
        heights: [heightAtPoint(5), heightAtPoint(6), heightAtPoint(7), heightAtPoint(8)]
      }));
    }).ElseIf(morphing, () => {
      const distance = length(vec3(world.x, height, world.y).sub(lodEye));
      const morph = clamp(distance.div(morphEnd).sub(kMorphStart).div(1 - kMorphStart), 0, 1);
      height.assign(mix(height, heightAtPoint(5).add(heightAtPoint(6)).mul(0.5), morph));
    });

    return vec3(
      height,
      heightAtPoint(1).sub(heightAtPoint(2)),
      heightAtPoint(3).sub(heightAtPoint(4))
    );
  })().toVar() as Vec3Node;

  return {
    height: surface.x,
    meshNormal: vec3(surface.y, spacing.mul(2), surface.z)
  };
}

function levelHeight(
  { cell, position, heights }: LevelCell
): FloatNode {
  const u = position.x;
  const v = position.y;
  const [h00, h10, h01, h11] = heights;
  const mainHeight = select(
    u.greaterThanEqual(v),
    h00.add(u.mul(h10.sub(h00))).add(v.mul(h11.sub(h10))),
    h00.add(v.mul(h01.sub(h00))).add(u.mul(h11.sub(h01)))
  );
  const antiHeight = select(
    u.add(v).lessThanEqual(1),
    h00.add(u.mul(h10.sub(h00))).add(v.mul(h01.sub(h00))),
    h11.add(float(1).sub(u).mul(h01.sub(h11))).add(float(1).sub(v).mul(h10.sub(h11)))
  );

  return select(isMainDiagonal(cell), mainHeight, antiHeight);
}

function isMainDiagonal(
  cell: Vec2Node
): Node<"bool"> {
  return fract(cell.x.add(cell.y).mul(0.5)).lessThan(0.25);
}
