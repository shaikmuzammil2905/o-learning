import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import './index.css';
import App from './App';

// Initialize mobile safe area insets for Android
if (Capacitor.isNativePlatform()) {
  document.documentElement.classList.add('capacitor-native');

  const updateInsets = () => {
    const bridge = (window as unknown as { AndroidInsets?: { getTop?: () => number; getBottom?: () => number } }).AndroidInsets;
    const top = bridge?.getTop ? bridge.getTop() : 36;
    const bottom = bridge?.getBottom ? bridge.getBottom() : 48;
    document.documentElement.style.setProperty('--safe-area-inset-top', `${top}px`);
    document.documentElement.style.setProperty('--safe-area-inset-bottom', `${bottom}px`);
  };

  updateInsets();
  window.addEventListener('load', updateInsets);
  window.addEventListener('resize', updateInsets);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

