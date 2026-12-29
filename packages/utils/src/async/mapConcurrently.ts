export async function mapConcurrently<TItem, TResult>(
  items: Iterable<TItem>,
  concurrency: number,
  work: (item: TItem) => Promise<TResult>
): Promise<TResult[]> {
  const queue = [...items];
  const results: TResult[] = [];
  let next = 0;

  async function drain(): Promise<void> {
    while (next < queue.length) {
      const index = next++;
      try {
        results[index] = await work(queue[index]);
      }
      catch (error) {
        next = queue.length;

        throw error;
      }
    }
  }
  await Promise.all(
    Array.from({ length: concurrency }, () => drain())
  );

  return results;
}
