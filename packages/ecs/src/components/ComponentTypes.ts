// Import Internal Dependencies
import type { Points } from "./Points.ts";
import type { Behavior } from "./script/Behavior.ts";

export interface ComponentTypes {
  Points: Points;
  ScriptBehavior: Behavior<any>;
}
