import { Camera, QrCode, Search } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';

import { Button, Card, CardBody, CardHeader } from '@/components/ui';
import { cn } from '@/lib/utils/cn';

import type { CheckInRequest } from '../types';

import { MemberSearch } from './MemberSearch';
import { QrScanner } from './QrScanner';
import { ScannerInput } from './ScannerInput';

type Tab = 'scan' | 'search';

interface CheckInPanelProps {
  onCheckIn: (request: CheckInRequest) => void;
  isChecking: boolean;
  /** Changes after every result so the scanner box clears and refocuses. */
  resultKey: unknown;
  /** The result card, shown under the inputs. */
  children?: ReactNode;
}

export function CheckInPanel({ onCheckIn, isChecking, resultKey, children }: CheckInPanelProps) {
  const [tab, setTab] = useState<Tab>('scan');
  const [cameraOn, setCameraOn] = useState(false);
  const id = useId();

  const tabs: { id: Tab; label: string; icon: typeof QrCode }[] = [
    { id: 'scan', label: 'Scan card', icon: QrCode },
    { id: 'search', label: 'Search member', icon: Search },
  ];

  return (
    <Card>
      <CardHeader title="Check in" description="Scan a member card or search by name." />
      <CardBody className="flex flex-col gap-5">
        <div role="tablist" aria-label="Check-in method" className="grid grid-cols-2 gap-2">
          {tabs.map(({ id: tabId, label, icon: Icon }) => (
            <button
              key={tabId}
              type="button"
              role="tab"
              id={`${id}-${tabId}-tab`}
              aria-controls={`${id}-${tabId}-panel`}
              aria-selected={tab === tabId}
              onClick={() => setTab(tabId)}
              className={cn(
                'flex h-12 items-center justify-center gap-2 rounded-lg border text-sm font-medium transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary',
                tab === tabId
                  ? 'border-brand-primary bg-brand-subtle text-brand-primary'
                  : 'border-border bg-surface text-carbon-700 hover:bg-carbon-50',
              )}
            >
              <Icon aria-hidden="true" className="h-5 w-5" />
              {label}
            </button>
          ))}
        </div>

        <div
          role="tabpanel"
          id={`${id}-${tab}-panel`}
          aria-labelledby={`${id}-${tab}-tab`}
          className="flex flex-col gap-4"
        >
          {tab === 'scan' ? (
            <>
              <ScannerInput
                onSubmit={(qrToken) => onCheckIn({ qrToken })}
                disabled={isChecking}
                resetKey={resultKey}
              />
              {cameraOn ? (
                <div className="flex flex-col gap-2">
                  <QrScanner onScan={(qrToken) => onCheckIn({ qrToken })} />
                  <Button
                    variant="tertiary"
                    className="self-start"
                    onClick={() => setCameraOn(false)}
                  >
                    Hide camera
                  </Button>
                </div>
              ) : (
                <Button
                  variant="secondary"
                  size="lg"
                  className="self-start"
                  leftIcon={<Camera aria-hidden="true" className="h-5 w-5" />}
                  onClick={() => setCameraOn(true)}
                >
                  Use camera
                </Button>
              )}
            </>
          ) : (
            <MemberSearch onCheckIn={(memberId) => onCheckIn({ memberId })} disabled={isChecking} />
          )}
        </div>

        {children}
      </CardBody>
    </Card>
  );
}
