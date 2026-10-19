import { render, screen } from '@testing-library/react';

import { Badge } from './Badge';

describe('Badge', () => {
  it.each([
    ['active', 'Active', 'text-success'],
    ['pending', 'Pending', 'text-warning'],
    ['expired', 'Expired', 'text-danger'],
    ['neutral', 'Draft', 'text-carbon-700'],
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

  it('keeps the colour dot decorative so meaning comes from the text', () => {
    const { container } = render(<Badge variant="active">Active</Badge>);
    expect(container.querySelector('[aria-hidden="true"]')).toBeInTheDocument();
    expect(screen.getByText('Active')).toHaveTextContent(/^Active$/);
  });
});
