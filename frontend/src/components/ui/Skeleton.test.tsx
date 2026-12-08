import { render, screen } from '@testing-library/react';

import { Skeleton, SkeletonCard } from './Skeleton';

describe('Skeleton', () => {
  it('is decorative', () => {
    const { container } = render(<Skeleton className="h-4" />);
    expect(container.firstChild).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('SkeletonCard', () => {
  it('announces loading with its visible title and draws the rows', () => {
    render(<SkeletonCard title="Loading records…" rows={4} />);
    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-busy', 'true');
    expect(status).toHaveTextContent('Loading records…');
    const rows = screen.getAllByTestId('skeleton-row');
    expect(rows).toHaveLength(4);
    expect(rows[0]).toHaveClass('bg-page');
    expect(rows[0]).not.toHaveClass('bg-carbon-100');
  });

  it('defaults to three rows', () => {
    render(<SkeletonCard />);
    expect(screen.getAllByTestId('skeleton-row')).toHaveLength(3);
    expect(screen.getByRole('status')).toHaveTextContent('Loading…');
  });
});
