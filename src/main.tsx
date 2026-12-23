import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {ErrorBoundary} from './core/ErrorBoundary.tsx';
import './index.css';

declare global {
  interface Window {
    __vyroniqUpdateSW?: (reloadPage?: boolean) => Promise<void>;
  }
}

const isNativeCapacitor =
  typeof window !== 'undefined' &&
  Boolean(
    (window as {Capacitor?: {isNativePlatform?: () => boolean}}).Capacitor?.isNativePlatform?.()
  );

if (
  import.meta.env.PROD &&
  !isNativeCapacitor &&
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator
) {
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      window.dispatchEvent(new CustomEvent('vyroniq:sw-need-refresh'));
    },
    onOfflineReady() {
      window.dispatchEvent(new CustomEvent('vyroniq:sw-offline-ready'));
    },
  });
  window.__vyroniqUpdateSW = updateSW;
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
