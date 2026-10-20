import { Badge, Skeleton } from '@/components/ui';
import { formatDateTime } from '@/lib/utils/date';

import { LOGIN_FAILURE_LABEL } from '../loginErrors';
import type { LoginAttempt } from '../types';

interface LoginHistoryTableProps {
  items: LoginAttempt[] | undefined;
  isLoading: boolean;
  caption: string;
}

/** Sign-in attempts, newest first (own account and staff-user drawer). */
export function LoginHistoryTable({ items, isLoading, caption }: LoginHistoryTableProps) {
  if (isLoading) {
    return (
      <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading sign-in history">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-8 w-full" />
        ))}
      </div>
    );
  }

  if (!items?.length) {
    return <p className="text-sm text-muted">No sign-ins recorded yet.</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="text-xs uppercase tracking-wide text-muted">
          <tr>
            <th scope="col" className="py-2 pr-4 font-medium">
              When
            </th>
            <th scope="col" className="py-2 pr-4 font-medium">
              Result
            </th>
            <th scope="col" className="py-2 pr-4 font-medium">
              Device
            </th>
            <th scope="col" className="py-2 font-medium">
              IP address
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {items.map((attempt) => (
            <tr key={attempt.id}>
              <td className="whitespace-nowrap py-2 pr-4">{formatDateTime(attempt.at)}</td>
              <td className="py-2 pr-4">
                {attempt.success ? (
                  <Badge variant="active">Successful</Badge>
                ) : (
                  <Badge variant="expired">
                    {attempt.failureCode
                      ? `Failed · ${LOGIN_FAILURE_LABEL[attempt.failureCode]}`
                      : 'Failed'}
                  </Badge>
                )}
              </td>
              <td className="py-2 pr-4">{attempt.device}</td>
              <td className="py-2 font-mono text-xs">{attempt.ip}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
