export function stubProperty(
  target: object,
  property: PropertyKey,
  value: unknown
): () => void {
  const original = Object.getOwnPropertyDescriptor(target, property);
  Object.defineProperty(target, property, {
    configurable: true,
    writable: true,
    value
  });

  return () => {
    if (original === undefined) {
      Reflect.deleteProperty(target, property);
    }
    else {
      Object.defineProperty(target, property, original);
    }
  };
}
