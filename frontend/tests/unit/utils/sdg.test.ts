// happy-dom never fetches scripts; this stops it reporting that as an error
// @vitest-environment-options { "settings": { "handleDisabledFileLoadingAsSuccess": true } }

import { loadSdgElements } from '@/utils/sdg';

// Fixtures

const testLoader = { src: 'https://sdg.example.com/loader.js', integrity: 'sha384-test' };

// Tests

describe('loadSdgElements', () => {
  it('adds the script pinned to its integrity hash and fetched with CORS', () => {
    loadSdgElements(testLoader);

    const script = document.querySelector<HTMLScriptElement>(`script[src="${testLoader.src}"]`);
    expect(script?.integrity).toBe(testLoader.integrity);
    expect(script?.crossOrigin).toBe('anonymous');
    script?.remove();
  });
});
