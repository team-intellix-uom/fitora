import { Check, Circle } from 'lucide-react';

import { evaluatePassword } from '@/lib/auth';
import { cn } from '@/lib/utils/cn';

interface PasswordPolicyChecklistProps {
  password: string;
  /** Adds the "not your email" rule when known. */
  email?: string;
  id?: string;
}

/** Live password policy checklist (rules from @/lib/auth/passwordPolicy). */
export function PasswordPolicyChecklist({ password, email, id }: PasswordPolicyChecklistProps) {
  const rules = evaluatePassword(password, email);
  return (
    <ul id={id} aria-label="Password requirements" className="flex flex-col gap-1 text-xs">
      {rules.map((rule) => (
        <li
          key={rule.id}
          className={cn('flex items-center gap-1.5', rule.passed ? 'text-success' : 'text-muted')}
        >
          {rule.passed ? (
            <Check aria-hidden="true" className="h-3.5 w-3.5" />
          ) : (
            <Circle aria-hidden="true" className="h-3.5 w-3.5" />
          )}
          {rule.label}
          <span className="sr-only">{rule.passed ? '(met)' : '(not met)'}</span>
        </li>
      ))}
    </ul>
  );
}
