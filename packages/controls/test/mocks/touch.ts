export function createTouch(
  identifier: number,
  clientX: number,
  clientY: number
): Touch {
  return { identifier, clientX, clientY } as Touch;
}
