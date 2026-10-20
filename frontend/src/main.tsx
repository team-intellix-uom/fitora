import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from '@/app/App';

import '@/styles/globals.css';

async function enableMocking(): Promise<void> {
  // Inlined (not isMockApiEnabled()) so production builds drop the mock chunk entirely.
  if (import.meta.env.DEV && import.meta.env.VITE_USE_MOCKS === 'true') {
    const { startMockWorker } = await import('@/mocks/browser');
    await startMockWorker();
  }
}

const container = document.getElementById('root');
if (!container) throw new Error('Root element #root not found');

void enableMocking().then(() => {
  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
