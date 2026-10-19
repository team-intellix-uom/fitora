import { Badge } from '@/components/ui';
import { isMockApiEnabled } from '@/mocks/enabled';

/** Top-bar marker so nobody mistakes MSW mock data for the real backend. */
export function MockDataBadge() {
  if (!isMockApiEnabled()) return null;
  return (
    <span title="API responses come from the browser mock (VITE_USE_MOCKS=true), not the backend.">
      <Badge variant="pending">Mock data</Badge>
    </span>
  );
}
