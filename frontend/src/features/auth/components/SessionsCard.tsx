import { Monitor, Smartphone } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { ROUTES } from '@/app/router/routes';
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  ConfirmDialog,
  Skeleton,
  toast,
} from '@/components/ui';
import { getErrorMessage } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth';
import { formatDateTime } from '@/lib/utils/date';

import { useRevokeSessionMutation, useSessionsQuery } from '../api';
import type { Session } from '../types';

const isMobile = (device: string) => /iphone|ipad|android|mobile/i.test(device);

export function SessionsCard() {
  const sessions = useSessionsQuery();
  const revoke = useRevokeSessionMutation();
  const { logoutAll } = useAuth();
  const navigate = useNavigate();
  const [toRevoke, setToRevoke] = useState<Session | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  function confirmRevoke() {
    if (!toRevoke) return;
    revoke.mutate(toRevoke.id, {
      onSuccess: () => toast.success(`Signed out ${toRevoke.device}`),
      onSettled: () => setToRevoke(null),
    });
  }

  async function confirmLogoutAll() {
    setLoggingOutAll(true);
    try {
      await logoutAll();
      navigate(ROUTES.auth.login, { replace: true });
    } catch (error) {
      toast.error(getErrorMessage(error));
      setLoggingOutAll(false);
      setConfirmAll(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Active sessions"
        description="Devices where you are signed in to Fitora."
        actions={
          <Button variant="secondary" size="sm" onClick={() => setConfirmAll(true)}>
            Log out of all devices
          </Button>
        }
      />
      <CardBody>
        {sessions.isPending ? (
          <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading sessions">
            {[0, 1].map((i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : sessions.isError ? (
          <p className="text-sm text-danger">Couldn&apos;t load your sessions.</p>
        ) : (
          <ul className="divide-y divide-border" aria-label="Active sessions">
            {sessions.data.map((session) => {
              const Icon = isMobile(session.device) ? Smartphone : Monitor;
              return (
                <li key={session.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                  <Icon aria-hidden="true" className="h-5 w-5 shrink-0 text-muted" />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-carbon-900">
                      {session.device}
                      {session.current && <Badge variant="active">This device</Badge>}
                    </p>
                    <p className="text-xs text-muted">
                      {[session.location, session.ip].filter(Boolean).join(' · ')} · Last active{' '}
                      {formatDateTime(session.lastSeenAt)}
                    </p>
                  </div>
                  {!session.current && (
                    <Button
                      variant="tertiary"
                      size="sm"
                      onClick={() => setToRevoke(session)}
                      aria-label={`Sign out ${session.device}`}
                    >
                      Sign out
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardBody>

      <ConfirmDialog
        open={toRevoke !== null}
        title="Sign out this device?"
        description={
          toRevoke ? `${toRevoke.device} (${toRevoke.ip}) will need to sign in again.` : undefined
        }
        confirmLabel="Sign out"
        destructive
        loading={revoke.isPending}
        onConfirm={confirmRevoke}
        onCancel={() => setToRevoke(null)}
      />
      <ConfirmDialog
        open={confirmAll}
        title="Log out of all devices?"
        description="You will be signed out everywhere, including this device."
        confirmLabel="Log out everywhere"
        destructive
        loading={loggingOutAll}
        onConfirm={() => void confirmLogoutAll()}
        onCancel={() => setConfirmAll(false)}
      />
    </Card>
  );
}
