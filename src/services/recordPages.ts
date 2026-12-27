// A short page marks the end. Continue after the last document even when
// the consumer deletes the page before requesting the next one.
export async function* recordPages<T>(
  read: (after: T | undefined, size: number) => Promise<T[]>,
  size = 50
): AsyncGenerator<T[]> {
  let after: T | undefined;
  for (;;) {
    const page = await read(after, size);
    if (!page.length) return;
    after = page[page.length - 1];
    const last = page.length < size;
    yield page;
    if (last) return;
  }
}
