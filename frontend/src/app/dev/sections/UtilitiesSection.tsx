import { formatDate, formatDateTime } from '@/lib/utils/date';
import { formatLKR, formatNumber, formatPercent } from '@/lib/utils/format';

import { Section } from './Section';

export function UtilitiesSection() {
  return (
    <Section id="utilities">
      <dl className="grid max-w-md grid-cols-2 gap-2 text-sm">
        <dt className="text-muted">formatLKR(12500)</dt>
        <dd>{formatLKR(12500)}</dd>
        <dt className="text-muted">formatNumber(1234567)</dt>
        <dd>{formatNumber(1234567)}</dd>
        <dt className="text-muted">formatPercent(0.125)</dt>
        <dd>{formatPercent(0.125)}</dd>
        <dt className="text-muted">formatDate(now)</dt>
        <dd>{formatDate(new Date())}</dd>
        <dt className="text-muted">formatDateTime(now)</dt>
        <dd>{formatDateTime(new Date())}</dd>
      </dl>
    </Section>
  );
}
