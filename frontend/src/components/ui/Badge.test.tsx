import { render, screen } from '@testing-library/react';

import { Badge } from './Badge';

describe('Badge', () => {
  it.each([
    ['active', 'Active', 'text-success'],
    ['pending', 'Pending', 'text-warning'],
    ['expired', 'Expired', 'text-danger'],
    ['neutral', 'Draft', 'text-muted'],
  ] as const)('renders the %s variant with visible text', (variant, text, expectedClass) => {
    render(<Badge variant={variant}>{text}</Badge>);
    const badge = screen.getByText(text);
    expect(badge).toBeVisible();
    expect(badge).toHaveClass(expectedClass);
    expect(badge).toHaveAttribute('data-variant', variant);
  });

  it('defaults to neutral', () => {
    render(<Badge>Unknown</Badge>);
    expect(screen.getByText('Unknown')).toHaveAttribute('data-variant', 'neutral');
  });

  it('carries its meaning in text only, with no extra decoration', () => {
    const { container } = render(<Badge variant="active">Active</Badge>);
    const badge = screen.getByText('Active');
    expect(badge).toHaveTextContent(/^Active$/);
    expect(badge.children).toHaveLength(0);
    expect(container.childElementCount).toBe(1);
  });
});
