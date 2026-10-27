import { zodResolver } from '@hookform/resolvers/zod';
import { Inbox, Plus, Users } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';

import { HealthStatus, Logo, PageHeader } from '@/components/common';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardBody,
  CardFooter,
  CardHeader,
  Checkbox,
  ConfirmDialog,
  EmptyState,
  FormField,
  Input,
  KpiCard,
  Modal,
  SearchField,
  Select,
  SessionCard,
  Skeleton,
  SkeletonCard,
  Spinner,
  Switch,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  WarningBanner,
  toast,
} from '@/components/ui';
import { ApiError, applyFieldErrors } from '@/lib/api/errors';
import { formatDate, formatDateTime } from '@/lib/utils/date';
import { formatLKR, formatNumber, formatPercent } from '@/lib/utils/format';
import { colors } from '@/styles/tokens';

import { ROUTES } from '../router/routes';

import { DataTableDemo } from './DataTableDemo';

/** Every colour token, flattened to Tailwind names (`carbon-500`, `brand-primary`, `success-subtle`, …). */
const COLOR_TOKENS: [string, string][] = Object.entries(colors).flatMap(([group, value]) =>
  typeof value === 'string'
    ? [[group, value] as [string, string]]
    : Object.entries(value).map(
        ([shade, hex]) =>
          [shade === 'DEFAULT' ? group : `${group}-${shade}`, hex] as [string, string],
      ),
);

const BUTTON_VARIANTS = ['primary', 'secondary', 'tertiary', 'destructive'] as const;
const BUTTON_SIZES = ['sm', 'md', 'lg'] as const;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`dev-${title}`} className="mb-10">
      <h2 id={`dev-${title}`} className="mb-4 text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Swatch({ name, value }: { name: string; value: string }) {
  return (
    <div className="flex items-center gap-3">
      <span
        className="h-10 w-10 shrink-0 rounded-lg border border-border"
        style={{ backgroundColor: value }}
      />
      <div className="text-xs">
        <p className="font-medium">{name}</p>
        <p className="text-muted">{value}</p>
      </div>
    </div>
  );
}

const demoSchema = z.object({
  name: z.string().min(2, 'At least 2 characters'),
  email: z.string().email('Enter a valid email'),
});
type DemoValues = z.infer<typeof demoSchema>;

function DemoForm() {
  const form = useForm<DemoValues>({
    resolver: zodResolver(demoSchema),
    defaultValues: { name: '', email: '' },
  });
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = form;

  // Simulates a 422 ProblemDetail from the server to show applyFieldErrors().
  const onSubmit = handleSubmit(() => {
    const serverError = new ApiError({
      status: 422,
      code: 'VALIDATION_FAILED',
      title: 'Validation failed',
      fieldErrors: [{ field: 'email', message: 'This email is already registered' }],
    });
    if (!applyFieldErrors(form, serverError)) toast.error(serverError.title);
  });

  return (
    <form
      onSubmit={(e) => void onSubmit(e)}
      noValidate
      className="grid max-w-md gap-4"
      aria-label="Demo form"
    >
      <FormField label="Full name" error={errors.name?.message} hint="As on NIC" required>
        <Input {...register('name')} />
      </FormField>
      <FormField label="Email" error={errors.email?.message} required>
        <Input type="email" {...register('email')} />
      </FormField>
      <div>
        <Button type="submit">Submit (simulates server field error)</Button>
      </div>
    </form>
  );
}

