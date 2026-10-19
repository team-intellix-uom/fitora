import { MutationCache, QueryCache, QueryClient, type DefaultOptions } from '@tanstack/react-query';

import { getErrorMessage, hasFieldErrors, isApiError } from '@/lib/api/errors';
import { toast } from '@/lib/toast/toastStore';

declare module '@tanstack/react-query' {
  interface Register {
    /**
     * `meta: { silent: true }` suppresses the global error toast for a query or
     * mutation (e.g. it renders its own error state).
     */
    queryMeta: { silent?: boolean };
    mutationMeta: { silent?: boolean };
  }
}

const MAX_RETRIES = 1;

export function shouldRetry(failureCount: number, error: unknown): boolean {
  // Never retry client errors (4xx): they will not succeed on a second attempt.
  if (isApiError(error) && error.isClientError) return false;
  return failureCount < MAX_RETRIES;
}

function notify(error: unknown, silent: boolean | undefined): void {
  // Field errors belong in the form (see applyFieldErrors), not in a toast.
  if (silent || hasFieldErrors(error)) return;
  toast.error(getErrorMessage(error));
}

export function createQueryClient(queryOverrides: DefaultOptions['queries'] = {}): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => notify(error, query.meta?.silent),
    }),
    mutationCache: new MutationCache({
      onError: (error, _vars, _ctx, mutation) => notify(error, mutation.meta?.silent),
    }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: shouldRetry,
        refetchOnWindowFocus: false,
        ...queryOverrides,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

/** App-wide singleton. Tests create their own via createQueryClient(). */
export const queryClient = createQueryClient();
