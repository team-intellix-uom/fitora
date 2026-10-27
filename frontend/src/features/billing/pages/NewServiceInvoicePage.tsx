import { useNavigate } from 'react-router-dom';

import { PageHeader } from '@/components/common';
import { toast } from '@/components/ui';

import { ServiceInvoiceForm } from '../components/ServiceInvoiceForm';
import { BILLING_PATHS } from '../paths';

export default function NewServiceInvoicePage() {
  const navigate = useNavigate();
  return (
    <>
      <PageHeader
        title="New service invoice"
        eyebrow="Invoices"
        description="Bill a member for a locker, towel, merchandise or another service. The invoice is issued at the current branch."
      />
      <ServiceInvoiceForm
        onCancel={() => navigate(BILLING_PATHS.invoices)}
        onCreated={(invoice) => {
          toast.success(`${invoice.number} for ${invoice.member.fullName}`, {
            title: 'Invoice created',
          });
          navigate(BILLING_PATHS.invoice(invoice.id));
        }}
      />
    </>
  );
}
