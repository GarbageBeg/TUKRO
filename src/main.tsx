import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { isNativePlatform } from './core/native';
import App from './App.tsx';
import 'katex/dist/katex.min.css';
import './index.css';

// Register offline service worker on browser/PWA only; skip when bundled natively via Capacitor.
if (!isNativePlatform() && import.meta.env.PROD && 'serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onRegisteredSW() {
      // Service worker registered for offline browser/PWA use.
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
