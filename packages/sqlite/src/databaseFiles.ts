export function databaseFiles(
  name: string
): string[] {
  return [
    name,
    `${name}-journal`,
    `${name}-wal`,
    `${name}-shm`
  ];
}

export function replicationFolder(
  name: string
): string {
  return `${name}-litestream`;
}
