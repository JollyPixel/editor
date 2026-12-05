// Import Internal Dependencies
import {
  Easing,
  EASING_DIRECTIONS,
  EASING_TYPES
} from "#src/index.ts";

export function everyEasing(): Easing[] {
  return EASING_TYPES.flatMap((type) => {
    const json = Easing.create(type).toJSON();
    if (!("direction" in json)) {
      return [Easing.from(json)];
    }

    return EASING_DIRECTIONS.map((direction) => Easing.from({
      ...json,
      direction
    }));
  });
}
