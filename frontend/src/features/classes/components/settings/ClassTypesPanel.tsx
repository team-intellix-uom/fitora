import { Pencil, Plus, Power, SearchX, Shapes } from 'lucide-react';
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

import { useClassTypesQuery, useSaveClassTypeMutation } from '../../api';
import { ACTIVE_LABEL, ACTIVE_VARIANT } from '../../labels';
import type { ClassType } from '../../types';
import { ClassColorSwatch } from '../ClassColorSwatch';

import { ClassTypeFormDialog } from './ClassTypeFormDialog';
import { SettingsListToolbar } from './SettingsListToolbar';
import { classTypeToValues, classTypeValuesToRequest } from './settingsSchemas';
import { useSettingsList } from './useSettingsList';

const COLUMNS: DataTableColumn<ClassType>[] = [
  {
    id: 'name',
    header: 'Class type',
    cell: (t) => (
      <span className="flex items-center gap-2">
        <ClassColorSwatch color={t.color} />
        <span>
          <span className="block font-medium">{t.name}</span>
          {t.description && <span className="block text-caption text-muted">{t.description}</span>}
        </span>
      </span>
    ),
  },
  {
    id: 'duration',
    header: 'Default duration',
    cell: (t) => `${t.defaultDurationMinutes} min`,
    hideBelow: 'sm',
  },
  {
    id: 'capacity',
    header: 'Default capacity',
    align: 'right',
    cell: (t) => t.defaultCapacity,
    hideBelow: 'sm',
  },
  {
    id: 'status',
    header: 'Status',
    cell: (t) => (
      <Badge variant={ACTIVE_VARIANT[`${t.active}`]}>{ACTIVE_LABEL[`${t.active}`]}</Badge>
    ),
  },
];

/** Class types of the tenant: list, create, edit, activate/deactivate. */
export function ClassTypesPanel() {
  const list = useSettingsList();
  const query = useClassTypesQuery(list.params);
  const save = useSaveClassTypeMutation();
  const [editing, setEditing] = useState<{ open: boolean; type: ClassType | null }>({
    open: false,
    type: null,
  });
  const [toggling, setToggling] = useState<ClassType | null>(null);
  const openNew = () => setEditing({ open: true, type: null });

  function confirmToggle() {
    if (!toggling) return;
    const active = !toggling.active;
    save.mutate(
      {
        id: toggling.id,
        body: { ...classTypeValuesToRequest(classTypeToValues(toggling)), active },
      },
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
      <DataTable
        caption="Class types"
        columns={COLUMNS}
        rows={query.data?.content}
        getRowId={(t) => t.id}
        getRowLabel={(t) => t.name}
        loading={query.isPending}
        error={query.isError ? getErrorMessage(query.error) : undefined}
        onRetry={() => void query.refetch()}
        toolbar={
          <>
            <SettingsListToolbar list={list} noun="class types" />
            <Button
              className="sm:ml-auto"
              leftIcon={<Plus aria-hidden="true" className="h-4 w-4" />}
              onClick={openNew}
            >
              New class type
            </Button>
          </>
        }
        rowActions={(t) => [
          {
            label: 'Edit',
            icon: Pencil,
            onSelect: () => setEditing({ open: true, type: t }),
          },
          {
            label: t.active ? 'Deactivate' : 'Activate',
            icon: Power,
            destructive: t.active,
            onSelect: () => setToggling(t),
          },
        ]}
        emptyState={
          list.filtered ? (
            <EmptyState
              icon={SearchX}
              title="No class types match"
              description="Try another name or clear the filters."
              action={
                <Button variant="secondary" onClick={list.clear}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={Shapes}
              title="No class types yet"
              description="Add the classes the gym runs, such as Yoga or Spin, before scheduling them."
              action={<Button onClick={openNew}>New class type</Button>}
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

      <ClassTypeFormDialog
        open={editing.open}
        type={editing.type}
        onClose={() => setEditing((e) => ({ ...e, open: false }))}
      />

      <ConfirmDialog
        open={!!toggling}
        title={
          toggling?.active
            ? `Deactivate ${toggling.name}?`
            : `Activate ${toggling?.name ?? 'class type'}?`
        }
        description={
          toggling?.active
            ? 'Classes already scheduled stay on the timetable, but no new ones can be scheduled.'
            : 'It can be scheduled again.'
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
