/**
 * Runs a transaction, giving up if it can't start in time, such as when every pooled connection is busy.
 * @typeParam T - Result type of the transaction.
 * @param maxWait - The longest to wait for the transaction to start, in milliseconds.
 * @param run - Runs the transaction, which must call `started` first so one that starts too late rolls back.
 * @returns The result of the transaction.
 * @throws {@link Error} If the transaction didn't start in time.
 */
export async function startWithin<T>(maxWait: number, run: (started: () => void) => Promise<T>): Promise<T> {
  const { promise: expired, reject } = Promise.withResolvers<never>();
  const error = new Error(`Unable to start a transaction within ${maxWait}ms`);
  let isLate = false;

  const timer = setTimeout(() => {
    isLate = true;
    reject(error);
  }, maxWait);

  const started = () => {
    if (isLate) throw error;
    clearTimeout(timer);
  };

  try {
    return await Promise.race([run(started), expired]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Waits for work inside a transaction, giving up if it takes too long. Throwing inside the transaction rolls it back,
 * once any query that is running ends. GuardedPostgresDialect refuses the queries that the work still makes.
 * @typeParam T - Result type of the work.
 * @param timeout - The longest the work may take, in milliseconds.
 * @param work - The work to wait for.
 * @returns The result of the work.
 * @throws {@link Error} If the work didn't finish in time.
 */
export async function finishWithin<T>(timeout: number, work: Promise<T>): Promise<T> {
  const { promise: expired, reject } = Promise.withResolvers<never>();
  const timer = setTimeout(() => reject(new Error(`Transaction took longer than ${timeout}ms`)), timeout);

  try {
    return await Promise.race([work, expired]);
  } finally {
    clearTimeout(timer);
  }
}
