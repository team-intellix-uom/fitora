import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { Button } from './Button';
import { Checkbox } from './Checkbox';
import { DataTable } from './DataTable';
import { Input } from './Input';
import { Modal } from './Modal';
import { SearchField } from './SearchField';
import { Select } from './Select';
import { Switch } from './Switch';
import { Tab, TabList, TabPanel, Tabs } from './Tabs';
import { WarningBanner } from './WarningBanner';

// Every keyboard stop in the kit must draw its own focus-visible ring, so focus
// stays visible even where the global :focus-visible rule is overridden.
function expectRing(el: Element) {
  expect(el.className, `${el.outerHTML.slice(0, 80)}…`).toMatch(
    /focus-visible:ring-(carbon-900|danger|current)\b/,
  );
}

async function tabThroughAll(container: HTMLElement) {
  const user = userEvent.setup();
  const seen = new Set<Element>();
  for (let i = 0; i < 40; i += 1) {
    await user.tab();
    const el = document.activeElement;
    if (!el || el === document.body || seen.has(el)) break;
    if (!container.contains(el)) continue;
    seen.add(el);
    expectRing(el);
  }
  return seen.size;
}

describe('focus rings', () => {
  it('every Tab stop in the form, navigation and data components shows a ring', async () => {
    const { container } = render(
      <div>
        <Button>Save</Button>
        <Button variant="tertiary">More</Button>
        <Input aria-label="Name" />
        <Select aria-label="Plan" defaultValue="a">
          <option value="a">A</option>
        </Select>
        <SearchField aria-label="Search" value="x" onChange={vi.fn()} onClear={vi.fn()} />
        <Checkbox label="Agree" />
        <Switch label="Notify" checked={false} onCheckedChange={vi.fn()} />
        <Tabs defaultValue="one">
          <TabList aria-label="Sections">
            <Tab value="one">One</Tab>
            <Tab value="two">Two</Tab>
          </TabList>
          <TabPanel value="one">Panel</TabPanel>
        </Tabs>
        <WarningBanner title="Heads up" onDismiss={vi.fn()} />
        <DataTable
          caption="People"
          columns={[
            { id: 'name', header: 'Name', cell: (r: { id: string }) => r.id, sortable: true },
          ]}
          rows={[{ id: 'a' }]}
          getRowId={(r) => r.id}
          sort={{ id: 'name', direction: 'asc' }}
          onSortChange={vi.fn()}
          rowActions={() => [{ label: 'Edit', onSelect: vi.fn() }]}
          pagination={{ page: 0, size: 10, totalElements: 30, onPageChange: vi.fn() }}
        />
      </div>,
    );
    expect(await tabThroughAll(container)).toBeGreaterThanOrEqual(14);
  });

  it('the Modal close button shows a ring', () => {
    render(
      <Modal open title="Edit" onClose={vi.fn()}>
        Body
      </Modal>,
    );
    expectRing(screen.getByRole('button', { name: /close/i }));
  });
});
