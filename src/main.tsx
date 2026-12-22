import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import './app/styles.css';
import './app/game.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');
createRoot(root).render(<App />);

// Offline use: after the first visit the application's own files are cached (public/sw.js). Production builds only.
if (import.meta.env.PROD && 'serviceWorker' in navigator && window.location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((error: unknown) => console.warn('[singularity] offline cache unavailable', error));
  });
}
