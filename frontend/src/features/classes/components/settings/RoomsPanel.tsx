import { DoorOpen, Pencil, Plus, Power, SearchX } from 'lucide-react';
import { useState } from 'react';

import {
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  EmptyState,
  toast,
  type DataTableColumn,
} from '@/components/ui';
import { getErrorMessage } from '@/lib/api/errors';
import { useBranch } from '@/lib/branch';

import { useRoomsQuery, useSaveRoomMutation } from '../../api';
import { ACTIVE_LABEL, ACTIVE_VARIANT } from '../../labels';
import type { Room } from '../../types';

import { RoomFormDialog } from './RoomFormDialog';
import { SettingsListToolbar } from './SettingsListToolbar';
import { useSettingsList } from './useSettingsList';

const COLUMNS: DataTableColumn<Room>[] = [
  { id: 'name', header: 'Room', cell: (r) => <span className="font-medium">{r.name}</span> },
  { id: 'capacity', header: 'Capacity', align: 'right', cell: (r) => r.capacity },
  {
    id: 'status',
    header: 'Status',
    cell: (r) => (
      <Badge variant={ACTIVE_VARIANT[`${r.active}`]}>{ACTIVE_LABEL[`${r.active}`]}</Badge>
    ),
  },
];

/** Rooms of the current branch: list, create, edit, activate/deactivate. */
export function RoomsPanel() {
  const { selectedBranch } = useBranch();
  const list = useSettingsList();
  const query = useRoomsQuery(list.params);
  const save = useSaveRoomMutation();
  const [editing, setEditing] = useState<{ open: boolean; room: Room | null }>({
    open: false,
    room: null,
  });
  const [toggling, setToggling] = useState<Room | null>(null);
  const openNew = () => setEditing({ open: true, room: null });

  function confirmToggle() {
    if (!toggling) return;
    const active = !toggling.active;
    save.mutate(
      { id: toggling.id, body: { name: toggling.name, capacity: toggling.capacity, active } },
      {
        onSuccess: (saved) => {
          toast.success(active ? `${saved.name} activated` : `${saved.name} deactivated`);
          setToggling(null);
        },
        onError: (error) => {
          toast.error(getErrorMessage(error));
          setToggling(null);
        },
      },
    );
  }

  return (
    <>
      {selectedBranch && (
        <p className="mb-3 text-sm text-muted">
          Rooms of <span className="font-medium text-carbon-900">{selectedBranch.name}</span>.
        </p>
      )}
      <DataTable
        caption="Rooms"
        columns={COLUMNS}
        rows={query.data?.content}
        getRowId={(r) => r.id}
        getRowLabel={(r) => r.name}
        loading={query.isPending}
        error={query.isError ? getErrorMessage(query.error) : undefined}
        onRetry={() => void query.refetch()}
        toolbar={
          <>
            <SettingsListToolbar list={list} noun="rooms" />
            <Button
              className="sm:ml-auto"
              leftIcon={<Plus aria-hidden="true" className="h-4 w-4" />}
              onClick={openNew}
            >
              New room
            </Button>
          </>
        }
        rowActions={(r) => [
          { label: 'Edit', icon: Pencil, onSelect: () => setEditing({ open: true, room: r }) },
          {
            label: r.active ? 'Deactivate' : 'Activate',
            icon: Power,
            destructive: r.active,
            onSelect: () => setToggling(r),
          },
        ]}
        emptyState={
          list.filtered ? (
            <EmptyState
              icon={SearchX}
              title="No rooms match"
              description="Try another name or clear the filters."
              action={
                <Button variant="secondary" onClick={list.clear}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={DoorOpen}
              title="No rooms yet"
              description="Add the studios and halls of this branch where classes take place."
              action={<Button onClick={openNew}>New room</Button>}
            />
          )
        }
        pagination={
          query.data && {
            page: query.data.page,
            size: query.data.size,
            totalElements: query.data.totalElements,
            onPageChange: list.setPage,
          }
        }
      />

      <RoomFormDialog
        open={editing.open}
        room={editing.room}
        branchName={selectedBranch?.name}
        onClose={() => setEditing((e) => ({ ...e, open: false }))}
      />

      <ConfirmDialog
        open={!!toggling}
        title={
          toggling?.active
            ? `Deactivate ${toggling.name}?`
            : `Activate ${toggling?.name ?? 'room'}?`
        }
        description={
          toggling?.active
            ? 'Classes already scheduled in this room stay, but no new ones can be scheduled here.'
            : 'Classes can be scheduled in this room again.'
        }
        confirmLabel={toggling?.active ? 'Deactivate' : 'Activate'}
        destructive={toggling?.active}
        loading={save.isPending}
        onConfirm={confirmToggle}
        onCancel={() => setToggling(null)}
      />
    </>
  );
}
