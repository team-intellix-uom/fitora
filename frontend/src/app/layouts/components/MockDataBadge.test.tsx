import { render, screen } from '@testing-library/react';

import { MockDataBadge } from './MockDataBadge';

describe('MockDataBadge', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('is hidden when mocks are off', () => {
    vi.stubEnv('VITE_USE_MOCKS', 'false');
    render(<MockDataBadge />);
    expect(screen.queryByText('Mock data')).not.toBeInTheDocument();
  });

  it('shows when VITE_USE_MOCKS=true', () => {
    vi.stubEnv('VITE_USE_MOCKS', 'true');
    render(<MockDataBadge />);
    expect(screen.getByText('Mock data')).toBeInTheDocument();
  });
});
