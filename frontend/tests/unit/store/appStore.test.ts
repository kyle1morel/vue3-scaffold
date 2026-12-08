import { setActivePinia, createPinia } from 'pinia';

import { useAppStore } from '@/store';

import type { StoreGeneric } from 'pinia';

// Mocks

// Fixtures

// Mount

beforeEach(() => {
  setActivePinia(createPinia());
  vi.clearAllMocks();
});

// Tests

describe('App Store', () => {
  let appStore: StoreGeneric;

  beforeEach(() => {
    appStore = useAppStore();
  });

  it('beginDeterminateLoading', () => {
    appStore.beginDeterminateLoading();
    expect(appStore.getLoadingValue).toBe(0);
    expect(appStore.getLoadingCalls).toBe(1);
    expect(appStore.getLoadingMode).toBe('determinate');
    expect(appStore.getIsLoading).toBeTruthy();
  });

  it('beginIndeterminateLoading', () => {
    appStore.beginIndeterminateLoading();
    expect(appStore.getLoadingCalls).toBe(1);
    expect(appStore.getLoadingMode).toBe('indeterminate');
    expect(appStore.getIsLoading).toBeTruthy();
  });

  it('endDeterminateLoading', () => {
    appStore.endDeterminateLoading();
    expect(appStore.getLoadingValue).toBe(100);
    setTimeout(() => {
      expect(appStore.getLoadingCalls).toBe(-1);
    }, 300);
  });

  describe('overlapping determinate loads', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('keeps one interval when a load begins before the last one ends', () => {
      const setIntervalSpy = vi.spyOn(globalThis, 'setInterval');
      const clearIntervalSpy = vi.spyOn(globalThis, 'clearInterval');

      appStore.beginDeterminateLoading();
      const first = setIntervalSpy.mock.results[0]?.value;
      appStore.beginDeterminateLoading();

      expect(setIntervalSpy).toHaveBeenCalledTimes(2);
      expect(clearIntervalSpy).toHaveBeenCalledTimes(2);
      expect(clearIntervalSpy).toHaveBeenCalledWith(first);
    });

    it('keeps the interval running until the last load ends', () => {
      appStore.beginDeterminateLoading();
      appStore.endDeterminateLoading();
      appStore.beginDeterminateLoading();
      vi.advanceTimersByTime(300);

      expect(appStore.getLoadingCalls).toBe(1);
      expect(appStore.loadingInterval).toBeDefined();

      appStore.endDeterminateLoading();
      vi.advanceTimersByTime(300);

      expect(appStore.getLoadingCalls).toBe(0);
      expect(appStore.loadingInterval).toBeUndefined();
      expect(vi.getTimerCount()).toBe(0);
    });
  });

  it('endIndeterminateLoading', () => {
    appStore.endIndeterminateLoading();
    setTimeout(() => {
      expect(appStore.getLoadingCalls).toBe(-1);
    }, 300);
  });
});