/** Step 2b — Figma kpi-card, avatar, session-card, warning-banner, skeleton PNGs. */
function DisplayDemo() {
  const [bannerVisible, setBannerVisible] = useState(true);
  // 03:30 UTC = 09:00 in Asia/Colombo
  const today = new Date();
  const at = (utcHour: number, utcMinute = 0) =>
    new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate(), utcHour, utcMinute),
    );

  return (
    <>
      <Section title="Avatar">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar name="Ana Carter" size="sm" />
          <Avatar name="Ana Carter" />
          <Avatar name="Ana Carter" size="lg" />
          <Avatar name="Kasun Perera" src="/does-not-exist.jpg" />
          <span className="flex items-center gap-2 text-body">
            <Avatar name="Jordan Lee" decorative size="sm" /> Jordan Lee (decorative)
          </span>
        </div>
      </Section>

      <Section title="KpiCard">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard label="Active members" value="1,248" description="Across all membership plans" />
          <KpiCard
            label="Revenue this month"
            value="LKR 1.24M"
            icon={Users}
            delta={{ value: '12%', trend: 'up', label: 'vs last month' }}
          />
          <KpiCard
            label="Check-ins today"
            value="310"
            delta={{ value: '4%', trend: 'down', label: 'vs yesterday' }}
          />
          <KpiCard label="Loading" value="—" description="Fetching…" loading />
        </div>
      </Section>

      <Section title="SessionCard">
        <div className="grid max-w-3xl gap-3">
          <SessionCard
            title="Strength & conditioning"
            start={at(3, 30)}
            trainer="Jordan Lee"
            location="Studio A"
            capacity={{ booked: 18, total: 24 }}
          />
          <SessionCard
            title="Spin"
            start={at(12, 30)}
            end={at(13, 15)}
            trainer="Ana Carter"
            capacity={{ booked: 20, total: 20 }}
            status={{ label: 'Full', variant: 'expired' }}
            actions={
              <Button size="sm" variant="secondary">
                Join waitlist
              </Button>
            }
          />
        </div>
      </Section>

      <Section title="WarningBanner">
        <div className="grid max-w-3xl gap-3">
          <WarningBanner title="Review required">
            Check the details before continuing.
          </WarningBanner>
          <WarningBanner variant="danger" title="Payment failed">
            The card was declined. Try another payment method.
          </WarningBanner>
          <WarningBanner variant="success" title="Import complete" />
          {bannerVisible && (
            <WarningBanner
              variant="info"
              title="Dismissible (info colour is still TODO(figma))"
              onDismiss={() => setBannerVisible(false)}
              action={
                <Button size="sm" variant="secondary">
                  Learn more
                </Button>
              }
            />
          )}
        </div>
      </Section>

      <Section title="SkeletonCard">
        <SkeletonCard title="Loading records…" className="max-w-3xl" />
      </Section>
    </>
  );
}

const PLAN_OPTIONS = (
  <>
    <option value="monthly">Premium monthly</option>
    <option value="annual">Premium annual</option>
    <option value="day">Day pass</option>
  </>
);

