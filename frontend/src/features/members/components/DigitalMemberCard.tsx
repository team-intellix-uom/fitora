import { Download, Printer } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useRef, useState } from 'react';

import { Logo } from '@/components/common';
import { Button, toast } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { formatDate } from '@/lib/utils/date';

import { memberFullName, memberInitials } from '../display';
import { cardImage } from '../memberCardImage';
import type { Member } from '../types';

export interface DigitalMemberCardProps {
  member: Pick<
    Member,
    | 'firstName'
    | 'lastName'
    | 'memberNumber'
    | 'photoUrl'
    | 'qrToken'
    | 'homeBranchName'
    | 'joinedOn'
  >;
  /** Defaults to the signed-in user's gym (tenant) name. */
  gymName?: string;
  /** Show Print and Download PNG. Default true. */
  actions?: boolean;
}

/**
 * The member's card: gym, logo, name, number, photo and the check-in QR code
 * (encodes `qrToken` only; attendance resolves it). Print and PNG download use
 * the same drawing (memberCardImage.ts). Used on the staff profile and,
 * through the public index, by the member portal.
 */
export function DigitalMemberCard({ member, gymName, actions = true }: DigitalMemberCardProps) {
  const { user } = useAuth();
  const gym = gymName ?? user?.tenantName ?? 'Fitora';
  const qrRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState<'print' | 'download' | null>(null);
  const fullName = memberFullName(member);

  async function exportCard(kind: 'print' | 'download') {
    const qrSvg = qrRef.current?.querySelector('svg');
    if (!qrSvg) return;
    setBusy(kind);
    try {
      const blob = await cardImage.draw({
        gymName: gym,
        fullName,
        memberNumber: member.memberNumber,
        branchName: member.homeBranchName,
        memberSince: formatDate(member.joinedOn),
        initials: memberInitials(member),
        photoUrl: member.photoUrl,
        qrSvg,
      });
      if (kind === 'download') cardImage.download(blob, `${member.memberNumber}-card.png`);
      else cardImage.print(blob, `${fullName} – ${member.memberNumber}`);
    } catch {
      toast.error(
        kind === 'download'
          ? 'The card could not be downloaded.'
          : 'The card could not be printed.',
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col items-center gap-4">
      <figure
        aria-label={`Member card of ${fullName}`}
        className="flex aspect-[1.586] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-card"
      >
        <div className="flex items-center justify-between gap-3 bg-brand-primary px-5 py-3 text-white">
          <span className="truncate font-display text-base font-semibold">{gym}</span>
          <span className="text-[10px] font-semibold uppercase tracking-widest">Member</span>
        </div>

        <div className="flex flex-1 items-center gap-4 px-5">
          {member.photoUrl ? (
            <img
              src={member.photoUrl}
              alt=""
              className="h-20 w-20 shrink-0 rounded-xl object-cover"
            />
          ) : (
            <span
              aria-hidden="true"
              className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-brand-subtle text-2xl font-semibold text-brand-primary"
            >
              {memberInitials(member)}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-carbon-900">{fullName}</p>
            <p className="font-mono text-sm text-carbon-900">{member.memberNumber}</p>
            <p className="truncate text-xs text-muted">{member.homeBranchName}</p>
            <p className="truncate text-xs text-muted">
              Member since {formatDate(member.joinedOn)}
            </p>
          </div>
          <div ref={qrRef} className="flex shrink-0 flex-col items-center gap-1">
            <QRCodeSVG
              value={member.qrToken}
              size={104}
              level="M"
              marginSize={0}
              title={`Check-in QR code for ${member.memberNumber}`}
            />
            <span className="text-[10px] text-muted">Scan at check-in</span>
          </div>
        </div>

        <figcaption className="flex items-center border-t border-border px-5 py-2">
          <Logo className="h-5" />
          <span className="sr-only">
            {fullName}, member number {member.memberNumber}, {member.homeBranchName}
          </span>
        </figcaption>
      </figure>

      {actions && (
        <div className="flex flex-wrap justify-center gap-2">
          <Button
            variant="secondary"
            leftIcon={<Printer aria-hidden="true" className="h-4 w-4" />}
            loading={busy === 'print'}
            disabled={busy !== null}
            onClick={() => void exportCard('print')}
          >
            Print
          </Button>
          <Button
            variant="secondary"
            leftIcon={<Download aria-hidden="true" className="h-4 w-4" />}
            loading={busy === 'download'}
            disabled={busy !== null}
            onClick={() => void exportCard('download')}
          >
            Download PNG
          </Button>
        </div>
      )}
    </div>
  );
}
