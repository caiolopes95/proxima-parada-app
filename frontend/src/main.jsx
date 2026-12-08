import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './index.css';
import './styles/home-refresh.css';
import './styles/payment-demo.css';
import { createRuntime } from './services/runtime.js';
import { RuntimeProvider } from './contexts/RuntimeContext.jsx';

const runtime = createRuntime();
if (import.meta.hot) import.meta.hot.dispose(() => runtime.dispose());

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <RuntimeProvider runtime={runtime}><App /></RuntimeProvider>
  </StrictMode>,
);
