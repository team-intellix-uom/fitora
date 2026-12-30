import { render, screen, within } from '@testing-library/react';

import { QualificationList } from './QualificationList';

describe('QualificationList', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('flags expired and soon-expiring qualifications', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-30T04:30:00Z'));
    render(
      <QualificationList
        qualifications={[
          { name: 'CPR', issuer: 'Red Cross', year: 2024, expiryDate: '2026-12-29' },
          { name: 'Level 3', issuer: null, year: 2022, expiryDate: '2027-02-28' },
          { name: 'NASM CPT', issuer: 'NASM', year: 2018, expiryDate: '2027-06-30' },
          { name: 'RYT 200', issuer: 'Yoga Alliance', year: null, expiryDate: null },
        ]}
      />,
    );
    const item = (name: string) => within(screen.getByText(name).closest('li') as HTMLElement);
    expect(item('CPR').getByText('Expired')).toBeInTheDocument();
    expect(item('Level 3').getByText('Expires soon')).toBeInTheDocument();
    expect(item('Level 3').getByText('2022')).toBeInTheDocument();
    expect(item('NASM CPT').queryByText(/Expire/)).not.toBeInTheDocument();
    expect(item('RYT 200').getByText('No expiry')).toBeInTheDocument();
  });

  it('says when there are none', () => {
    render(<QualificationList qualifications={[]} />);
    expect(screen.getByText('No qualifications recorded.')).toBeInTheDocument();
  });
});
