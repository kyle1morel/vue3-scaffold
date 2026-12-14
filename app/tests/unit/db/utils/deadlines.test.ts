import { finishWithin, startWithin } from '#src/db/utils/deadlines';

// Work that never finishes
const forever = () => new Promise<never>(() => undefined);

describe('deadlines', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('startWithin', () => {
    it('returns the result of a transaction that starts in time', async () => {
      const result = startWithin(100, async (started) => {
        started();
        return 'done';
      });

      await expect(result).resolves.toBe('done');
    });

    it('rejects when the transaction has not started in time', async () => {
      const result = startWithin(100, forever);
      const assertion = expect(result).rejects.toThrow('Unable to start a transaction within 100ms');

      await vi.advanceTimersByTimeAsync(100);

      await assertion;
    });

    it('makes a transaction that starts too late throw, so it rolls back', async () => {
      const { promise: connected, resolve: connect } = Promise.withResolvers<void>();
      let lateStart: unknown;
      const result = startWithin(100, async (started) => {
        await connected;
        try {
          started();
        } catch (error) {
          lateStart = error;
        }
      });
      const assertion = expect(result).rejects.toThrow('Unable to start a transaction within 100ms');

      await vi.advanceTimersByTimeAsync(100);
      connect();
      await assertion;
      await vi.advanceTimersByTimeAsync(0);

      expect(lateStart).toEqual(new Error('Unable to start a transaction within 100ms'));
    });

    it('stops waiting once the transaction starts', async () => {
      const { promise: work, resolve: finish } = Promise.withResolvers<string>();
      const result = startWithin(100, async (started) => {
        started();
        return work;
      });

      await vi.advanceTimersByTimeAsync(500);
      finish('done');

      await expect(result).resolves.toBe('done');
    });
  });

  describe('finishWithin', () => {
    it('returns the result of work that finishes in time', async () => {
      await expect(finishWithin(100, Promise.resolve('done'))).resolves.toBe('done');
    });

    it('rejects when the work takes too long', async () => {
      const result = finishWithin(100, forever());
      const assertion = expect(result).rejects.toThrow('Transaction took longer than 100ms');

      await vi.advanceTimersByTimeAsync(100);

      await assertion;
    });

    it('clears its timer once the work finishes', async () => {
      await finishWithin(100, Promise.resolve('done'));

      expect(vi.getTimerCount()).toBe(0);
    });
  });
});
