// Import Internal Dependencies
import type { ActorComponent } from "../../../../actor/ActorComponent.ts";

export interface ScalarField {
  readonly data: Uint8Array<ArrayBuffer>;
  readonly width: number;
  readonly height: number;
  readonly originX: number;
  readonly originZ: number;
  readonly sizeX: number;
  readonly sizeZ: number;
}

export interface ScalarFieldSource extends ActorComponent<any> {
  readonly fieldOutputs: Readonly<Record<string, string>>;

  fieldAt(
    localHeight: number,
    output: string
  ): ScalarField | null;
}

export interface ScalarFieldOutput {
  readonly source: ScalarFieldSource;
  readonly output: string;
}

export interface ScalarFieldReader {
  field(
    name: string
  ): ScalarFieldOutput | null;
}

export function providesScalarField(
  component: ActorComponent<any>
): component is ScalarFieldSource {
  return "fieldOutputs" in component &&
    "fieldAt" in component &&
    typeof component.fieldAt === "function";
}
