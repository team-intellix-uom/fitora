import { screen, waitFor } from '@testing-library/react';

import { renderWithProviders } from '@/test/render';

import { cardImage } from '../memberCardImage';

import { DigitalMemberCard } from './DigitalMemberCard';

// jsdom has no canvas: the drawing itself needs a real browser. Here we check
// the card's content and that Print/Download hand the drawn card on.
const png = new Blob(['png'], { type: 'image/png' });
const draw = vi.spyOn(cardImage, 'draw');
const download = vi.spyOn(cardImage, 'download');
const print = vi.spyOn(cardImage, 'print');

beforeEach(() => {
  draw.mockResolvedValue(png);
  download.mockImplementation(() => undefined);
  print.mockImplementation(() => undefined);
});

const member = {
  firstName: 'Sanduni',
  lastName: 'Perera',
  memberNumber: 'MEM-000042',
  photoUrl: null,
  qrToken: 'qr-token-abc',
  homeBranchName: 'Colombo',
  joinedOn: '2026-01-05',
};

describe('DigitalMemberCard', () => {
  afterEach(() => vi.clearAllMocks());

  it('shows the gym, member details and the check-in QR code', () => {
    renderWithProviders(<DigitalMemberCard member={member} gymName="Atlas Fitness" />);

    const card = screen.getByRole('figure', { name: 'Member card of Sanduni Perera' });
    expect(card).toHaveTextContent('Atlas Fitness');
    expect(card).toHaveTextContent('MEM-000042');
    expect(card).toHaveTextContent('Colombo');
    expect(card).toHaveTextContent('Member since 05 Jan 2026');
    expect(card).toHaveTextContent('SP'); // initials without a photo
    expect(screen.getByTitle('Check-in QR code for MEM-000042')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /fitora/i })).toBeInTheDocument();
  });

  it('defaults the gym name to the signed-in tenant', () => {
    renderWithProviders(<DigitalMemberCard member={member} />, { user: 'RECEPTIONIST' });
    expect(screen.getByRole('figure')).toHaveTextContent('Demo Gym');
  });

  it('downloads the drawn card as a PNG named after the member number', async () => {
    const { user } = renderWithProviders(<DigitalMemberCard member={member} gymName="Atlas" />);

    await user.click(screen.getByRole('button', { name: 'Download PNG' }));

    await waitFor(() => expect(download).toHaveBeenCalledWith(png, 'MEM-000042-card.png'));
    const input = draw.mock.calls[0]?.[0];
    expect(input).toMatchObject({
      gymName: 'Atlas',
      fullName: 'Sanduni Perera',
      memberNumber: 'MEM-000042',
      initials: 'SP',
    });
    // The card's rendered QR code is what gets drawn into the PNG.
    expect(input?.qrSvg).toBeInstanceOf(SVGSVGElement);
  });

  it('prints the drawn card', async () => {
    const { user } = renderWithProviders(<DigitalMemberCard member={member} gymName="Atlas" />);

    await user.click(screen.getByRole('button', { name: 'Print' }));

    await waitFor(() => expect(print).toHaveBeenCalledWith(png, 'Sanduni Perera – MEM-000042'));
  });

  it('says so when the card cannot be drawn', async () => {
    draw.mockRejectedValueOnce(new Error('no canvas'));
    const { user } = renderWithProviders(<DigitalMemberCard member={member} gymName="Atlas" />);

    await user.click(screen.getByRole('button', { name: 'Download PNG' }));

    expect(await screen.findByText('The card could not be downloaded.')).toBeInTheDocument();
    expect(download).not.toHaveBeenCalled();
  });

  it('can be shown without actions', () => {
    renderWithProviders(<DigitalMemberCard member={member} gymName="Atlas" actions={false} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
