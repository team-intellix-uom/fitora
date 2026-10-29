import { useEffect, useState } from 'react';

import {
  Button,
  ConfirmDialog,
  FilterButton,
  FilterDrawer,
  FormField,
  Input,
  Modal,
  Select,
  toast,
} from '@/components/ui';

import { Group, Section, State, StateGrid } from './Section';

type ModalSize = 'sm' | 'md' | 'lg';
type ConfirmKind = 'default' | 'destructive' | 'loading';

const CONFIRM_COPY: Record<ConfirmKind, { title: string; confirmLabel: string }> = {
  default: { title: 'Send renewal reminders?', confirmLabel: 'Send' },
  destructive: { title: 'Delete this member?', confirmLabel: 'Delete' },
  loading: { title: 'Cancel this booking?', confirmLabel: 'Cancel booking' },
};

/** Figma confirm-dialog.png and inputs.png (Filter drawer, 32:68). Modal has no frame. */
export function OverlaysSection() {
  const [modalSize, setModalSize] = useState<ModalSize | null>(null);
  const [confirm, setConfirm] = useState<ConfirmKind | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeFilters, setActiveFilters] = useState(0);
  const [draftPlan, setDraftPlan] = useState('all');

  // The "loading" example stays busy for a moment so the spinner state is visible.
  useEffect(() => {
    if (!confirmLoading) return;
    const timer = setTimeout(() => {
      setConfirmLoading(false);
      setConfirm(null);
      toast.success('Booking cancelled');
    }, 1500);
    return () => clearTimeout(timer);
  }, [confirmLoading]);

  return (
    <Section id="overlays" note="Each opens on click. Esc closes; focus is trapped and returned.">
      <Group title="Modal">
        <StateGrid className="grid-cols-3">
          {(['sm', 'md', 'lg'] as const).map((size) => (
            <State key={size} label={size === 'md' ? 'md (default)' : size}>
              <Button variant="secondary" onClick={() => setModalSize(size)}>
                Open {size}
              </Button>
            </State>
          ))}
        </StateGrid>
        <Modal
          open={modalSize !== null}
          size={modalSize ?? 'md'}
          onClose={() => setModalSize(null)}
          title={`Modal (${modalSize ?? 'md'})`}
          description="Esc closes, focus is trapped and restored."
          footer={<Button onClick={() => setModalSize(null)}>Done</Button>}
        >
          <FormField label="Note">
            <Input />
          </FormField>
        </Modal>
      </Group>

      <Group title="ConfirmDialog">
        <StateGrid className="grid-cols-1 sm:grid-cols-3">
          <State label="Default">
            <Button variant="secondary" onClick={() => setConfirm('default')}>
              Send reminders
            </Button>
          </State>
          <State label="Destructive (Figma)">
            <Button variant="destructive" onClick={() => setConfirm('destructive')}>
              Delete member
            </Button>
          </State>
          <State label="Loading after confirm">
            <Button variant="secondary" onClick={() => setConfirm('loading')}>
              Cancel booking
            </Button>
          </State>
        </StateGrid>
        <ConfirmDialog
          open={confirm !== null}
          title={CONFIRM_COPY[confirm ?? 'default'].title}
          description="This cannot be undone."
          confirmLabel={CONFIRM_COPY[confirm ?? 'default'].confirmLabel}
          destructive={confirm === 'destructive' || confirm === 'loading'}
          loading={confirmLoading}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            if (confirm === 'loading') {
              setConfirmLoading(true);
              return;
            }
            setConfirm(null);
            toast.success('Done');
          }}
        />
      </Group>

      <Group title="FilterDrawer + FilterButton">
        <StateGrid className="grid-cols-1 sm:grid-cols-2">
          <State label="No active filters">
            <FilterButton activeCount={0} onClick={() => setDrawerOpen(true)} />
          </State>
          <State label="Active count">
            <FilterButton activeCount={2} onClick={() => setDrawerOpen(true)} />
          </State>
          <State label={`Live (${activeFilters} active)`}>
            <FilterButton activeCount={activeFilters} onClick={() => setDrawerOpen(true)} />
          </State>
        </StateGrid>
        <FilterDrawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          onApply={() => {
            setActiveFilters(draftPlan === 'all' ? 0 : 1);
            setDrawerOpen(false);
          }}
          onReset={() => setDraftPlan('all')}
        >
          <FormField label="Membership plan">
            <Select value={draftPlan} onChange={(e) => setDraftPlan(e.target.value)}>
              <option value="all">All plans</option>
              <option value="monthly">Premium monthly</option>
              <option value="day">Day pass</option>
            </Select>
          </FormField>
        </FilterDrawer>
      </Group>
    </Section>
  );
}