/** Step 2a controls — Figma frames select.png, search-field.png, checkbox.png, switch.png, tabs.png. */
function FormControlsDemo() {
  const [query, setQuery] = useState('');
  const [notifications, setNotifications] = useState(true);
  const [sms, setSms] = useState(false);

  return (
    <>
      <Section title="Select">
        <div className="grid max-w-3xl gap-4 sm:grid-cols-2">
          <FormField label="Membership plan">
            <Select defaultValue="monthly">{PLAN_OPTIONS}</Select>
          </FormField>
          <FormField label="With placeholder" hint="Disabled first option">
            <Select placeholder="Choose a plan">{PLAN_OPTIONS}</Select>
          </FormField>
          <FormField label="Error" error="Choose a plan">
            <Select placeholder="Choose a plan">{PLAN_OPTIONS}</Select>
          </FormField>
          <FormField label="Disabled">
            <Select disabled defaultValue="annual">
              {PLAN_OPTIONS}
            </Select>
          </FormField>
        </div>
      </Section>

      <Section title="SearchField">
        <div className="grid max-w-3xl gap-4">
          <SearchField
            aria-label="Search everything"
            placeholder="Search members, classes, invoices..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onClear={() => setQuery('')}
          />
          <SearchField aria-label="Disabled search" placeholder="Disabled" disabled />
        </div>
      </Section>

      <Section title="Checkbox">
        <div className="flex flex-wrap gap-8">
          <Checkbox label="Enable reminders" defaultChecked />
          <Checkbox label="Unchecked" />
          <Checkbox label="Indeterminate" indeterminate />
          <Checkbox label="With description" description="Sent 24 hours before a class" />
          <Checkbox label="Error" invalid />
          <Checkbox label="Disabled" disabled />
          <Checkbox label="Disabled checked" disabled defaultChecked />
        </div>
      </Section>

      <Section title="Switch">
        <div className="flex flex-wrap gap-8">
          <Switch
            label="Notifications enabled"
            checked={notifications}
            onCheckedChange={setNotifications}
          />
          <Switch
            label="SMS reminders"
            description="Off state"
            checked={sms}
            onCheckedChange={setSms}
          />
          <Switch label="Disabled on" checked disabled onCheckedChange={() => undefined} />
          <Switch label="Disabled off" checked={false} disabled onCheckedChange={() => undefined} />
        </div>
      </Section>

      <Section title="Tabs">
        <Tabs defaultValue="overview">
          <TabList aria-label="Demo sections">
            <Tab value="overview">Overview</Tab>
            <Tab value="history">History</Tab>
            <Tab value="settings">Settings</Tab>
            <Tab value="archived" disabled>
              Archived
            </Tab>
          </TabList>
          <TabPanel value="overview" className="mt-4 text-sm">
            Overview panel — use ←/→, Home and End on the tabs.
          </TabPanel>
          <TabPanel value="history" className="mt-4 text-sm">
            History panel
          </TabPanel>
          <TabPanel value="settings" className="mt-4 text-sm">
            Settings panel
          </TabPanel>
        </Tabs>
      </Section>
    </>
  );
}

