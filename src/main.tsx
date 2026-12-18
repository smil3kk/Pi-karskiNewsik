import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Silently register PWA service worker for home-screen standalone launch & offline asset caching
registerSW({immediate: true});

createRoot(document.getElementById('root')!).render(<App />);
