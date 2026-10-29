import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

import { Tab, TabList, TabPanel, Tabs } from './Tabs';

function UncontrolledTabs({ disableHistory = false }: { disableHistory?: boolean }) {
  return (
    <Tabs defaultValue="overview">
      <TabList aria-label="Member sections">
        <Tab value="overview">Overview</Tab>
        <Tab value="history" disabled={disableHistory}>
          History
        </Tab>
        <Tab value="settings">Settings</Tab>
      </TabList>
      <TabPanel value="overview">Overview panel</TabPanel>
      <TabPanel value="history">History panel</TabPanel>
      <TabPanel value="settings">Settings panel</TabPanel>
    </Tabs>
  );
}

const tab = (name: string) => screen.getByRole('tab', { name });

describe('Tabs', () => {
  it('puts only the selected tab in the Tab order and links it to its panel', () => {
    render(<UncontrolledTabs />);
    expect(screen.getByRole('tablist', { name: 'Member sections' })).toBeInTheDocument();
    expect(tab('Overview')).toHaveAttribute('aria-selected', 'true');
    expect(tab('Overview')).toHaveAttribute('tabindex', '0');
    expect(tab('History')).toHaveAttribute('tabindex', '-1');
    expect(tab('Settings')).toHaveAttribute('tabindex', '-1');

    const panel = screen.getByRole('tabpanel', { name: 'Overview' });
    expect(panel).toHaveTextContent('Overview panel');
    expect(tab('Overview')).toHaveAttribute('aria-controls', panel.id);
  });

  it('Tab moves into the selected tab and then on to the panel', async () => {
    const user = userEvent.setup();
    render(<UncontrolledTabs />);
    await user.tab();
    expect(tab('Overview')).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('tabpanel')).toHaveFocus();
  });

  it('ArrowRight/ArrowLeft move focus and selection, wrapping at the ends', async () => {
    const user = userEvent.setup();
    render(<UncontrolledTabs />);
    await user.tab();

    await user.keyboard('{ArrowRight}');
    expect(tab('History')).toHaveFocus();
    expect(tab('History')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('History panel');

    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(tab('Overview')).toHaveFocus(); // wrapped from Settings

    await user.keyboard('{ArrowLeft}');
    expect(tab('Settings')).toHaveFocus();
    expect(tab('Settings')).toHaveAttribute('aria-selected', 'true');
    expect(tab('Overview')).toHaveAttribute('tabindex', '-1');
  });

  it('Home and End jump to the first and last tab', async () => {
    const user = userEvent.setup();
    render(<UncontrolledTabs />);
    await user.tab();
    await user.keyboard('{End}');
    expect(tab('Settings')).toHaveFocus();
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Settings panel');
    await user.keyboard('{Home}');
    expect(tab('Overview')).toHaveFocus();
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Overview panel');
  });

  it('skips disabled tabs when navigating with arrows', async () => {
    const user = userEvent.setup();
    render(<UncontrolledTabs disableHistory />);
    await user.tab();
    await user.keyboard('{ArrowRight}');
    expect(tab('Settings')).toHaveFocus();
  });

  it('selects on click', async () => {
    const user = userEvent.setup();
    render(<UncontrolledTabs />);
    await user.click(tab('Settings'));
    expect(tab('Settings')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Settings panel');
  });

  it('in controlled mode reports changes and follows the value prop', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    function Controlled() {
      const [value, setValue] = useState('a');
      return (
        <Tabs
          value={value}
          onValueChange={(next) => {
            onValueChange(next);
            setValue(next);
          }}
        >
          <TabList aria-label="Controlled">
            <Tab value="a">A</Tab>
            <Tab value="b">B</Tab>
          </TabList>
          <TabPanel value="a">Panel A</TabPanel>
          <TabPanel value="b">Panel B</TabPanel>
        </Tabs>
      );
    }
    render(<Controlled />);
    await user.tab();
    await user.keyboard('{ArrowRight}');
    expect(onValueChange).toHaveBeenCalledWith('b');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Panel B');
  });

  it('does not change selection when controlled without updating the value', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <Tabs value="a" onValueChange={onValueChange}>
        <TabList aria-label="Fixed">
          <Tab value="a">A</Tab>
          <Tab value="b">B</Tab>
        </TabList>
      </Tabs>,
    );
    await user.click(tab('B'));
    expect(onValueChange).toHaveBeenCalledWith('b');
    expect(tab('A')).toHaveAttribute('aria-selected', 'true');
  });
});
