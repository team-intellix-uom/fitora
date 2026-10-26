import { fireEvent, render, screen } from '@testing-library/react';

import { Avatar, initialsOf } from './Avatar';

describe('Avatar', () => {
  it.each([
    ['Ana Perera', 'AP'],
    ['madonna', 'M'],
    ['  Kasun  de  Silva ', 'KD'],
  ])('derives initials from %j', (name, initials) => {
    expect(initialsOf(name)).toBe(initials);
  });

  it('shows initials labelled with the full name when there is no photo', () => {
    render(<Avatar name="Ana Perera" />);
    expect(screen.getByRole('img', { name: 'Ana Perera' })).toHaveTextContent('AP');
  });

  it('shows the photo with the name as alt text', () => {
    render(<Avatar name="Ana Perera" src="/ana.jpg" />);
    expect(screen.getByRole('img', { name: 'Ana Perera' })).toHaveAttribute('src', '/ana.jpg');
  });

  it('falls back to initials when the photo fails to load', () => {
    render(<Avatar name="Ana Perera" src="/broken.jpg" />);
    fireEvent.error(screen.getByRole('img', { name: 'Ana Perera' }));
    const fallback = screen.getByRole('img', { name: 'Ana Perera' });
    expect(fallback.tagName).toBe('SPAN');
    expect(fallback).toHaveTextContent('AP');
  });

  it('is hidden from assistive tech when decorative', () => {
    render(<Avatar name="Ana Perera" decorative />);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByText('AP')).toHaveAttribute('aria-hidden', 'true');
  });
});
