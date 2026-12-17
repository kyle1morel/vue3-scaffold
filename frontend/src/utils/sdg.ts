import type { SdgLoader } from '@/types';

/**
 * Adds the script that defines the sdg-header and sdg-footer elements. If it's blocked, altered or unreachable, the
 * browser or the script logs why, and the page shows neither element.
 * @param loader - The script's URL and integrity hash.
 */
export function loadSdgElements(loader: SdgLoader): void {
  const script = document.createElement('script');
  script.src = loader.src;
  script.integrity = loader.integrity;
  // Browsers check the integrity of another origin's script only when it's fetched with CORS.
  script.crossOrigin = 'anonymous';
  document.head.append(script);
}
