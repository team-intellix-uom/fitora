import { CalendarClock, PhoneCall, type LucideIcon } from 'lucide-react';

import { Card, CardBody, CardHeader } from '@/components/ui';

function PlaceholderWidget({
  title,
  icon: Icon,
  text,
}: {
  title: string;
  icon: LucideIcon;
  text: string;
}) {
  return (
    <Card>
      <CardHeader title={title} />
      <CardBody className="flex items-center gap-3 text-sm text-muted">
        <Icon aria-hidden="true" className="h-5 w-5 shrink-0" />
        <p>{text}</p>
      </CardBody>
    </Card>
  );
}

/** TODO(Member 3): list memberships ending today once Membership exposes them. */
export function ExpiringTodayWidget() {
  return (
    <PlaceholderWidget
      title="Expiring today"
      icon={CalendarClock}
      text="Memberships that end today will show here."
    />
  );
}

/** TODO(Member 1): CRM follow-ups due today. */
export function FollowUpsWidget() {
  return (
    <PlaceholderWidget
      title="Follow-ups"
      icon={PhoneCall}
      text="Lead and member follow-ups due today will show here."
    />
  );
}