export default function DevComponentsPage() {
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <main id="main-content" className="mx-auto max-w-content px-4 py-8 sm:px-8">
      <PageHeader
        title="Component gallery"
        eyebrow="Dev only · Phase 0 · Member 3"
        description="Every design-system primitive and variant. Not bundled in production."
        actions={
          <>
            <HealthStatus />
            <Link to={ROUTES.root} className="text-sm font-medium text-brand-primary-hover underline">
              Back to app
            </Link>
          </>
        }
      />

      <Section title="Brand">
        <div className="flex flex-wrap items-center gap-8">
          <Logo className="h-10" />
          <Logo variant="mark" className="h-10" />
          <span className="rounded-lg bg-carbon-900 p-3 text-white">
            <Logo className="h-8 text-white" />
          </span>
        </div>
      </Section>

      <Section title="Design tokens (Figma — see docs/design/README.md)">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {COLOR_TOKENS.map(([name, value]) => (
            <Swatch key={name} name={name} value={value} />
          ))}
        </div>
      </Section>

      <Section title="Typography (Inter · Fitora/* text styles)">
        <div className="space-y-2">
          <p className="text-display font-bold">Display 48 / Bold</p>
          <p className="text-heading font-bold">Heading 28 / Bold</p>
          <p className="text-section font-semibold">Section 20 / Semi Bold</p>
          <p className="text-body font-semibold">Label 14 / Semi Bold</p>
          <p className="text-body">Body 14 / Regular — manage members, bookings and payments.</p>
          <p className="text-caption text-muted">Caption 12 / Regular — secondary text.</p>
          <p className="font-logo text-section font-extrabold">Poppins ExtraBold — logo only</p>
        </div>
      </Section>

      <Section title="Button">
        <div className="flex flex-col gap-4">
          {BUTTON_VARIANTS.map((variant) => (
            <div key={variant} className="flex flex-wrap items-center gap-3">
              {BUTTON_SIZES.map((size) => (
                <Button key={size} variant={variant} size={size}>
                  {variant} {size}
                </Button>
              ))}
              <Button variant={variant} loading>
                Loading
              </Button>
              <Button variant={variant} disabled>
                Disabled
              </Button>
              <Button variant={variant} leftIcon={<Plus aria-hidden="true" className="h-4 w-4" />}>
                With icon
              </Button>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Badge">
        <div className="flex flex-wrap gap-3">
          <Badge variant="active">Active</Badge>
          <Badge variant="pending">Pending</Badge>
          <Badge variant="expired">Expired</Badge>
          <Badge variant="neutral">Neutral</Badge>
        </div>
      </Section>

      <Section title="Form (Input, Label, FormField + RHF/Zod)">
        <DemoForm />
        <div className="mt-6 grid max-w-md gap-4">
          <FormField label="Disabled input">
            <Input disabled value="Read only" readOnly />
          </FormField>
        </div>
      </Section>

      <FormControlsDemo />

      <DisplayDemo />

      <Section title="DataTable · Pagination · FilterDrawer · ConfirmDialog">
        <DataTableDemo />
      </Section>

      <Section title="Card">
        <Card className="max-w-md">
          <CardHeader
            title="Card title"
            description="Optional description"
            actions={<Badge variant="active">Active</Badge>}
          />
          <CardBody>
            <p className="text-sm">Card body content.</p>
          </CardBody>
          <CardFooter>
            <Button variant="secondary" size="sm">
              Cancel
            </Button>
            <Button size="sm">Save</Button>
          </CardFooter>
        </Card>
      </Section>

      <Section title="Spinner & Skeleton">
        <div className="flex items-center gap-6 text-brand-primary">
          <Spinner size="sm" />
          <Spinner size="md" />
          <Spinner size="lg" />
        </div>
        <div className="mt-4 grid max-w-md gap-2">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-24 w-full" />
        </div>
      </Section>

      <Section title="EmptyState">
        <div className="grid gap-4 lg:grid-cols-2">
          <EmptyState
            title="Nothing here yet"
            description="Your records will appear here once you add them."
          />
          <EmptyState
            icon={Inbox}
            title="No members yet"
            description="Members you add will show up here."
            action={
              <Button leftIcon={<Plus aria-hidden="true" className="h-4 w-4" />}>Add member</Button>
            }
          />
        </div>
      </Section>

      <Section title="Toast">
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => toast.success('Member saved')}>
            Success toast
          </Button>
          <Button variant="secondary" onClick={() => toast.error('Payment failed')}>
            Error toast
          </Button>
          <Button variant="secondary" onClick={() => toast.info('Sync started')}>
            Info toast
          </Button>
          <Button
            variant="secondary"
            onClick={() => toast.warning('Membership expires in 3 days', { title: 'Heads up' })}
          >
            Warning toast
          </Button>
        </div>
      </Section>

      <Section title="Modal & ConfirmDialog">
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => setModalOpen(true)}>
            Open modal
          </Button>
          <Button variant="destructive" onClick={() => setConfirmOpen(true)}>
            Delete something
          </Button>
        </div>
        <Modal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title="Modal title"
          description="Esc closes, focus is trapped and restored."
          footer={<Button onClick={() => setModalOpen(false)}>Done</Button>}
        >
          <FormField label="Something">
            <Input />
          </FormField>
        </Modal>
        <ConfirmDialog
          open={confirmOpen}
          title="Delete this item?"
          description="This cannot be undone."
          confirmLabel="Delete"
          destructive
          onCancel={() => setConfirmOpen(false)}
          onConfirm={() => {
            setConfirmOpen(false);
            toast.success('Deleted');
          }}
        />
      </Section>

      <Section title="Formatting utilities">
        <dl className="grid max-w-md grid-cols-2 gap-2 text-sm">
          <dt className="text-muted">formatLKR(12500)</dt>
          <dd>{formatLKR(12500)}</dd>
          <dt className="text-muted">formatNumber(1234567)</dt>
          <dd>{formatNumber(1234567)}</dd>
          <dt className="text-muted">formatPercent(0.125)</dt>
          <dd>{formatPercent(0.125)}</dd>
          <dt className="text-muted">formatDate(now)</dt>
          <dd>{formatDate(new Date())}</dd>
          <dt className="text-muted">formatDateTime(now)</dt>
          <dd>{formatDateTime(new Date())}</dd>
        </dl>
      </Section>
    </main>
  );
}
