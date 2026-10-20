import type { CameraDevice, Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';

import { Button, FormField, Spinner } from '@/components/ui';

import { Select } from './Select';

/** The same card held in front of the camera fires many decodes; ignore repeats. */
const REPEAT_SCAN_IGNORE_MS = 3_000;
/** Each front-desk tablet remembers its camera. */
const CAMERA_STORAGE_KEY = 'fitora.attendance.cameraId';

type ScannerState = 'loading' | 'ready' | 'starting' | 'scanning' | 'error';

function readStoredCamera(): string | null {
  try {
    return window.localStorage.getItem(CAMERA_STORAGE_KEY);
  } catch {
    return null;
  }
}

function storeCamera(id: string): void {
  try {
    window.localStorage.setItem(CAMERA_STORAGE_KEY, id);
  } catch {
    // storage unavailable — the choice just isn't remembered
  }
}

function cameraErrorMessage(error: unknown): string {
  const text = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  if (/NotAllowed|Permission/i.test(text)) {
    return 'Camera access was blocked. Allow the camera in the browser settings, or use the card code box.';
  }
  if (/NotFound|no camera|Requested device not found/i.test(text)) {
    return 'No camera found on this device. Use the card code box instead.';
  }
  if (/NotReadable|in use/i.test(text)) {
    return 'The camera is in use by another app. Close it and try again.';
  }
  return 'The camera could not be started. Use the card code box instead.';
}

interface QrScannerProps {
  onScan: (qrToken: string) => void;
}

/**
 * Camera QR scanner with a camera picker (front/back camera on tablets).
 * html5-qrcode is loaded only when this component mounts.
 */
export function QrScanner({ onScan }: QrScannerProps) {
  const regionId = `qr-region-${useId().replace(/:/g, '')}`;
  const [state, setState] = useState<ScannerState>('loading');
  const [error, setError] = useState<string | null>(null);
  const [cameras, setCameras] = useState<CameraDevice[]>([]);
  const [cameraId, setCameraId] = useState('');
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScanRef = useRef<{ token: string; at: number } | null>(null);
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  const fail = useCallback((e: unknown) => {
    setError(cameraErrorMessage(e));
    setState('error');
  }, []);

  // Ask for the camera list once (this triggers the permission prompt).
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const { Html5Qrcode } = await import('html5-qrcode');
        const list = await Html5Qrcode.getCameras();
        if (cancelled) return;
        if (list.length === 0) throw new Error('NotFoundError: no camera');
        const stored = readStoredCamera();
        setCameras(list);
        setCameraId(list.some((c) => c.id === stored) ? (stored ?? '') : (list[0]?.id ?? ''));
        setState('ready');
      } catch (e) {
        if (!cancelled) fail(e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fail]);

  const stop = useCallback(async () => {
    const scanner = scannerRef.current;
    scannerRef.current = null;
    if (scanner?.isScanning) {
      try {
        await scanner.stop();
      } catch {
        // already stopped
      }
    }
    scanner?.clear();
  }, []);

  // Always release the camera when leaving.
  useEffect(() => () => void stop(), [stop]);

  async function start(id = cameraId) {
    if (!id) return;
    setState('starting');
    setError(null);
    try {
      await stop();
      const { Html5Qrcode } = await import('html5-qrcode');
      const scanner = new Html5Qrcode(regionId, false);
      scannerRef.current = scanner;
      await scanner.start(
        id,
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decoded) => {
          const token = decoded.trim();
          const now = Date.now();
          const last = lastScanRef.current;
          if (last && last.token === token && now - last.at < REPEAT_SCAN_IGNORE_MS) return;
          lastScanRef.current = { token, at: now };
          onScanRef.current(token);
        },
        undefined,
      );
      setState('scanning');
    } catch (e) {
      fail(e);
    }
  }

  async function changeCamera(id: string) {
    setCameraId(id);
    storeCamera(id);
    if (state === 'scanning') await start(id);
  }

  async function stopScanning() {
    await stop();
    setState('ready');
  }

  return (
    <div className="flex flex-col gap-3">
      {state === 'loading' && <Spinner label="Looking for cameras" />}

      {cameras.length > 0 && (
        <div className="flex flex-wrap items-end gap-2">
          <FormField label="Camera" className="min-w-[12rem] flex-1">
            <Select value={cameraId} onChange={(e) => void changeCamera(e.target.value)}>
              {cameras.map((c, i) => (
                <option key={c.id} value={c.id}>
                  {c.label || `Camera ${i + 1}`}
                </option>
              ))}
            </Select>
          </FormField>
          {state === 'scanning' ? (
            <Button
              variant="secondary"
              size="lg"
              leftIcon={<CameraOff aria-hidden="true" className="h-5 w-5" />}
              onClick={() => void stopScanning()}
            >
              Stop camera
            </Button>
          ) : (
            <Button
              size="lg"
              loading={state === 'starting'}
              leftIcon={<Camera aria-hidden="true" className="h-5 w-5" />}
              onClick={() => void start()}
            >
              Start camera
            </Button>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-lg bg-danger-subtle px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      {/* html5-qrcode renders the video into this element. */}
      <div
        id={regionId}
        aria-label="Camera preview"
        className={
          state === 'scanning' || state === 'starting'
            ? 'mx-auto w-full max-w-sm overflow-hidden rounded-xl bg-carbon-950'
            : 'hidden'
        }
      />
    </div>
  );
}
