// Import Third-party Dependencies
import {
  Fn,
  float,
  max,
  mix,
  oneMinus,
  smoothstep,
  uv,
  vec3,
  vec4
} from "three/tsl";

// Import Internal Dependencies
import { maskGate } from "../maskWeight.ts";
import type { TslNode, TslTextureNode } from "../tslNode.ts";

export interface JfaRingChannel {
  positionTexture: TslTextureNode;
  maskTexture: TslTextureNode;
}

export interface JfaCompositeUniforms {
  resolutionNode: TslNode<"vec2">;
  ringThicknessNode: TslNode<"float">;
  borderThicknessNode: TslNode<"float">;
  isolatedFillOpacityNode: TslNode<"float">;
  hasPriorityNode: TslNode<"float">;
  hasIsolatedNode: TslNode<"float">;
}

export function buildJfaRingComposite(
  uniforms: JfaCompositeUniforms,
  shared: JfaRingChannel,
  priority: JfaRingChannel,
  isolated: JfaRingChannel
) {
  const {
    resolutionNode,
    ringThicknessNode,
    borderThicknessNode,
    isolatedFillOpacityNode,
    hasPriorityNode,
    hasIsolatedNode
  } = uniforms;
  const noFillNode = float(0);

  return Fn(() => {
    const uvNode = uv();
    const pixelCoord = uvNode.mul(resolutionNode);

    function ring(
      channel: JfaRingChannel,
      fillOpacityNode: TslNode<"float">
    ) {
      const seedPos = channel.positionTexture.sample(uvNode).xy;
      const seedColor = channel.maskTexture.sample(seedPos.div(resolutionNode));
      const dist = pixelCoord.sub(seedPos).length();
      const ownSurface = maskGate(channel.maskTexture.sample(uvNode));

      const ringShape = oneMinus(smoothstep(ringThicknessNode, ringThicknessNode.add(1), dist));
      const borderMix = smoothstep(borderThicknessNode, borderThicknessNode.add(1), dist);
      const bandColor = mix(vec3(0, 0, 0), seedColor.rgb, borderMix);
      const band = ringShape.mul(oneMinus(ownSurface));

      const fill = seedColor.rgb.mul(fillOpacityNode).mul(ownSurface);

      return vec4(bandColor.mul(band).add(fill), max(band, ownSurface.mul(fillOpacityNode)));
    }

    const sharedRing = ring(shared, noFillNode);
    const priorityRing = ring(priority, noFillNode).mul(hasPriorityNode);
    const isolatedRing = ring(isolated, isolatedFillOpacityNode).mul(hasIsolatedNode);

    return max(max(sharedRing, priorityRing), isolatedRing);
  })();
}
