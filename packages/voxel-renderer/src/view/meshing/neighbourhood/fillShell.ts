export function fillShell(
  window: Int8Array | Int32Array | Uint8Array,
  span: number,
  border: number,
  values: { inside: number; shell: number; }
): void {
  const { inside, shell } = values;
  const plane = span * span;
  const end = span - border;

  window.fill(inside, 0, plane * span);
  window.fill(shell, 0, border * plane);
  window.fill(shell, end * plane, plane * span);
  for (let z = border; z < end; z++) {
    const base = z * plane;
    window.fill(shell, base, base + (border * span));
    window.fill(shell, base + (end * span), base + plane);
    for (let y = border; y < end; y++) {
      const row = base + (y * span);
      for (let x = 0; x < border; x++) {
        window[row + x] = shell;
        window[row + end + x] = shell;
      }
    }
  }
}
