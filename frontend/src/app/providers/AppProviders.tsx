import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import type { ReactNode } from 'react';

import { ErrorBoundary } from '@/components/common';
import { Toaster } from '@/components/ui';
import { AuthProvider, type AuthUser } from '@/lib/auth';
import { BranchProvider } from '@/lib/branch';
import { queryClient as defaultQueryClient } from '@/lib/query/queryClient';

interface AppProvidersProps {
  children: ReactNode;
  /** Tests pass a fresh client; the app uses the singleton. */
  queryClient?: QueryClient;
  /** Tests can start signed in (skips session restore). */
  initialUser?: AuthUser | null;
}

/**
 * Provider order matters:
 *   ErrorBoundary  – catches anything below
 *   QueryClient    – Auth/Branch use it (clear on logout, invalidate on branch change)
 *   Auth → Branch  – branch scope belongs to the signed-in tenant
 *   Toaster        – global toast outlet
 */
export function AppProviders({
  children,
  queryClient = defaultQueryClient,
  initialUser,
}: AppProvidersProps) {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider initialUser={initialUser}>
          <BranchProvider>
            {children}
            <Toaster />
          </BranchProvider>
        </AuthProvider>
        {import.meta.env.DEV && import.meta.env.MODE !== 'test' && (
          <ReactQueryDevtools initialIsOpen={false} buttonPosition="bottom-left" />
        )}
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
