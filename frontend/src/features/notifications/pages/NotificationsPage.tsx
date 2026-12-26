import { Bell } from 'lucide-react';
import { useState } from 'react';

import { PageHeader } from '@/components/common';
import { Button, EmptyState, Pagination, Skeleton, Tab, TabList, TabPanel, Tabs } from '@/components/ui';

import {
  useMarkAllReadMutation,
  useMarkReadMutation,
  useNotificationsQuery,
  useUnreadCountQuery,
} from '../api';
import { NotificationItem } from '../components/NotificationItem';

const PAGE_SIZE = 20;

type Filter = 'all' | 'unread';

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      <span className="sr-only">Loading notifications</span>
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-16 rounded-xl" />
      ))}
    </div>
  );
}

function NotificationList({ filter }: { filter: Filter }) {
  const [page, setPage] = useState(0);
  const list = useNotificationsQuery({ page, size: PAGE_SIZE, unreadOnly: filter === 'unread' });
  const markRead = useMarkReadMutation();

  if (list.isPending) return <ListSkeleton />;

  if (list.isError) {
    return (
      <div className="flex flex-col items-start gap-2 rounded-xl border border-border bg-surface p-4">
        <p role="alert" className="text-sm text-danger">
          We couldn&apos;t load your notifications.
        </p>
        <Button variant="secondary" size="sm" onClick={() => void list.refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  if (list.data.content.length === 0) {
    return filter === 'unread' ? (
      <EmptyState icon={Bell} title="All caught up" description="You have no unread notifications." />
    ) : (
      <EmptyState
        icon={Bell}
        title="No notifications yet"
        description="Reminders and updates from your gym will show up here."
      />
    );
  }

  return (
    <>
      <ul
        aria-label="Notification list"
        className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface"
      >
        {list.data.content.map((n) => (
          <NotificationItem
            key={n.id}
            notification={n}
            marking={markRead.isPending && markRead.variables === n.id}
            onMarkRead={(id) => markRead.mutate(id)}
          />
        ))}
      </ul>
      <Pagination
        className="mt-4"
        label="Notification pages"
        page={list.data.page}
        size={list.data.size}
        totalElements={list.data.totalElements}
        onPageChange={setPage}
      />
    </>
  );
}

/** Full list of the signed-in user's notifications; used in the staff and portal shells. */
export default function NotificationsPage() {
  const [filter, setFilter] = useState<Filter>('all');
  const unread = useUnreadCountQuery();
  const markAllRead = useMarkAllReadMutation();
  const count = unread.data?.count ?? 0;

  return (
    <>
      <PageHeader
        title="Notifications"
        description={count > 0 ? `You have ${count} unread.` : 'You are all caught up.'}
        actions={
          <Button
            variant="secondary"
            disabled={count === 0}
            loading={markAllRead.isPending}
            onClick={() => markAllRead.mutate()}
          >
            Mark all read
          </Button>
        }
      />
      <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)}>
        <TabList aria-label="Filter notifications" className="mb-4 border-b border-border">
          <Tab value="all">All</Tab>
          <Tab value="unread">Unread</Tab>
        </TabList>
        {/* Each panel keeps its own page; switching tabs starts from the first page. */}
        <TabPanel value="all">
          <NotificationList filter="all" />
        </TabPanel>
        <TabPanel value="unread">
          <NotificationList filter="unread" />
        </TabPanel>
      </Tabs>
    </>
  );
}
