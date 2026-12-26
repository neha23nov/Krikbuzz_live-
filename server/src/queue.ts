let queue: Promise<unknown> = Promise.resolve();

// Runs database jobs one at a time, in order
export function exclusive<T>(job: () => Promise<T>): Promise<T> {
  const result = queue.then(job);
  queue = result.catch(() => {});
  return result;
}