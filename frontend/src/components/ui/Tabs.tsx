import {
  createContext,
  useContext,
  useId,
  useState,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from 'react';

import { cn } from '@/lib/utils/cn';

interface TabsContextValue {
  baseId: string;
  value: string;
  select: (value: string) => void;
}

const TabsContext = createContext<TabsContextValue | null>(null);

function useTabs(component: string): TabsContextValue {
  const ctx = useContext(TabsContext);
  if (!ctx) throw new Error(`<${component}> must be used inside <Tabs>`);
  return ctx;
}

const tabId = (baseId: string, value: string) => `${baseId}-tab-${value}`;
const panelId = (baseId: string, value: string) => `${baseId}-panel-${value}`;

export interface TabsProps {
  /** Controlled selected tab. */
  value?: string;
  /** Initially selected tab when uncontrolled. */
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  children: ReactNode;
  className?: string;
}

/**
 * WAI-ARIA tabs (Figma tabs.png): only the selected tab is in the Tab order;
 * ←/→ (wrapping), Home and End move focus and select immediately.
 *
 *   <Tabs defaultValue="overview">
 *     <TabList aria-label="Member sections">
 *       <Tab value="overview">Overview</Tab>
 *       <Tab value="history">History</Tab>
 *     </TabList>
 *     <TabPanel value="overview">…</TabPanel>
 *     <TabPanel value="history">…</TabPanel>
 *   </Tabs>
 */
export function Tabs({ value, defaultValue = '', onValueChange, children, className }: TabsProps) {
  const baseId = useId();
  const [internal, setInternal] = useState(defaultValue);
  const current = value ?? internal;

  const select = (next: string) => {
    if (value === undefined) setInternal(next);
    onValueChange?.(next);
  };

  return (
    <TabsContext.Provider value={{ baseId, value: current, select }}>
      <div className={className}>{children}</div>
    </TabsContext.Provider>
  );
}

export type TabListProps = Omit<HTMLAttributes<HTMLDivElement>, 'role'> &
  ({ 'aria-label': string } | { 'aria-labelledby': string });

export function TabList({ className, ...rest }: TabListProps) {
  useTabs('TabList');
  return <div role="tablist" className={cn('flex gap-6 overflow-x-auto', className)} {...rest} />;
}

/** The enabled tab to move to for an arrow/Home/End key, or undefined for other keys. */
function targetTab(event: KeyboardEvent<HTMLButtonElement>): HTMLButtonElement | undefined {
  const list = event.currentTarget.closest('[role="tablist"]');
  if (!list) return undefined;
  const tabs = Array.from(list.querySelectorAll<HTMLButtonElement>('[role="tab"]:not(:disabled)'));
  const index = tabs.indexOf(event.currentTarget);
  switch (event.key) {
    case 'ArrowRight':
      return tabs[(index + 1) % tabs.length];
    case 'ArrowLeft':
      return tabs[(index - 1 + tabs.length) % tabs.length];
    case 'Home':
      return tabs[0];
    case 'End':
      return tabs[tabs.length - 1];
    default:
      return undefined;
  }
}

export interface TabProps extends Omit<
  HTMLAttributes<HTMLButtonElement>,
  'role' | 'id' | 'onClick' | 'onKeyDown'
> {
  value: string;
  disabled?: boolean;
  children: ReactNode;
}

export function Tab({ value, disabled, className, children, ...rest }: TabProps) {
  const { baseId, value: current, select } = useTabs('Tab');
  const selected = value === current;

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const target = targetTab(event);
    if (!target) return;
    event.preventDefault();
    target.focus();
    if (target.dataset.value !== undefined) select(target.dataset.value);
  }

  return (
    <button
      type="button"
      role="tab"
      id={tabId(baseId, value)}
      aria-selected={selected}
      aria-controls={panelId(baseId, value)}
      tabIndex={selected ? 0 : -1}
      disabled={disabled}
      data-value={value}
      onClick={() => select(value)}
      onKeyDown={onKeyDown}
      className={cn(
        'shrink-0 whitespace-nowrap rounded-md py-2 text-base transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-carbon-900 focus-visible:ring-offset-2',
        'disabled:cursor-not-allowed disabled:opacity-50',
        selected
          ? 'font-semibold text-brand-primary-hover'
          : // derived: hover = carbon text
            'font-medium text-muted hover:text-carbon-900',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export interface TabPanelProps extends Omit<HTMLAttributes<HTMLDivElement>, 'role' | 'id'> {
  value: string;
}

/** Renders only while its tab is selected. */
export function TabPanel({ value, className, ...rest }: TabPanelProps) {
  const { baseId, value: current } = useTabs('TabPanel');
  if (value !== current) return null;
  return (
    <div
      role="tabpanel"
      id={panelId(baseId, value)}
      aria-labelledby={tabId(baseId, value)}
      tabIndex={0}
      className={cn(
        'rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-carbon-900 focus-visible:ring-offset-2',
        className,
      )}
      {...rest}
    />
  );
}
