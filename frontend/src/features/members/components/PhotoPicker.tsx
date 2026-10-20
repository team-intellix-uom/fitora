import { Camera, ImagePlus, Trash2 } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from 'react';

import { Button, Spinner } from '@/components/ui';

import { PHOTO_MAX_BYTES, PHOTO_TYPES } from '../fieldRules';

interface PhotoPickerProps {
  value: File | null;
  onChange: (file: File | null) => void;
}

/** Same limits as PUT /members/{id}/photo, checked before uploading. */
function checkPhoto(file: File): string | null {
  if (!PHOTO_TYPES.includes(file.type)) return 'Use a JPEG, PNG or WebP image.';
  if (file.size > PHOTO_MAX_BYTES) return 'The photo must be 5 MB or smaller.';
  return null;
}

const canUseCamera = () =>
  typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function';

/** Member photo from a file or the webcam. The server crops and strips EXIF. */
export function PhotoPicker({ value, onChange }: PhotoPickerProps) {
  const inputId = useId();
  const [error, setError] = useState<string | null>(null);
  const [camera, setCamera] = useState(false);

  const previewUrl = useMemo(() => (value ? URL.createObjectURL(value) : null), [value]);
  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl],
  );

  function accept(file: File) {
    const problem = checkPhoto(file);
    setError(problem);
    if (!problem) onChange(file);
  }

  function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // picking the same file again still fires change
    if (file) accept(file);
  }

  if (camera) {
    return (
      <WebcamCapture
        onCapture={(file) => {
          setCamera(false);
          accept(file);
        }}
        onCancel={() => setCamera(false)}
      />
    );
  }

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      {previewUrl ? (
        <img
          src={previewUrl}
          alt="Preview of the selected file"
          className="h-28 w-28 rounded-xl border border-border object-cover"
        />
      ) : (
        <div className="flex h-28 w-28 items-center justify-center rounded-xl border border-dashed border-border bg-carbon-50 text-muted">
          <ImagePlus aria-hidden="true" className="h-8 w-8" />
        </div>
      )}

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          <label
            htmlFor={inputId}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-medium text-carbon-900 focus-within:ring-2 focus-within:ring-brand-primary hover:bg-carbon-50"
          >
            <ImagePlus aria-hidden="true" className="h-4 w-4" />
            {value ? 'Choose another file' : 'Upload photo'}
            <input
              id={inputId}
              type="file"
              accept={PHOTO_TYPES.join(',')}
              className="sr-only"
              onChange={onFile}
            />
          </label>
          {canUseCamera() && (
            <Button
              type="button"
              variant="secondary"
              leftIcon={<Camera aria-hidden="true" className="h-4 w-4" />}
              onClick={() => {
                setError(null);
                setCamera(true);
              }}
            >
              Use webcam
            </Button>
          )}
          {value && (
            <Button
              type="button"
              variant="tertiary"
              leftIcon={<Trash2 aria-hidden="true" className="h-4 w-4" />}
              onClick={() => onChange(null)}
            >
              Remove photo
            </Button>
          )}
        </div>
        <p className="text-xs text-muted">JPEG, PNG or WebP, up to 5 MB. Optional.</p>
        {error && (
          <p role="alert" className="text-xs font-medium text-danger">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

function cameraErrorMessage(error: unknown): string {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError') {
    return 'Camera access was blocked. Allow it in the browser, or upload a file instead.';
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return 'No camera was found. Upload a file instead.';
  }
  return 'The camera could not be started. Upload a file instead.';
}

function WebcamCapture({
  onCapture,
  onCancel,
}: {
  onCapture: (file: File) => void;
  onCancel: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'user', width: { ideal: 720 } }, audio: false })
      .then((s) => {
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        if (videoRef.current) videoRef.current.srcObject = s;
      })
      .catch((e: unknown) => setError(cameraErrorMessage(e)));
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  function capture() {
    const video = videoRef.current;
    if (!video) return;
    // Square centre crop, at most 720 px; the server makes the final 512 px version.
    const side = Math.min(video.videoWidth, video.videoHeight, 720);
    const canvas = document.createElement('canvas');
    canvas.width = side;
    canvas.height = side;
    const sx = (video.videoWidth - side) / 2;
    const sy = (video.videoHeight - side) / 2;
    canvas.getContext('2d')?.drawImage(video, sx, sy, side, side, 0, 0, side, side);
    canvas.toBlob(
      (blob) => {
        if (blob) onCapture(new File([blob], `webcam-${Date.now()}.jpg`, { type: 'image/jpeg' }));
        else setError('The photo could not be taken. Try again.');
      },
      'image/jpeg',
      0.9,
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="relative flex aspect-square w-full max-w-xs items-center justify-center overflow-hidden rounded-xl bg-carbon-900">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          aria-label="Webcam preview"
          onLoadedData={() => setReady(true)}
          className="h-full w-full -scale-x-100 object-cover"
        />
        {!ready && !error && (
          <Spinner className="absolute text-white" label="Starting the camera" />
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button
          type="button"
          leftIcon={<Camera aria-hidden="true" className="h-4 w-4" />}
          disabled={!ready}
          onClick={capture}
        >
          Take photo
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
