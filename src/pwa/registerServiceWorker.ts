/**
 * Registers the app-shell service worker that makes the PWA installable and
 * lets the shell load offline. API responses are never cached by the worker.
 */
export function registerServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  if (!window.isSecureContext) return;

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(error => {
      console.warn('[pwa] Service worker registration failed:', error);
    });
  });
}
