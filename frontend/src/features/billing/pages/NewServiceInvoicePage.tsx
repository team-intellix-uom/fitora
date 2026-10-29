import { useNavigate, useSearchParams } from 'react-router-dom';

import { PageHeader } from '@/components/common';
import { Skeleton, toast } from '@/components/ui';

import { useMemberRefQuery } from '../api';
import { ServiceInvoiceForm } from '../components/ServiceInvoiceForm';
import { BILLING_PATHS } from '../paths';

/** `?memberId=` (from a member profile's Billing tab) pre-selects the member. */
export default function NewServiceInvoicePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const memberId = searchParams.get('memberId');
  const member = useMemberRefQuery(memberId);

  return (
    <>
      <PageHeader
        title="New service invoice"
        eyebrow="Invoices"
        description="Bill a member for a locker, towel, merchandise or another service. The invoice is issued at the current branch."
      />
      {/* The form reads its defaults once, so wait for the member. If the lookup
          fails the form starts empty and the user picks the member. */}
      {memberId && member.isPending ? (
        <div role="status" aria-label="Loading member" className="flex flex-col gap-4">
          <Skeleton className="h-40" />
          <Skeleton className="h-64" />
        </div>
      ) : (
        <ServiceInvoiceForm
          defaultMember={member.data ?? null}
          onCancel={() => navigate(BILLING_PATHS.invoices)}
          onCreated={(invoice) => {
            toast.success(`${invoice.number} for ${invoice.member.fullName}`, {
              title: 'Invoice created',
            });
            navigate(BILLING_PATHS.invoice(invoice.id));
          }}
        />
      )}
    </>
  );
}
