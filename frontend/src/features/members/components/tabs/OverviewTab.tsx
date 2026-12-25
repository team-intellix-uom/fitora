import { useState, type ReactNode } from 'react';

import { Badge, Button, Card, CardBody, CardHeader, Skeleton } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { formatDate } from '@/lib/utils/date';

import { canManageMembers } from '../../access';
import { useMemberQuery } from '../../api';
import {
  GENDER_LABEL,
  ID_TYPE_LABEL,
  PORTAL_ACCESS_LABEL,
  SEVERITY_LABEL,
  ageText,
  formatAddress,
  isReadOnlyMember,
} from '../../display';
import { formatPhone } from '../../fieldRules';
import type { MemberProfileTabProps } from '../../profileTabs';
import { EditDetailsDrawer } from '../edit/EditDetailsDrawer';
import { EditEmergencyContactsDrawer, EditHealthWarningsDrawer } from '../edit/EditListsDrawers';

type Editing = 'details' | 'contacts' | 'warnings' | null;

export default function OverviewTab({ memberId }: MemberProfileTabProps) {
  const { data: member } = useMemberQuery(memberId);
  const { user } = useAuth();
  const [editing, setEditing] = useState<Editing>(null);
  if (!member) return <Skeleton className="h-64 w-full" />;

  const canEdit = canManageMembers(user?.role) && !isReadOnlyMember(member);
  const editButton = (what: Exclude<Editing, null>, label: string) =>
    canEdit ? (
      <Button variant="tertiary" size="sm" aria-label={label} onClick={() => setEditing(what)}>
        Edit
      </Button>
    ) : undefined;
  const close = () => setEditing(null);

  const history = member.healthWarnings.filter((w) => !w.active);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader title="Personal" actions={editButton('details', 'Edit personal details')} />
        <CardBody>
          <Facts>
            <Fact term="Full name">
              {member.firstName} {member.lastName}
            </Fact>
            <Fact term="Preferred name">{member.preferredName ?? '—'}</Fact>
            <Fact term="Gender">{GENDER_LABEL[member.gender]}</Fact>
            <Fact term="Date of birth">
              {member.dateOfBirth ? (
                <>
                  {formatDate(member.dateOfBirth)}{' '}
                  <span className="text-muted">({ageText(member.dateOfBirth)})</span>
                </>
              ) : (
                '—'
              )}
            </Fact>
            <Fact term={member.idType ? ID_TYPE_LABEL[member.idType] : 'ID number'}>
              {member.idNumber ?? '—'}
            </Fact>
            <Fact term="Joined on">{formatDate(member.joinedOn)}</Fact>
          </Facts>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Contact" actions={editButton('details', 'Edit contact details')} />
        <CardBody>
          <Facts>
            <Fact term="Mobile phone">
              {member.phone ? (
                <a className="text-brand-primary hover:underline" href={`tel:${member.phone}`}>
                  {formatPhone(member.phone)}
                </a>
              ) : (
                '—'
              )}
            </Fact>
            <Fact term="Email">
              {member.email ? (
                <a className="text-brand-primary hover:underline" href={`mailto:${member.email}`}>
                  {member.email}
                </a>
              ) : (
                '—'
              )}
            </Fact>
            <Fact term="Address">{member.address ? formatAddress(member.address) : '—'}</Fact>
            <Fact term="Portal access">{PORTAL_ACCESS_LABEL[member.portalAccess]}</Fact>
          </Facts>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Emergency contacts"
          actions={editButton('contacts', 'Edit emergency contacts')}
        />
        <CardBody>
          {member.emergencyContacts.length === 0 && (
            <p className="text-sm text-muted">No emergency contacts recorded.</p>
          )}
          <ul className="flex flex-col gap-3">
            {member.emergencyContacts.map((c) => (
              <li key={c.id} className="text-sm">
                <p className="font-medium text-carbon-900">
                  {c.name} <span className="font-normal text-muted">· {c.relationship}</span>
                </p>
                <p className="text-carbon-700">
                  <a className="text-brand-primary hover:underline" href={`tel:${c.phone}`}>
                    {formatPhone(c.phone)}
                  </a>
                  {c.alternatePhone && <>, {formatPhone(c.alternatePhone)}</>}
                </p>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Health warnings"
          description="Active warnings are also shown above."
          actions={editButton('warnings', 'Edit health warnings')}
        />
        <CardBody>
          {member.healthWarnings.length === 0 ? (
            <p className="text-sm text-muted">No health warnings recorded.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {member.healthWarnings.map((w) => (
                <li key={w.id} className="text-sm">
                  <p className="flex flex-wrap items-center gap-2 font-medium text-carbon-900">
                    {w.condition}
                    <Badge
                      variant={
                        w.active ? (w.severity === 'HIGH' ? 'expired' : 'pending') : 'neutral'
                      }
                    >
                      {w.active ? `${SEVERITY_LABEL[w.severity]} severity` : 'Resolved'}
                    </Badge>
                  </p>
                  {w.notes && <p className="text-carbon-700">{w.notes}</p>}
                </li>
              ))}
            </ul>
          )}
          {history.length > 0 && (
            <p className="mt-3 text-xs text-muted">
              Resolved warnings are kept as history and are not shown to staff elsewhere.
            </p>
          )}
        </CardBody>
      </Card>

      <EditDetailsDrawer member={member} open={editing === 'details'} onClose={close} />
      <EditEmergencyContactsDrawer member={member} open={editing === 'contacts'} onClose={close} />
      <EditHealthWarningsDrawer member={member} open={editing === 'warnings'} onClose={close} />
    </div>
  );
}

function Facts({ children }: { children: ReactNode }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[minmax(0,10rem)_1fr]">{children}</dl>
  );
}

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted">{term}</dt>
      <dd className="min-w-0 break-words text-carbon-900">{children}</dd>
    </>
  );
}
