import { render, screen } from '@testing-library/react';

import { KpiCard } from './KpiCard';

describe('KpiCard', () => {
  it('shows the label, value and description', () => {
    render(
      <KpiCard label="Active members" value="1,248" description="Across all membership plans" />,
    );
    expect(screen.getByText('Active members')).toBeInTheDocument();
    expect(screen.getByText('1,248')).toBeInTheDocument();
    expect(screen.getByText('Across all membership plans')).toBeInTheDocument();
  });

  it.each([
    ['up', /up\s*12%\s*vs last month/],
    ['down', /down\s*12%\s*vs last month/],
  ] as const)('spells out a %s trend in text, not only colour', (trend, text) => {
    render(
      <KpiCard
        label="Revenue"
        value="LKR 1.2M"
        delta={{ value: '12%', trend, label: 'vs last month' }}
      />,
    );
    expect(screen.getByText('12%').closest('p')).toHaveTextContent(text);
  });

  it('says "No change" for a flat trend', () => {
    render(<KpiCard label="Check-ins" value="310" delta={{ value: '0%', trend: 'flat' }} />);
    expect(screen.getByText('No change')).toBeInTheDocument();
  });

  it('hides the value and announces loading while loading', () => {
    const { container } = render(
      <KpiCard label="Active members" value="1,248" description="Across plans" loading />,
    );
    expect(screen.queryByText('1,248')).not.toBeInTheDocument();
    expect(screen.getByText('Loading Active members')).toBeInTheDocument();
    expect(container.firstChild).toHaveAttribute('aria-busy', 'true');
  });
});
