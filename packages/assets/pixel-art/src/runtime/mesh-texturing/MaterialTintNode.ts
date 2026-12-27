// Import Third-party Dependencies
import {
  Node,
  type NodeBuilder
} from "three/webgpu";
import {
  materialReference,
  vec3
} from "three/tsl";

export class MaterialTintNode extends Node<"vec3"> {
  readonly color = materialReference("color", "color");
  readonly colorless: Node<"vec3"> = vec3(1);

  constructor() {
    super("vec3");
  }

  override setup(
    builder: NodeBuilder
  ): Node<"color"> | Node<"vec3"> {
    return builder.material !== null && "color" in builder.material ?
      this.color :
      this.colorless;
  }
}
