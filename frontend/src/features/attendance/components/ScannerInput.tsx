import { ScanLine } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';

import { Button, Input, Label } from '@/components/ui';

interface ScannerInputProps {
  onSubmit: (qrToken: string) => void;
  disabled?: boolean;
  /** Change it (e.g. after each result) to clear and refocus the box. */
  resetKey?: unknown;
}

/**
 * Keeps a text box focused for USB/Bluetooth barcode scanners, which "type"
 * the card code and press Enter. Staff can also type the code by hand.
 */
export function ScannerInput({ onSubmit, disabled, resetKey }: ScannerInputProps) {
  const [value, setValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const hintId = `${inputId}-hint`;

  useEffect(() => {
    setValue('');
    inputRef.current?.focus();
  }, [resetKey]);

  function submit(event: FormEvent) {
    event.preventDefault();
    const token = value.trim();
    if (!token || disabled) return;
    onSubmit(token);
    setValue('');
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-1.5">
      <Label htmlFor={inputId}>Card code</Label>
      <div className="flex gap-2">
        <Input
          id={inputId}
          ref={inputRef}
          aria-describedby={hintId}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="QR-MEM-0000"
          className="h-12 flex-1 text-base"
          // The front desk opens straight into scanning.
          // eslint-disable-next-line jsx-a11y/no-autofocus
          autoFocus
        />
        <Button
          type="submit"
          size="lg"
          disabled={disabled || !value.trim()}
          leftIcon={<ScanLine aria-hidden="true" className="h-5 w-5" />}
        >
          Check in
        </Button>
      </div>
      <p id={hintId} className="text-xs text-muted">
        Scan the member card with the USB scanner, or type the code and press Enter.
      </p>
    </form>
  );
}
