import { Users } from 'lucide-react';

import {
  Badge,
  Button,
  Card,
  CardBody,
  CardFooter,
  CardHeader,
  KpiCard,
  SessionCard,
} from '@/components/ui';

import { Group, Section, State, StateGrid } from './Section';

/** Today at the given UTC time; 03:30 UTC = 09:00 in Asia/Colombo. */
function todayAtUtc(hour: number, minute = 0) {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hour, minute));
}

/** Figma kpi-card.png and session-card.png; Card is the base for both. */
export function CardsSection() {
  return (
    <Section id="cards">
      <Group title="Card">
        <StateGrid className="lg:grid-cols-2">
          <State label="Header, body, footer">
            <Card>
              <CardHeader
                title="Card title"
                description="Optional description"
                actions={<Badge variant="active">Active</Badge>}
              />
              <CardBody>
                <p className="text-body">Card body content.</p>
              </CardBody>
              <CardFooter>
                <Button variant="secondary" size="sm">
                  Cancel
                </Button>
                <Button size="sm">Save</Button>
              </CardFooter>
            </Card>
          </State>
          <State label="Body only">
            <Card>
              <CardBody>
                <p className="text-body">A card with only a body.</p>
              </CardBody>
            </Card>
          </State>
        </StateGrid>
      </Group>

      <Group title="KpiCard">
        <StateGrid className="lg:grid-cols-4">
          <State label="Default (Figma)">
            <KpiCard label="Active members" value="1,248" description="Across all plans" />
          </State>
          <State label="Icon + up">
            <KpiCard
              label="Revenue this month"
              value="LKR 1.24M"
              icon={Users}
              delta={{ value: '12%', trend: 'up', label: 'vs last month' }}
            />
          </State>
          <State label="Down">
            <KpiCard
              label="Check-ins today"
              value="310"
              delta={{ value: '4%', trend: 'down', label: 'vs yesterday' }}
            />
          </State>
          <State label="Flat">
            <KpiCard
              label="Trainers on shift"
              value="8"
              delta={{ value: '0', trend: 'flat', label: 'vs last week' }}
            />
          </State>
          <State label="Loading">
            <KpiCard label="Renewals due" value="—" loading />
          </State>
        </StateGrid>
      </Group>

      <Group title="SessionCard">
        <div className="grid max-w-3xl gap-6">
          <State label="Default (Figma)">
            <SessionCard
              title="Strength & conditioning"
              start={todayAtUtc(3, 30)}
              trainer="Jordan Lee"
              location="Studio A"
              capacity={{ booked: 18, total: 24 }}
            />
          </State>
          <State label="End time, status and action">
            <SessionCard
              title="Spin"
              start={todayAtUtc(12, 30)}
              end={todayAtUtc(13, 15)}
              trainer="Ana Carter"
              capacity={{ booked: 20, total: 20 }}
              status={{ label: 'Full', variant: 'expired' }}
              actions={
                <Button size="sm" variant="secondary">
                  Join waitlist
                </Button>
              }
            />
          </State>
          <State label="Title and time only">
            <SessionCard title="Open gym" start={todayAtUtc(0, 30)} />
          </State>
        </div>
      </Group>
    </Section>
  );
}
