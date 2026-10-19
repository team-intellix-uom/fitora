import { RouterProvider } from 'react-router-dom';

import { FullPageLoader } from '@/components/common';

import { AppProviders } from './providers/AppProviders';
import { createAppRouter } from './router/router';

const router = createAppRouter();

export function App() {
  return (
    <AppProviders>
      <RouterProvider
        router={router}
        fallbackElement={<FullPageLoader />}
        future={{ v7_startTransition: true }}
      />
    </AppProviders>
  );
}
