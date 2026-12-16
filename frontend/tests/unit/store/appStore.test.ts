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

  describe('ending loads', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('ends an indeterminate load after a short delay', () => {
      appStore.beginIndeterminateLoading();
      appStore.endIndeterminateLoading();
      expect(appStore.getIsLoading).toBe(true);

      vi.advanceTimersByTime(300);

      expect(appStore.getIsLoading).toBe(false);
      expect(appStore.getLoadingCalls).toBe(0);
    });

    it('keeps one interval running until the last overlapping load ends', () => {
      appStore.beginDeterminateLoading();
      appStore.endDeterminateLoading();
      appStore.beginDeterminateLoading();
      vi.advanceTimersByTime(300);

      expect(appStore.getLoadingCalls).toBe(1);
      expect(appStore.loadingInterval).toBeDefined();

      appStore.endDeterminateLoading();
      expect(appStore.getLoadingValue).toBe(100);
      vi.advanceTimersByTime(300);

      expect(appStore.getLoadingCalls).toBe(0);
      expect(appStore.loadingInterval).toBeUndefined();
      expect(vi.getTimerCount()).toBe(0);
    });
  });
});
