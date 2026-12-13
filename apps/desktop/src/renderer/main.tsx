import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.js';
import './index.css';

const container = document.getElementById('root');
if (!container) throw new Error('Root element not found');

createRoot(container).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

// Сообщаем фолбэку в index.html, что интерфейс поднялся.
requestAnimationFrame(() => {
  window.dispatchEvent(new Event('mcp3d:booted'));
  document.getElementById('boot-error')?.setAttribute('hidden', '');
});
