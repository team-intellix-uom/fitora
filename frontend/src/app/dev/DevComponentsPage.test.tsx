import { screen, within } from '@testing-library/react';

import { renderWithProviders } from '@/test/render';

import DevComponentsPage from './DevComponentsPage';
import { SECTIONS } from './sections/Section';

describe('DevComponentsPage', () => {
  it('shows the Member 3 eyebrow and the viewport check note', () => {
    renderWithProviders(<DevComponentsPage />);
    expect(screen.getByText('Member 3')).toBeInTheDocument();
    expect(screen.getByText(/Before you merge a UI change/).parentElement).toHaveTextContent(
      /1440, 768 and 375 px/,
    );
  });

  it('renders every section, each reachable from the jump list', () => {
    const { container } = renderWithProviders(<DevComponentsPage />);
    const nav = screen.getByRole('navigation', { name: 'Gallery sections' });

    for (const { id, title } of SECTIONS) {
      expect(screen.getByRole('heading', { level: 2, name: title })).toBeInTheDocument();
      expect(within(nav).getByRole('link', { name: title })).toHaveAttribute('href', `#${id}`);
      expect(container.querySelector(`section#${id}`)).not.toBeNull();
    }
  });

  it('has no duplicate element ids', () => {
    const { container } = renderWithProviders(<DevComponentsPage />);
    const ids = [...container.querySelectorAll('[id]')].map((el) => el.id);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });
});
