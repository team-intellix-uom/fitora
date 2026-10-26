import { screen, waitFor } from '@testing-library/react';

import { renderWithProviders } from '@/test/render';

import { QrScanner } from './QrScanner';

type DecodeCallback = (decodedText: string) => void;

const scanner = vi.hoisted(() => ({
  getCameras: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
  onDecode: null as DecodeCallback | null,
}));

vi.mock('html5-qrcode', () => ({
  Html5Qrcode: class {
    static getCameras = scanner.getCameras;
    isScanning = false;
    start = async (_camera: string, _config: unknown, onDecode: DecodeCallback) => {
      scanner.onDecode = onDecode;
      this.isScanning = true;
      await scanner.start(_camera);
    };
    stop = async () => {
      this.isScanning = false;
      await scanner.stop();
    };
    clear = () => undefined;
  },
}));

beforeEach(() => {
  scanner.getCameras.mockResolvedValue([
    { id: 'front', label: 'Front camera' },
    { id: 'back', label: 'Back camera' },
  ]);
  scanner.start.mockResolvedValue(null);
  scanner.stop.mockResolvedValue(undefined);
  scanner.onDecode = null;
});

describe('QrScanner', () => {
  it('lists the cameras and scans with the chosen one', async () => {
    const onScan = vi.fn();
    const { user } = renderWithProviders(<QrScanner onScan={onScan} />);

    const picker = await screen.findByLabelText('Camera');
    expect(screen.getByRole('option', { name: 'Front camera' })).toBeInTheDocument();
    await user.selectOptions(picker, 'back');
    await user.click(screen.getByRole('button', { name: 'Start camera' }));

    await waitFor(() => expect(scanner.start).toHaveBeenCalledWith('back'));
    expect(await screen.findByRole('button', { name: 'Stop camera' })).toBeInTheDocument();

    scanner.onDecode?.(' QR-MEM-0101 ');
    scanner.onDecode?.('QR-MEM-0101'); // same card still in view
    expect(onScan).toHaveBeenCalledTimes(1);
    expect(onScan).toHaveBeenCalledWith('QR-MEM-0101');
  });

  it('explains a blocked camera permission', async () => {
    scanner.getCameras.mockRejectedValue(
      Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' }),
    );
    renderWithProviders(<QrScanner onScan={vi.fn()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Camera access was blocked');
  });
});
